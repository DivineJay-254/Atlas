// Teach mode, proactive local reminders, and offline brain guidance.
// Pure logic plus small local storage helpers. No keys, no network.

export interface TeachSession {
  topic: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  step: number;
  score: number;
  answered: number;
  startedAt: string;
  updatedAt: string;
}

export interface Reminder {
  id: string;
  text: string;
  dueAt: string;
  createdAt: string;
  doneAt?: string;
  notifiedAt?: string;
  repeat?: 'daily' | 'weekly';
}

const TEACH_KEY = 'atlas.teachMode.v1';
const REMINDER_KEY = 'atlas.reminders.v1';

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function parseTeachCommand(input: string): { action: 'start' | 'next' | 'quiz' | 'progress' | 'stop'; topic?: string } | null {
  const text = String(input || '').trim().replace(/[.!?]+$/, '');
  const lower = text.toLowerCase();
  if (/^(stop|end|exit|leave) (teach|teaching|lesson|class)( mode)?$/.test(lower)) return { action: 'stop' };
  if (/^(next|continue|next lesson|continue lesson|keep teaching)$/.test(lower)) return { action: 'next' };
  if (/^(quiz me|test me|ask me questions|quiz)$/.test(lower)) return { action: 'quiz' };
  if (/^(teach|lesson|class) progress$/.test(lower) || lower === 'how am i doing in class') return { action: 'progress' };
  const match = text.match(/^(?:teach me|start teach(?:ing)?(?: mode)?(?: about| on)?|lesson on|class on|tutor me (?:in|on))\s+(.+)$/i);
  if (match) return { action: 'start', topic: match[1].trim().slice(0, 120) };
  if (/^teach mode$/i.test(text)) return { action: 'start', topic: '' };
  return null;
}

export function createTeachSession(topic: string, now = new Date()): TeachSession {
  const clean = String(topic || '').trim().slice(0, 120) || 'software engineering';
  const level = /advanced|expert|deep/i.test(clean) ? 'advanced'
    : /intermediate|next level/i.test(clean) ? 'intermediate' : 'beginner';
  return {
    topic: clean.replace(/\b(beginner|intermediate|advanced|expert)\b/gi, '').trim() || clean,
    level,
    step: 1,
    score: 0,
    answered: 0,
    startedAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export function teachPrompt(session: TeachSession, action: 'start' | 'next' | 'quiz' = 'start'): string {
  const base = `Teach mode. You are a warm, clear lecturer teaching ${session.topic} at ${session.level} level. This is lesson step ${session.step}. Keep it conversational and practical.`;
  if (action === 'quiz') {
    return `${base} Quiz me now with exactly three short questions, one easy, one medium, one practical. Number them. Do not give the answers yet. Tell me to answer in my own words.`;
  }
  if (action === 'next') {
    return `${base} Continue from the last lesson without repeating it. Teach the next idea in small steps, give one real example, one tiny exercise I can do now, then ask one check question. End by telling me I can say quiz me, next lesson, or stop teach mode.`;
  }
  return `${base} Start with a simple map of what we will learn, teach the first idea in plain words, give one real example, one tiny exercise, then ask one check question. Keep the first lesson focused, not too long. End by telling me I can say quiz me, next lesson, or stop teach mode.`;
}

export function advanceTeachSession(session: TeachSession, now = new Date()): TeachSession {
  return { ...session, step: session.step + 1, updatedAt: now.toISOString() };
}

export function teachProgress(session: TeachSession | null): string {
  if (!session) return 'Teach mode is not running. Say teach me, then a topic, for example teach me JavaScript.';
  const score = session.answered ? ` Quiz score so far: ${session.score} of ${session.answered}.` : '';
  return `Teach mode: ${session.topic}, ${session.level} level, lesson step ${session.step}.${score} Say next lesson, quiz me, or stop teach mode.`;
}

export function loadTeachSession(): TeachSession | null {
  try {
    const raw = storage()?.getItem(TEACH_KEY);
    return raw ? JSON.parse(raw) as TeachSession : null;
  } catch { return null; }
}

export function saveTeachSession(session: TeachSession | null): void {
  try {
    if (session) storage()?.setItem(TEACH_KEY, JSON.stringify(session));
    else storage()?.removeItem(TEACH_KEY);
  } catch { /* local only */ }
}

function parseClock(text: string): { hour: number; minute: number } | null {
  const match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const suffix = String(match[3] || '').toLowerCase();
  if (suffix === 'pm' && hour < 12) hour += 12;
  if (suffix === 'am' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export function parseReminder(input: string, now = new Date()): Omit<Reminder, 'id' | 'createdAt'> | null {
  const text = String(input || '').trim().replace(/[.!?]+$/, '');
  const lower = text.toLowerCase();
  if (!/^(remind me|set a reminder|reminder)\b/.test(lower)) return null;
  const repeat = /\bevery day|daily\b/.test(lower) ? 'daily' as const
    : /\bevery week|weekly\b/.test(lower) ? 'weekly' as const : undefined;
  let due: Date | null = null;
  const relative = lower.match(/\bin\s+(\d{1,4})\s*(minute|minutes|min|hour|hours|day|days)\b/);
  if (relative) {
    const amount = Number(relative[1]);
    const unit = relative[2];
    const ms = unit.startsWith('min') ? amount * 60_000
      : unit.startsWith('hour') ? amount * 3_600_000 : amount * 86_400_000;
    due = new Date(now.getTime() + ms);
  } else {
    const clock = parseClock(lower.replace(/\bin\s+\d+\s*(minutes?|hours?|days?)\b/, ''));
    due = new Date(now);
    if (/\btomorrow\b/.test(lower)) due.setDate(due.getDate() + 1);
    if (clock) due.setHours(clock.hour, clock.minute, 0, 0);
    else if (/\btomorrow\b/.test(lower)) due.setHours(9, 0, 0, 0);
    else return null;
    if (!/\btomorrow\b/.test(lower) && due.getTime() <= now.getTime()) due.setDate(due.getDate() + 1);
  }
  let label = text
    .replace(/^(remind me|set a reminder|reminder)\s*/i, '')
    .replace(/\b(in\s+\d{1,4}\s*(minutes?|mins?|hours?|days?)|tomorrow|today|every day|daily|every week|weekly)\b/gi, '')
    .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(am|pm)?\b/gi, '')
    .replace(/^\s*(to|about|that)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!label) label = 'your reminder';
  return { text: label.slice(0, 240), dueAt: due.toISOString(), repeat };
}

export function isReminderListCommand(input: string): boolean {
  return /^(my reminders|show reminders|list reminders|what reminders do i have)[.!?]*$/i.test(String(input || '').trim());
}

export function dueReminders(reminders: Reminder[], now = new Date()): Reminder[] {
  return reminders.filter((r) => !r.doneAt && !r.notifiedAt && Date.parse(r.dueAt) <= now.getTime());
}

export function nextReminderAfterDone(reminder: Reminder, now = new Date()): Reminder | null {
  if (!reminder.repeat) return null;
  const due = new Date(reminder.dueAt);
  const stepMs = reminder.repeat === 'daily' ? 86_400_000 : 7 * 86_400_000;
  while (due.getTime() <= now.getTime()) due.setTime(due.getTime() + stepMs);
  return {
    ...reminder,
    id: `${reminder.id}-${due.getTime()}`,
    dueAt: due.toISOString(),
    createdAt: now.toISOString(),
    doneAt: undefined,
    notifiedAt: undefined,
  };
}

export function loadReminders(): Reminder[] {
  try {
    const raw = storage()?.getItem(REMINDER_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(-100) : [];
  } catch { return []; }
}

export function saveReminders(reminders: Reminder[]): Reminder[] {
  const clean = reminders.slice(-100);
  try { storage()?.setItem(REMINDER_KEY, JSON.stringify(clean)); } catch { /* local only */ }
  return clean;
}

export function addReminder(input: string, now = new Date()): { reminder: Reminder; reminders: Reminder[] } | null {
  const parsed = parseReminder(input, now);
  if (!parsed) return null;
  const reminder: Reminder = {
    ...parsed,
    id: `rem-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now.toISOString(),
  };
  const reminders = saveReminders([...loadReminders(), reminder]);
  return { reminder, reminders };
}

export function reminderReply(reminder: Reminder): string {
  const when = new Date(reminder.dueAt).toLocaleString([], {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
  const repeat = reminder.repeat ? `, repeating ${reminder.repeat}` : '';
  return `Done. I will remind you to ${reminder.text} on ${when}${repeat}. Reminders stay on this device and Atlas will speak up here when it is time.`;
}

export function reminderListReply(reminders: Reminder[], now = new Date()): string {
  const open = reminders.filter((r) => !r.doneAt).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  if (!open.length) return 'You have no reminders saved. Say remind me in 20 minutes to drink water, or remind me tomorrow at 9am to call home.';
  const lines = open.slice(0, 8).map((r) => {
    const due = new Date(r.dueAt);
    const overdue = due.getTime() <= now.getTime() ? 'due now, ' : '';
    return `${overdue}${r.text}, ${due.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}${r.repeat ? `, ${r.repeat}` : ''}`;
  });
  return `Your reminders: ${lines.join('; ')}.`;
}

export interface OllamaStatus {
  reachable: boolean;
  models: string[];
  baseUrl: string;
  error?: string;
}

export function ollamaSetupSteps(platform = ''): string[] {
  const lower = platform.toLowerCase();
  const install = lower.includes('win')
    ? 'Install Ollama from ollama.com for Windows, then open it once.'
    : lower.includes('mac')
      ? 'Install Ollama from ollama.com for Mac, then open it once.'
      : 'Install Ollama from ollama.com for Linux, or use the Linux install command on that page.';
  return [
    install,
    'Pull a small model first: ollama pull llama3.1',
    'Keep Ollama running, then in Atlas Settings choose Ollama, on this computer, no key.',
    'Tap Test provider. If Atlas finds Ollama, answers stay on your computer and work offline after the model download.',
    'On a Chromebook, Ollama may run in the Linux container if the device has enough memory. If it is too slow, use Atlas Cloud when online and local mode offline.',
  ];
}

export function offlineGuidance(input: {
  online: boolean;
  provider?: string;
  ollama?: OllamaStatus | null;
  platform?: string;
}): string {
  const provider = String(input.provider || 'cloud');
  if (!input.online) {
    if (input.ollama?.reachable) {
      return `You are offline, but Ollama is running on this computer${input.ollama.models.length ? ` with ${input.ollama.models.slice(0, 3).join(', ')}` : ''}. Choose Ollama in Settings for a full offline brain. Local mode, teach mode plans, reminders, briefing, focus, files, and data tools still work. Messages for Atlas Cloud will queue and send when you are back.`;
    }
    return `You are offline. Local mode still works for briefing, focus, reminders, teach mode plans, files, and data tools. Messages for Atlas Cloud will queue and send when you are back. For a full offline brain, set up Ollama once: ${ollamaSetupSteps(input.platform).join(' ')}`;
  }
  if (input.ollama?.reachable) {
    return `Ollama is running on this computer${input.ollama.models.length ? ` with ${input.ollama.models.slice(0, 3).join(', ')}` : ''}. You can choose Ollama in Settings for private offline answers, or keep Atlas Cloud for the free hosted brain.`;
  }
  if (provider === 'ollama') {
    return `Atlas is set to Ollama, but I could not reach it on this computer. ${ollamaSetupSteps(input.platform).join(' ')}`;
  }
  return `Atlas Cloud is your online brain. For offline answers, set up Ollama once on this computer. ${ollamaSetupSteps(input.platform).join(' ')}`;
}

export async function detectOllama(baseUrl = 'http://localhost:11434', fetchImpl: typeof fetch = fetch): Promise<OllamaStatus> {
  const cleanBase = String(baseUrl || 'http://localhost:11434').replace(/\/v1\/?$/, '').replace(/\/$/, '');
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 1800) : null;
    const res = await fetchImpl(`${cleanBase}/api/tags`, controller ? { signal: controller.signal } : undefined);
    if (timer) clearTimeout(timer);
    if (!res.ok) return { reachable: false, models: [], baseUrl: cleanBase, error: `Ollama answered ${res.status}` };
    const data: any = await res.json().catch(() => ({}));
    const models = Array.isArray(data?.models)
      ? data.models.map((m: any) => String(m?.name || m?.model || '')).filter(Boolean).slice(0, 20)
      : [];
    return { reachable: true, models, baseUrl: cleanBase };
  } catch (err: any) {
    return { reachable: false, models: [], baseUrl: cleanBase, error: String(err?.message || err).slice(0, 160) };
  }
}
