// Durable local undo journal for Atlas file and data actions.
// Every move, trash, folder creation, organize run, and CSV transform
// records how to reverse it in ~/.atlas/undo-journal.json. Undo never
// overwrites a file that came back in the meantime. It reports instead.

import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

export type UndoKind = 'move' | 'trash' | 'organize' | 'create_folder' | 'data_csv';

export interface UndoItem {
  from: string;
  to: string;
}

export interface UndoEntry {
  id: string;
  kind: UndoKind;
  description: string;
  items: UndoItem[];
  folder?: string;
  data?: { operation: string; originalCsv: string; resultCsv?: string };
  createdAt: string;
  undoneAt?: string;
}

const MAX_ENTRIES = 50;
const MAX_CSV_CHARS = 2_000_000;

export function undoJournalFile(): string {
  return process.env.ATLAS_UNDO_JOURNAL || path.join(os.homedir(), '.atlas', 'undo-journal.json');
}

export function loadUndoJournal(): UndoEntry[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(undoJournalFile(), 'utf8'));
    return Array.isArray(parsed) ? parsed.slice(-MAX_ENTRIES) : [];
  } catch {
    return [];
  }
}

function saveUndoJournal(entries: UndoEntry[]): void {
  try {
    const file = undoJournalFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(entries.slice(-MAX_ENTRIES), null, 2), 'utf8');
  } catch {
    // Undo is best effort if the home folder is read only.
  }
}

export function recordUndo(entry: Omit<UndoEntry, 'id' | 'createdAt'>): UndoEntry {
  const full: UndoEntry = {
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    data: entry.data
      ? { ...entry.data, originalCsv: entry.data.originalCsv.slice(0, MAX_CSV_CHARS) }
      : undefined,
  };
  const entries = loadUndoJournal();
  entries.push(full);
  saveUndoJournal(entries);
  return full;
}

export function listUndo(limit = 10): Array<Pick<UndoEntry, 'id' | 'kind' | 'description' | 'createdAt' | 'undoneAt'>> {
  return loadUndoJournal()
    .slice(-Math.max(1, Math.min(50, limit)))
    .reverse()
    .map(({ id, kind, description, createdAt, undoneAt }) => ({ id, kind, description, createdAt, undoneAt }));
}

function uniqueDestination(target: string): string {
  if (!fs.existsSync(target)) return target;
  const ext = path.extname(target);
  const base = path.basename(target, ext);
  let n = 1;
  let candidate = path.join(path.dirname(target), `${base} (restored ${n})${ext}`);
  while (fs.existsSync(candidate)) {
    n += 1;
    candidate = path.join(path.dirname(target), `${base} (restored ${n})${ext}`);
  }
  return candidate;
}

export function undoLastAction(): Record<string, any> {
  const entries = loadUndoJournal();
  const index = [...entries].map((e, i) => ({ e, i })).reverse().find(({ e }) => !e.undoneAt)?.i;
  if (index === undefined) {
    return { status: 'empty', message: 'Nothing to undo. Atlas records file moves, trash, organize runs, new folders, and CSV changes here.' };
  }
  const entry = entries[index];

  if (entry.kind === 'data_csv' && entry.data) {
    entry.undoneAt = new Date().toISOString();
    saveUndoJournal(entries);
    return {
      status: 'success',
      kind: entry.kind,
      reverted: entry.description,
      restoredCsv: entry.data.originalCsv,
      message: `Undone: ${entry.description}. Your original CSV is restored in this result.`,
    };
  }

  if (entry.kind === 'create_folder' && entry.folder) {
    let removed = false;
    try {
      if (fs.existsSync(entry.folder) && fs.readdirSync(entry.folder).length === 0) {
        fs.rmdirSync(entry.folder);
        removed = true;
      }
    } catch { /* report below */ }
    entry.undoneAt = new Date().toISOString();
    saveUndoJournal(entries);
    return {
      status: removed ? 'success' : 'partial',
      kind: entry.kind,
      reverted: entry.description,
      restoredCount: removed ? 1 : 0,
      message: removed
        ? `Undone: ${entry.description}. The empty folder was removed.`
        : `Folder kept because it is not empty anymore: ${entry.folder}. Nothing was deleted.`,
    };
  }

  let restored = 0;
  const conflicts: string[] = [];
  for (const item of [...entry.items].reverse()) {
    try {
      if (!fs.existsSync(item.to)) {
        conflicts.push(`Missing: ${item.to}`);
        continue;
      }
      fs.mkdirSync(path.dirname(item.from), { recursive: true });
      const destination = uniqueDestination(item.from);
      if (destination !== item.from) conflicts.push(`Kept both copies, restored as ${path.basename(destination)}`);
      fs.renameSync(item.to, destination);
      restored += 1;
    } catch (err: any) {
      conflicts.push(String(err?.message || err).slice(0, 160));
    }
  }
  entry.undoneAt = new Date().toISOString();
  saveUndoJournal(entries);
  return {
    status: restored === entry.items.length && conflicts.length === 0 ? 'success' : 'partial',
    kind: entry.kind,
    reverted: entry.description,
    restoredCount: restored,
    totalCount: entry.items.length,
    conflicts,
    message: `Undone: ${entry.description}. ${restored} of ${entry.items.length} item(s) restored.${conflicts.length ? ` Notes: ${conflicts.join('; ')}` : ''}`,
  };
}
