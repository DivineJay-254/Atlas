// Desktop computer use tests. These never move the real mouse or type
// on a real keyboard. They cover validation, approval gates, emergency
// stop, platform honesty, audit privacy, and the data tools.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.ATLAS_AUDIT_LOG = path.join(os.tmpdir(), `atlas-test-audit-${Date.now()}.jsonl`);

const {
  computerUseStatus,
  detectPlatform,
  executeComputerAction,
  getAuditLog,
  setEmergencyStop,
  validateComputerAction,
  cleanCsv,
  validateCsv,
  annotateQueue,
} = await import('../src/services/computerUse.ts');

// Validation accepts good input and rejects bad input without acting.
assert.deepEqual(validateComputerAction('mouse_click', { x: 10.4, y: 20, button: 'right' }).normalized,
  { x: 10, y: 20, button: 'right' });
assert.throws(() => validateComputerAction('mouse_move', { x: -1, y: 0 }), /0 to 20000/);
assert.throws(() => validateComputerAction('mouse_click', { x: 1, y: 1, button: 'side' }), /left, right, or middle/);
assert.throws(() => validateComputerAction('keyboard_type', { text: '' }), /Text is required/);
assert.throws(() => validateComputerAction('keyboard_type', { text: 'x'.repeat(5001) }), /5000/);
assert.equal(validateComputerAction('keyboard_key', { key: 'ctrl+s' }).normalized.key, 'ctrl+s');
assert.equal(validateComputerAction('keyboard_key', { key: 'cmd+shift+p' }).normalized.key, 'cmd+shift+p');
assert.throws(() => validateComputerAction('keyboard_key', { key: 'ctrl+alt+delete-everything' }), /Key not allowed/);
assert.throws(() => validateComputerAction('open_browser', { url: 'file:///etc/passwd' }), /http/);
assert.throws(() => validateComputerAction('open_app', { app: 'code; rm -rf /' }), /plain app name/);

// Approval gate blocks act actions, emergency stop blocks everything but status.
const unapproved = await executeComputerAction('mouse_move', { x: 1, y: 1 }, false);
assert.equal(unapproved.status, 'blocked');
assert.match(String(unapproved.message), /Approval needed/);
setEmergencyStop(true);
const stopped = await executeComputerAction('keyboard_type', { text: 'hello' }, true);
assert.equal(stopped.status, 'blocked');
assert.match(String(stopped.message), /Emergency stop/);
const statusWhileStopped = await executeComputerAction('status', {}, false);
assert.equal(statusWhileStopped.status, 'success');
setEmergencyStop(false);

// Hosted copies are honest about having no desktop control.
process.env.ATLAS_HOSTING_PLATFORM = 'cloudflare';
const hosted = detectPlatform();
assert.equal(hosted.hosted, true);
assert.equal(hosted.fullControl, false);
const hostedClick = await executeComputerAction('mouse_click', { x: 1, y: 1 }, true);
assert.equal(hostedClick.status, 'blocked');
delete process.env.ATLAS_HOSTING_PLATFORM;

// Status shape is stable for the interface.
const status = await computerUseStatus();
for (const key of ['screenCapture', 'mouse', 'keyboard', 'openApp', 'openBrowser', 'fileOrganize', 'emailDraft', 'dataTools']) {
  assert.equal(typeof (status.capabilities as Record<string, boolean>)[key], 'boolean', key);
}
assert.ok(status.permissionTiers.act.includes('approved'));

// Audit log never contains typed text or email bodies.
await executeComputerAction('email_draft', { to: 'a@example.com', subject: 'Hi', purpose: 'SECRET BODY TEXT' }, false);
const auditText = JSON.stringify(getAuditLog(50));
assert.ok(!auditText.includes('SECRET BODY TEXT'), 'email body leaked into audit log');
assert.ok(fs.existsSync(process.env.ATLAS_AUDIT_LOG));

// Data tools still work.
const cleaned = cleanCsv('name,email\n Amara ,amara@example.com\nAmara,amara@example.com\n');
assert.equal(cleaned.rowsOut, 1);
assert.equal(cleaned.duplicatesRemoved, 1);
const checked = validateCsv('name,email\nBen,not-an-email\n', { requiredColumns: ['name', 'email'] });
assert.equal(checked.valid, false);
const queue = annotateQueue('name\nAmara\n', { labels: ['yes', 'no'] });
assert.ok(queue.csv.includes('atlas_label'));

console.log('Desktop tests passed: validation, approval, emergency stop, hosted honesty, audit privacy, data tools.');
