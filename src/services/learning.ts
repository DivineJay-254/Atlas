// Atlas learning loop: feedback, memory, and improvement.
//
// Atlas should get better for anybody who uses the internet. This loop
// is simple and inspectable. A person rates a result, adds a correction,
// or states a preference. Atlas stores it locally, turns repeated
// corrections into lessons, and can show exactly what it learned.
// Nothing here trains a model, uploads private data, or changes Atlas
// code on its own. Lessons are advice for future answers and plans.

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

export type FeedbackKind = 'helpful' | 'not_helpful' | 'correction' | 'preference' | 'idea';

export interface FeedbackEntry {
  id: string;
  kind: FeedbackKind;
  text: string;
  context: string;
  rating: number | null;
  createdAt: string;
}

export interface BetaInterest {
  id: string;
  name: string;
  email: string;
  useCase: string;
  platform: string;
  createdAt: string;
}

function stateDir(): string {
  const dir = process.env.ATLAS_STATE_DIR || path.join(os.homedir(), '.atlas');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function readJson<T>(file: string, fallback: T): T {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch { /* start clean rather than crash */ }
  return fallback;
}

function writeJson(file: string, value: unknown) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
}

function feedbackFile() { return path.join(stateDir(), 'feedback.json'); }
function betaFile() { return path.join(stateDir(), 'beta-testers.json'); }

export function listFeedback(): FeedbackEntry[] {
  const rows = readJson<FeedbackEntry[]>(feedbackFile(), []);
  return Array.isArray(rows) ? rows.slice().reverse() : [];
}

export function addFeedback(input: { kind?: string; text?: string; context?: string; rating?: number }): FeedbackEntry {
  const kinds: FeedbackKind[] = ['helpful', 'not_helpful', 'correction', 'preference', 'idea'];
  const kind = kinds.includes(input.kind as FeedbackKind) ? (input.kind as FeedbackKind) : 'idea';
  const text = String(input.text || '').trim().slice(0, 1000);
  if (!text) throw new Error('Tell Atlas what worked, what failed, or what to remember.');
  const entry: FeedbackEntry = {
    id: crypto.randomUUID(),
    kind,
    text,
    context: String(input.context || '').trim().slice(0, 300),
    rating: Number.isFinite(Number(input.rating)) ? Math.min(5, Math.max(1, Number(input.rating))) : null,
    createdAt: new Date().toISOString(),
  };
  const rows = readJson<FeedbackEntry[]>(feedbackFile(), []);
  rows.push(entry);
  writeJson(feedbackFile(), rows.slice(-500));
  return entry;
}

export function learningSummary() {
  const rows = listFeedback();
  const counts = rows.reduce<Record<string, number>>((acc, row) => {
    acc[row.kind] = (acc[row.kind] || 0) + 1;
    return acc;
  }, {});
  const lessons = rows
    .filter((row) => row.kind === 'correction' || row.kind === 'preference')
    .slice(0, 10)
    .map((row) => row.text);
  const ideas = rows.filter((row) => row.kind === 'idea').slice(0, 10).map((row) => row.text);
  const rated = rows.filter((row) => row.rating);
  const averageRating = rated.length
    ? Math.round((rated.reduce((sum, row) => sum + Number(row.rating || 0), 0) / rated.length) * 10) / 10
    : null;
  return {
    status: 'success',
    totalFeedback: rows.length,
    counts,
    averageRating,
    lessons,
    ideas,
    recent: rows.slice(0, 10),
    note: 'Lessons stay on this computer. Atlas uses them as guidance for future answers and plans. You can review them here any time.',
  };
}

export function learningContextForPrompt(): string {
  const summary = learningSummary();
  if (!summary.lessons.length) return '';
  return `User feedback lessons, follow them where relevant: ${summary.lessons.slice(0, 5).join(' | ')}`;
}

export function betaInfo() {
  return {
    status: 'success',
    title: 'Test Atlas early',
    summary: 'Atlas is for anybody who uses the internet and needs a helper that can think, plan, and do work with approval. Students, creators, small business owners, freelancers, newcomers, data workers, and busy people at home are all welcome.',
    tryFirst: [
      'Say run demo and watch a complete sample task.',
      'Say make a plan, then give Atlas a real goal.',
      'Try voice, system check, morning briefing, focus timer, and computer vision.',
      'Tell Atlas what worked and what failed. That feedback becomes lessons.',
    ],
    feedbackPrompt: 'What did you try, what happened, and what should Atlas do better next time?',
    privacy: 'Beta feedback and interest details stay on this computer unless you choose to send them to the Atlas team.',
  };
}

export function addBetaInterest(input: { name?: string; email?: string; useCase?: string; platform?: string }): BetaInterest {
  const email = String(input.email || '').trim().slice(0, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('That email address does not look valid.');
  const entry: BetaInterest = {
    id: crypto.randomUUID(),
    name: String(input.name || '').trim().slice(0, 120),
    email,
    useCase: String(input.useCase || '').trim().slice(0, 500),
    platform: String(input.platform || '').trim().slice(0, 80),
    createdAt: new Date().toISOString(),
  };
  const rows = readJson<BetaInterest[]>(betaFile(), []);
  rows.push(entry);
  writeJson(betaFile(), rows.slice(-500));
  return entry;
}
