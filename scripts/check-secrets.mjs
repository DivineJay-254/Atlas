// Secret scan for tracked files. Run with: npm run check:secrets
//
// This catches the common accident, a real key pasted into code or
// docs. It cannot clean Git history. Any key that was ever committed
// must be rotated in the provider console, even after deletion.

import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const PATTERNS = [
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{20,}\b/],
  ['OpenRouter key', /\bsk-or-[A-Za-z0-9_-]{20,}\b/],
  ['OpenAI style key', /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/],
  ['Google API key', /\bAIza[A-Za-z0-9_-]{20,}\b/],
  ['Google OAuth client secret', /\bGOCSPX-[A-Za-z0-9_-]{10,}\b/],
  ['Legacy provider key', /\bgsk_[A-Za-z0-9]{20,}\b/],
  ['Stripe style key', /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b/],
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/],
  ['GitHub fine grained token', /\bgithub_pat_[A-Za-z0-9_]{20,}\b/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ['AWS access key', /\bAKIA[A-Z0-9]{16}\b/],
  ['Private key block', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['Bearer token value', /Authorization:\s*Bearer\s+(?!<|\$|\{|test|example)[A-Za-z0-9._-]{24,}/],
];

const SKIP = /(^|\/)(package-lock\.json|.*\.(png|jpg|jpeg|gif|webp|ico|woff2?))$/i;
const PLACEHOLDER = /(example|placeholder|your[-_ ]|test[-_ ]|dummy|changeme|xxxx)/i;

let files = [];
try {
  files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
} catch {
  console.error('Secret scan needs a Git checkout so it can list tracked files.');
  process.exit(1);
}

const findings = [];
for (const file of files) {
  if (SKIP.test(file)) continue;
  if (/(^|\/)\.env($|\.)/.test(file) && !file.endsWith('.env.example')) {
    findings.push(`${file}: environment file is tracked. Keep real values in host settings only.`);
    continue;
  }
  if (/(^|\/)(\.dev\.vars|credentials.*\.json|service-account.*\.json|firebase-applet-config\.json)$/i.test(file)) {
    findings.push(`${file}: credential file is tracked. Keep it out of Git and rotate anything inside.`);
    continue;
  }
  let text = '';
  try {
    if (statSync(file).size > 2 * 1024 * 1024) continue;
    text = readFileSync(file, 'utf8');
  } catch { continue; }
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    if (PLACEHOLDER.test(line)) return;
    for (const [label, pattern] of PATTERNS) {
      if (pattern.test(line)) findings.push(`${file}:${index + 1}: possible ${label}. Rotate it if real, then remove it.`);
    }
  });
}

if (findings.length) {
  console.error('Secret scan found possible secrets in tracked files:');
  for (const finding of findings) console.error(`- ${finding}`);
  console.error('Rotate any real key in the provider console. Deleting the file does not clean Git history.');
  process.exit(1);
}
console.log(`Secret scan passed. Checked ${files.length} tracked files.`);
