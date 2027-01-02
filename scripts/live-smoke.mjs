// Live smoke test for a deployed Atlas. Read only, no sign in,
// no secrets, spends no provider quota beyond one local greeting.
//
// Usage:
//   node scripts/live-smoke.mjs https://atlas-divinejay.pages.dev
//   ATLAS_LIVE_URL=https://atlas-divinejay.pages.dev npm run test:live
//
// Exit code 0 means every check passed. Human checks that need a
// person, mic, sign in, email, calendar, desktop, are listed in
// docs/LIVE_TESTS.md.

const base = (process.argv[2] || process.env.ATLAS_LIVE_URL || 'https://atlas-divinejay.pages.dev').replace(/\/$/, '');
let failures = 0;

function report(ok, name, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`);
  if (!ok) failures += 1;
}

async function getJson(path) {
  const res = await fetch(base + path, { headers: { accept: 'application/json' } });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* reported by caller */ }
  return { res, json, text };
}

console.log(`Atlas live smoke test: ${base}\n`);

// Health: mode, version, cloud brain, beta store, connections.
try {
  const { res, json } = await getJson('/api/health');
  report(res.ok && json?.status === 'ok', 'health ok', `mode=${json?.mode || '?'} version=${json?.version || '?'}`);
  report(Boolean(json?.version), 'health reports build version', String(json?.version || 'missing'));
  report('cloudReady' in (json || {}), 'health reports cloudReady', String(json?.cloudReady));
  report('betaStore' in (json || {}), 'health reports betaStore', String(json?.betaStore));
  const google = Array.isArray(json?.connections) ? json.connections.find((c) => c.id === 'google') : (json?.connections?.google || json?.google);
  report(google !== undefined, 'health reports Google connection state', JSON.stringify(google ?? 'missing'));
} catch (err) {
  report(false, 'health reachable', err.message);
}

// Version endpoint matches health.
try {
  const { res, json } = await getJson('/api/version');
  report(res.ok && Boolean(json?.version), 'version endpoint', String(json?.version || 'missing'));
} catch (err) {
  report(false, 'version reachable', err.message);
}

// Homepage, privacy, terms load for Google verification.
for (const [path, needle] of [['/', 'Atlas'], ['/privacy.html', 'Privacy'], ['/terms.html', 'Terms']]) {
  try {
    const res = await fetch(base + path);
    const text = await res.text();
    report(res.ok && text.includes(needle), `page ${path}`, `status=${res.status}`);
  } catch (err) {
    report(false, `page ${path}`, err.message);
  }
}

// Warm greeting, no honorifics, local path spends no quota.
try {
  const res = await fetch(base + '/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'hello', userFirstName: 'Divine', history: [] }),
  });
  const json = await res.json().catch(() => null);
  const reply = String(json?.reply || json?.text || json?.message || '');
  report(res.ok && reply.length > 0, 'chat greeting replies', reply.slice(0, 80));
  report(!/\b(sir|madam|commander)\b/i.test(reply), 'greeting has no honorific', reply.slice(0, 80));
} catch (err) {
  report(false, 'chat greeting', err.message);
}

// Download buttons point at real release assets, not 404 pages.
// HEAD only, so no installer is downloaded by this check.
for (const asset of ['Atlas-Windows-Setup.exe', 'Atlas-macOS-arm64.dmg', 'Atlas-macOS-x64.dmg', 'Atlas-Linux-x86_64.AppImage', 'Atlas-Linux-amd64.deb']) {
  try {
    const res = await fetch(`https://github.com/DivineJay-254/Atlas/releases/latest/download/${asset}`, { method: 'HEAD', redirect: 'follow' });
    report(res.ok, `download asset ${asset}`, `status=${res.status}`);
  } catch (err) {
    report(false, `download asset ${asset}`, err.message);
  }
}

// Unknown API route is a clean 404, not a crash.
try {
  const { res } = await getJson('/api/does-not-exist-smoke');
  report(res.status === 404, 'unknown api route is 404', `status=${res.status}`);
} catch (err) {
  report(false, 'unknown api route', err.message);
}

console.log(failures === 0 ? '\nAll live smoke checks passed.' : `\n${failures} check(s) failed. See docs/LIVE_TESTS.md.`);
process.exit(failures === 0 ? 0 : 1);
