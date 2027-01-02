// Installer signing validation.
//
// Beta installers stay unsigned until real owner certificates exist
// as GitHub Actions secrets. This check makes partial setup fail
// loudly instead of silently shipping an unsigned or half signed
// build that looks signed. No secrets are printed, only names.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const WINDOWS_SIGNING_SECRETS = ['WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD'];
export const MAC_SIGNING_SECRETS = ['CSC_LINK', 'CSC_KEY_PASSWORD', 'APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID'];

export function signingStatus(env = process.env) {
  const present = (names) => names.filter((name) => String(env[name] || '').trim());
  const win = present(WINDOWS_SIGNING_SECRETS);
  const mac = present(MAC_SIGNING_SECRETS);
  const errors = [];
  if (win.length > 0 && win.length < WINDOWS_SIGNING_SECRETS.length) {
    errors.push(`Windows signing is partly configured. Missing: ${WINDOWS_SIGNING_SECRETS.filter((n) => !win.includes(n)).join(', ')}. Add both secrets or remove both for an unsigned beta.`);
  }
  if (mac.length > 0 && mac.length < MAC_SIGNING_SECRETS.length) {
    errors.push(`macOS signing and notarization are partly configured. Missing: ${MAC_SIGNING_SECRETS.filter((n) => !mac.includes(n)).join(', ')}. Add all five secrets or remove all for an unsigned beta.`);
  }
  return {
    windows: win.length === WINDOWS_SIGNING_SECRETS.length ? 'signed' : win.length ? 'partial' : 'unsigned',
    macos: mac.length === MAC_SIGNING_SECRETS.length ? 'signed' : mac.length ? 'partial' : 'unsigned',
    errors,
  };
}

export function checkSigningFiles(root = new URL('..', import.meta.url)) {
  const errors = [];
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  if (pkg.build?.win?.signAndEditExecutable !== false) errors.push('package.json win.signAndEditExecutable must stay false in the repo. The release workflow turns signing on only when owner secrets exist.');
  if (pkg.build?.mac?.identity !== null) errors.push('package.json mac.identity must stay null in the repo so no stray identity is picked up.');
  if (pkg.build?.mac?.hardenedRuntime !== false) errors.push('package.json mac.hardenedRuntime must stay false in the repo. The release workflow enables it with signing secrets.');
  const entitlements = new URL('electron/entitlements.mac.plist', root);
  if (!existsSync(entitlements)) {
    errors.push('electron/entitlements.mac.plist is missing. Signed macOS builds need it.');
  } else {
    const plist = readFileSync(entitlements, 'utf8');
    for (const key of ['com.apple.security.device.audio-input', 'com.apple.security.automation.apple-events']) {
      if (!plist.includes(key)) errors.push(`electron/entitlements.mac.plist is missing ${key}.`);
    }
  }
  const workflow = readFileSync(new URL('.github/workflows/release.yml', root), 'utf8');
  for (const name of [...WINDOWS_SIGNING_SECRETS, ...MAC_SIGNING_SECRETS]) {
    if (!workflow.includes(name)) errors.push(`.github/workflows/release.yml does not pass ${name}.`);
  }
  if (!workflow.includes('scripts/check-signing.mjs')) errors.push('.github/workflows/release.yml does not run scripts/check-signing.mjs.');
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const status = signingStatus();
  const errors = [...status.errors, ...checkSigningFiles()];
  console.log(`Windows installer: ${status.windows}. macOS installer: ${status.macos}.`);
  if (status.windows === 'unsigned' && status.macos === 'unsigned') {
    console.log('No signing secrets. Unsigned beta build, warning text must stay in the release notes.');
  }
  if (errors.length) {
    for (const error of errors) console.error(`Signing check failed: ${error}`);
    process.exit(1);
  }
  console.log('signing validation ok');
}
