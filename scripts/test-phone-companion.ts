import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  PHONE_PERMISSION_MODEL,
  PHONE_ROADMAP,
  assessPhoneControlRequest,
  detectPhonePlatform,
  getPhoneInstallGuidance,
  isPhoneUserAgent,
} from '../src/services/phoneCompanion';

const iphone =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const android =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
const desktop =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';

assert.equal(detectPhonePlatform(iphone), 'ios');
assert.equal(detectPhonePlatform(android), 'android');
assert.equal(detectPhonePlatform(desktop), 'other');
assert.equal(isPhoneUserAgent(iphone), true);
assert.equal(isPhoneUserAgent(desktop), false);

const iosGuidance = getPhoneInstallGuidance({ userAgent: iphone });
assert.equal(iosGuidance.status, 'manual_ios');
assert.ok(iosGuidance.steps.some((step) => step.includes('Add to Home Screen')));
assert.ok(iosGuidance.note.includes('cannot control your phone'));

const androidPrompt = getPhoneInstallGuidance({ userAgent: android, canPrompt: true });
assert.equal(androidPrompt.status, 'prompt_available');
assert.ok(androidPrompt.steps.some((step) => step.includes('Install Atlas')));

const installed = getPhoneInstallGuidance({ userAgent: android, isInstalled: true });
assert.equal(installed.status, 'installed');

assert.deepEqual(
  PHONE_ROADMAP.map((item) => item.phase),
  ['now', 'next', 'later'],
);
assert.equal(PHONE_ROADMAP[0].status, 'available');
assert.ok(PHONE_PERMISSION_MODEL.every((item) => item.availableNow === false));
assert.ok(
  PHONE_PERMISSION_MODEL.filter((item) => item.risk === 'high').every(
    (item) => item.confirmation !== 'pairing',
  ),
  'high risk phone scopes must not be granted once at pairing',
);

// Even a perfectly shaped future request cannot execute today. This is
// the no fake control guarantee.
const assessment = assessPhoneControlRequest(
  {
    scope: 'accessibility_actions',
    pairedDeviceId: 'phone-1',
    grantExpiresAt: '2027-01-02T15:00:00.000Z',
    userPresent: true,
    actionSummary: 'Tap Send in the messages app',
  },
  new Date('2027-01-02T14:00:00.000Z'),
);
assert.equal(assessment.canExecute, false);
assert.equal(assessment.status, 'not_available');
assert.ok(assessment.message.includes('cannot perform'));
assert.ok(assessment.requiredGates.some((gate) => gate.includes('immediate stop')));
assert.ok(assessment.requiredGates.some((gate) => gate.includes('audit log')));
assert.ok(assessment.requiredGates.some((gate) => gate.includes('Never bypass passwords')));

const expired = assessPhoneControlRequest(
  {
    scope: 'screen_view',
    pairedDeviceId: 'phone-1',
    grantExpiresAt: '2027-01-02T13:00:00.000Z',
    userPresent: true,
    actionSummary: 'Look at the current screen',
  },
  new Date('2027-01-02T14:00:00.000Z'),
);
assert.ok(expired.blockers.some((blocker) => blocker.includes('expired')));

const docs = readFileSync(new URL('../docs/PHONE.md', import.meta.url), 'utf8');
for (const phrase of [
  'installable companion',
  'cannot control the phone',
  'Secure device pairing',
  'iOS does not allow',
  'short lived',
  'revoke',
  'audit log',
  'canExecute: false',
]) {
  assert.ok(docs.includes(phrase), `docs/PHONE.md missing: ${phrase}`);
}

const vite = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
assert.ok(vite.includes("short_name: 'Atlas'"));
assert.ok(vite.includes("display: 'standalone'"));
assert.ok(vite.includes('pwa-maskable-512x512.png'));

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(index.includes('viewport-fit=cover'));
assert.ok(index.includes('apple-mobile-web-app-title'));
assert.ok(index.includes('mobile-web-app-capable'));

const downloadPanel = readFileSync(
  new URL('../src/components/DownloadAtlas.tsx', import.meta.url),
  'utf8',
);
assert.ok(downloadPanel.includes('Atlas on your phone'));
assert.ok(downloadPanel.includes('cannot control your phone'));

console.log('phone companion ok');
