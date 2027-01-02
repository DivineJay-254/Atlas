// Tests for teach mode, reminders, offline guidance, Ollama detection,
// and the durable undo journal. No network, no real user files.

import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  createTeachSession,
  detectOllama,
  dueReminders,
  nextReminderAfterDone,
  offlineGuidance,
  parseReminder,
  parseTeachCommand,
  teachPrompt,
  teachProgress,
} from '../src/services/atlasPerfect';
import { cleanCsv, organizeApply } from '../src/services/computerUse';
import { listUndo, undoLastAction } from '../src/services/undoJournal';

const now = new Date('2027-01-02T12:00:00');

// Teach mode
assert.deepEqual(parseTeachCommand('Teach me JavaScript'), { action: 'start', topic: 'JavaScript' });
assert.deepEqual(parseTeachCommand('quiz me'), { action: 'quiz' });
assert.deepEqual(parseTeachCommand('next lesson'), { action: 'next' });
assert.deepEqual(parseTeachCommand('stop teach mode'), { action: 'stop' });
const session = createTeachSession('software engineering', now);
assert.match(teachPrompt(session), /warm, clear lecturer/);
assert.match(teachPrompt(session, 'quiz'), /three short questions/);
assert.match(teachProgress(session), /lesson step 1/);
console.log('teach mode ok');

// Reminders
const in20 = parseReminder('Remind me in 20 minutes to drink water', now);
assert.equal(in20?.text, 'drink water');
assert.equal(in20?.dueAt, new Date(now.getTime() + 20 * 60_000).toISOString());
const tomorrow = parseReminder('Remind me tomorrow at 9am to call home', now);
assert.equal(tomorrow?.text, 'call home');
assert.equal(new Date(tomorrow!.dueAt).getHours(), 9);
const daily = parseReminder('Remind me every day at 7pm to study', now);
assert.equal(daily?.repeat, 'daily');
assert.equal(daily?.text, 'study');
const due = dueReminders([{
  id: 'r1', text: 'stretch', dueAt: new Date(now.getTime() - 1000).toISOString(), createdAt: now.toISOString(),
}], now);
assert.equal(due.length, 1);
const nextDaily = nextReminderAfterDone({ ...due[0], repeat: 'daily' }, now);
assert.ok(nextDaily && Date.parse(nextDaily.dueAt) > now.getTime());
console.log('reminders ok');

// Offline guidance and Ollama detection with a mock fetch
const mockFetch = async () => new Response(JSON.stringify({
  models: [{ name: 'llama3.1:latest' }, { name: 'llava:latest' }],
}), { status: 200, headers: { 'Content-Type': 'application/json' } });
const ollama = await detectOllama('http://localhost:11434/v1', mockFetch as typeof fetch);
assert.equal(ollama.reachable, true);
assert.deepEqual(ollama.models, ['llama3.1:latest', 'llava:latest']);
assert.match(offlineGuidance({ online: false, ollama }), /Ollama is running/);
assert.match(offlineGuidance({ online: false, ollama: null, platform: 'Win32' }), /ollama pull llama3.1/);
const missing = await detectOllama('http://localhost:11434', (async () => { throw new Error('refused'); }) as typeof fetch);
assert.equal(missing.reachable, false);
console.log('offline brain ok');

// Undo journal with temp files only
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-perfect-'));
process.env.ATLAS_UNDO_JOURNAL = path.join(temp, 'undo.json');
process.env.ATLAS_AUDIT_LOG = path.join(temp, 'audit.jsonl');
try {
  fs.writeFileSync(path.join(temp, 'notes.txt'), 'hello');
  fs.writeFileSync(path.join(temp, 'photo.png'), 'png');
  const organized = organizeApply(temp);
  assert.equal(organized.movedCount, 2);
  assert.ok(fs.existsSync(path.join(temp, 'Documents', 'notes.txt')));
  assert.equal(listUndo()[0].kind, 'organize');
  const undoneFiles = undoLastAction();
  assert.equal(undoneFiles.status, 'success');
  assert.ok(fs.existsSync(path.join(temp, 'notes.txt')));
  assert.ok(fs.existsSync(path.join(temp, 'photo.png')));

  const originalCsv = 'name,email\n Divine ,divine@example.com\nDivine,divine@example.com\n';
  const cleaned = cleanCsv(originalCsv);
  assert.equal(cleaned.rowsOut, 1);
  const undoneCsv = undoLastAction();
  assert.equal(undoneCsv.status, 'success');
  assert.equal(undoneCsv.restoredCsv, originalCsv);

  const empty = undoLastAction();
  assert.equal(empty.status, 'empty');
  console.log('undo ok, files and CSV restored');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
  delete process.env.ATLAS_UNDO_JOURNAL;
  delete process.env.ATLAS_AUDIT_LOG;
}

console.log('Atlas perfect tests passed.');
