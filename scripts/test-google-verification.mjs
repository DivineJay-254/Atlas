// Google verification prep must match the shipped code exactly:
// same scopes, no send path, privacy and terms pages present, and
// the production redirect documented everywhere it is needed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GOOGLE_SCOPES, GOOGLE_PRODUCTION_REDIRECT_URI } from '../api/_google.js';
import { hostedRoutePaths } from '../api/_router.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const doc = read('docs/GOOGLE_VERIFICATION.md');
const privacy = read('public/privacy.html');
const terms = read('public/terms.html');
const connections = read('docs/CONNECTIONS.md');

for (const scope of GOOGLE_SCOPES) assert.ok(doc.includes(scope), `verification doc lists scope ${scope}`);
assert.ok(!GOOGLE_SCOPES.some((s) => /gmail\.send|calendar\.events|drive|contacts/.test(s)), 'no extra Google scopes');
assert.ok(!hostedRoutePaths.some((r) => /google.*send/.test(r)), 'no Google send route');
assert.ok(hostedRoutePaths.includes('/api/connections/google/gmail/draft'));

for (const text of [doc, connections]) assert.ok(text.includes(GOOGLE_PRODUCTION_REDIRECT_URI), 'production redirect documented');
for (const url of [
  'https://atlas-divinejay.pages.dev/',
  'https://atlas-divinejay.pages.dev/privacy.html',
  'https://atlas-divinejay.pages.dev/terms.html',
]) assert.ok(doc.includes(url), `verification doc lists ${url}`);

assert.match(privacy, /Google email and calendar/);
assert.match(privacy, /no send endpoint/);
assert.match(privacy, /Limited Use/);
assert.match(privacy, /does not sell personal data/);
assert.match(privacy, /encrypted before storage/);
assert.match(terms, /does not send email/);
assert.match(doc, /Demo video script/);
assert.match(doc, /Security assessment/);
assert.match(doc, /support email/i);

console.log('google verification prep ok, scopes and pages match code');
