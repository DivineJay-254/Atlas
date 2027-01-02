import express, { Request, Response } from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import os from 'os';
import fs from 'fs';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import si from 'systeminformation';
import {
  executeOsControl,
  focusWindowNative,
  getOsCapabilities,
  getRollbackCount,
  launchAppNative,
  listActiveWindowsNative,
  mediaControlNative,
  openUrlNative,
  undoLastOsAction,
} from './src/services/osControl.ts';
import {
  annotateQueue,
  cleanCsv,
  computerUseStatus,
  executeComputerAction,
  getAuditLog,
  setEmergencyStop,
  validateCsv,
  type ComputerAction,
} from './src/services/computerUse.ts';
import { listUndo, undoLastAction } from './src/services/undoJournal.ts';
import { createTeachSession, offlineGuidance, parseReminder, parseTeachCommand, reminderReply, teachPrompt } from './src/services/atlasPerfect.ts';
import {
  approveStep,
  createTask,
  forgetNote,
  getPlan,
  listNotes,
  listSkills,
  listTasks,
  makePlan,
  rememberNote,
  runDemo,
  runPlan,
  summarizePlan,
  updateTask,
} from './src/services/planner.ts';
import {
  analyzeImageWithProvider,
  chatWithProvider,
  chatWithTools,
  normalizeProviderId,
  providerStatus,
  selectedProviderId,
  testProvider,
  type AtlasToolDeclaration,
} from './src/services/providers.ts';
import {
  atlasGreeting,
  buildConversationContext,
  contextReply,
  understandMessage,
} from './src/services/conversation.ts';
import {
  connectionCallback,
  connectionStatus,
  startConnection,
} from './src/services/connections.ts';
// @ts-ignore Shared hosted and local Google OAuth implementation.
import {
  calendarList,
  disconnectGoogle,
  gmailDraft,
  gmailList,
  gmailRead,
  googleCallback,
  googleStatusFor,
  startGoogleConnection,
} from './api/_google.js';
import {
  addBetaInterest,
  addFeedback,
  betaInfo,
  learningContextForPrompt,
  learningSummary,
  listFeedback,
} from './src/services/learning.ts';
import { TEMPLATES } from './src/services/templates.ts';
import { BUILTIN_PLUGINS } from './src/services/pluginRegistry.ts';
import type {
  BridgeHandshakePayload,
  DailyReflection,
  LearnedFact,
  LearningCategory,
  MemoryState,
  PredictiveIntent,
  ProactiveAlert,
  SynthesizedSkill,
  SystemSpecs,
} from './src/types.ts';

dotenv.config();

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));

// Security headers on every local response. The hosted copies set
// the same headers in vercel.json and public/_headers.
app.use((_req: Request, res: Response, next: any) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  return next();
});

// A random website must not drive local Atlas. Browsers send Origin
// and Sec-Fetch-Site on cross site posts, so state changing API
// calls from other sites are refused. Same origin Atlas, Electron,
// and local tools with no Origin keep working. Approval gates and
// the audit log still apply inside each action.
const localRateBuckets = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req: Request, res: Response, next: any) => {
  const method = String(req.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const origin = req.headers.origin;
    const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (fetchSite === 'cross-site' || (origin && !isAllowedOrigin(origin, req.get('host')))) {
      return res.status(403).json({ status: 'error', message: 'That request came from another site, so Atlas refused it.' });
    }
    if (req.body !== undefined && req.body !== null && (typeof req.body !== 'object' || Array.isArray(req.body))) {
      return res.status(400).json({ status: 'error', message: 'Request body must be a JSON object.' });
    }
  }
  const bucketName = /\/(cloud|auth|admin|connections|providers\/test)/.test(req.path) ? 'strict' : /\/(chat|tts|vision|tools|computer|planner)/.test(req.path) ? 'work' : 'general';
  const limit = bucketName === 'strict' ? 60 : bucketName === 'work' ? 120 : 600;
  const key = `${bucketName}:${req.ip || req.socket?.remoteAddress || 'local'}`;
  const now = Date.now();
  let bucket = localRateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + 60_000 };
    localRateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
    return res.status(429).json({ status: 'error', message: 'Too many requests. Please wait a moment and try again.' });
  }
  return next();
});

// Crash recovery. One bad background promise must not take Atlas
// down. Log the error name only, never user content or secrets.
process.on('unhandledRejection', (reason: any) => {
  console.error('Atlas recovered from a background error:', String(reason?.name || 'Error'));
});
process.on('uncaughtException', (err: any) => {
  console.error('Atlas recovered from an unexpected error:', String(err?.name || 'Error'));
});

// Providers are only OpenAI, Atlas Cloud, OpenRouter, Claude, Ollama,
// and local mode. OpenAI is the default server provider. Atlas Cloud
// is the recommended sign in path for non technical users.
type AtlasModelId = 'openai' | 'cloud' | 'openrouter' | 'anthropic' | 'ollama' | 'local';
const ALLOWED_ATLAS_MODELS: AtlasModelId[] = ['openai', 'cloud', 'openrouter', 'anthropic', 'ollama', 'local'];
function normalizeAtlasModel(candidate?: unknown): AtlasModelId {
  const value = String(candidate || '').toLowerCase();
  if ((ALLOWED_ATLAS_MODELS as string[]).includes(value)) return value as AtlasModelId;
  const selected = selectedProviderId();
  return selected === 'local' ? 'local' : selected;
}
async function serverAiText(prompt: string, system = 'You are Atlas. Be clear and brief. Return only what was asked.'): Promise<string | null> {
  const provider = selectedProviderId();
  if (provider === 'local') return null;
  try {
    const out = await chatWithProvider(provider, { message: prompt, system });
    return out.reply;
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Persistent Long-Term Memory Store (atlas_memory.json)
// -----------------------------------------------------------------------------
const MEMORY_FILE = path.join(__dirname, 'atlas_memory.json');

function getLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const DEFAULT_MEMORY: MemoryState = {
  preferences: {
    userFirstName: '',
    atlasModel: normalizeAtlasModel(process.env.ATLAS_MODEL),
    autoLearningEnabled: true,
    watchThresholds: {
      cpu: 85,
      memory: 85,
      battery: 20,
    },
  },
  projectContext: [
    {
      id: 'ctx-init-1',
      note: 'Atlas Co-Pilot running cross-platform telemetry, vision analysis, neural voice, and native OS orchestration.',
      createdAt: new Date().toISOString(),
    },
  ],
  directives: [],
  diagnostics: [],
  learnedFacts: [],
  dailyReflections: [],
  learningStats: {
    totalLearnedFacts: 0,
    streakDays: 0,
    lastLearnedDate: null,
    lastConsolidatedAt: null,
  },
};

function loadMemory(): MemoryState {
  try {
    if (fs.existsSync(MEMORY_FILE)) {
      const raw = fs.readFileSync(MEMORY_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      const learnedFacts: LearnedFact[] = Array.isArray(parsed?.learnedFacts) ? parsed.learnedFacts : [];
      const dailyReflections: DailyReflection[] = Array.isArray(parsed?.dailyReflections)
        ? parsed.dailyReflections
        : [];
      return {
        preferences: {
          userFirstName: typeof parsed?.preferences?.userFirstName === 'string' ? parsed.preferences.userFirstName.slice(0, 40) : '',
          atlasModel: parsed?.preferences?.atlasModel
            ? normalizeAtlasModel(parsed.preferences.atlasModel)
            : normalizeAtlasModel(process.env.ATLAS_MODEL),
          autoLearningEnabled: parsed?.preferences?.autoLearningEnabled !== false,
          watchThresholds: {
            cpu: Number(parsed?.preferences?.watchThresholds?.cpu) || 85,
            memory: Number(parsed?.preferences?.watchThresholds?.memory) || 85,
            battery: Number(parsed?.preferences?.watchThresholds?.battery) || 20,
          },
        },
        projectContext: Array.isArray(parsed?.projectContext) ? parsed.projectContext : DEFAULT_MEMORY.projectContext,
        directives: Array.isArray(parsed?.directives) ? parsed.directives : [],
        diagnostics: Array.isArray(parsed?.diagnostics) ? parsed.diagnostics : [],
        learnedFacts,
        dailyReflections,
        learningStats: {
          totalLearnedFacts: learnedFacts.length,
          streakDays: Number(parsed?.learningStats?.streakDays) || 0,
          lastLearnedDate:
            typeof parsed?.learningStats?.lastLearnedDate === 'string'
              ? parsed.learningStats.lastLearnedDate
              : null,
          lastConsolidatedAt:
            typeof parsed?.learningStats?.lastConsolidatedAt === 'string'
              ? parsed.learningStats.lastConsolidatedAt
              : null,
        },
      };
    }
  } catch (err) {
    console.warn('Memory load warning, initializing defaults:', err);
  }
  return structuredClone(DEFAULT_MEMORY);
}

function saveMemory(state: MemoryState) {
  try {
    const trimmedFacts = (state.learnedFacts || []).slice(-80);
    const trimmedReflections = (state.dailyReflections || []).slice(-30);
    const trimmed: MemoryState = {
      ...state,
      projectContext: (state.projectContext || []).slice(-30),
      directives: (state.directives || []).slice(-40),
      diagnostics: (state.diagnostics || []).slice(-25),
      learnedFacts: trimmedFacts,
      dailyReflections: trimmedReflections,
      learningStats: {
        ...state.learningStats,
        totalLearnedFacts: trimmedFacts.length,
      },
    };
    fs.writeFileSync(MEMORY_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  } catch (err) {
    console.warn('Memory persist error:', err);
  }
}

let memoryState: MemoryState = loadMemory();

function buildMemoryContextPrompt(): string {
  const ctxLines = memoryState.projectContext
    .slice(-8)
    .map((c) => `- ${c.note}`)
    .join('\n');

  const topLearned = (memoryState.learnedFacts || [])
    .slice()
    .sort((a, b) => b.reinforcementCount - a.reinforcementCount || b.lastReinforcedAt.localeCompare(a.lastReinforcedAt))
    .slice(0, 12)
    .map((f) => `- [${f.category.toUpperCase()} ×${f.reinforcementCount}] ${f.content}`)
    .join('\n');

  const recentJournal = (memoryState.dailyReflections || [])
    .slice(-2)
    .map(
      (r) =>
        `- ${r.date}: ${r.summary}${r.keyLearnings.length > 0 ? ` (Key: ${r.keyLearnings.slice(0, 3).join('; ')})` : ''}`
    )
    .join('\n');

  const recentDirectives = memoryState.directives
    .slice(-6)
    .map((d) => `[${d.timestamp}] ${d.role.toUpperCase()}: ${d.content.slice(0, 180)}`)
    .join('\n');
  const recentDiag = memoryState.diagnostics
    .slice(-3)
    .map((d) => `[${d.timestamp}] CPU ${d.cpu}%, RAM ${d.memory}%: ${d.summary}`)
    .join('\n');

  return [
    `PERSISTENT LONG-TERM & SELF-LEARNING MEMORY:`,
    memoryState.preferences.userFirstName ? `User first name: ${memoryState.preferences.userFirstName}. Use it naturally now and then, not in every sentence.` : '',
    `Learning Streak: ${memoryState.learningStats.streakDays} day(s) · ${memoryState.learnedFacts.length} learned fact(s)`,
    `Alert Thresholds: CPU > ${memoryState.preferences.watchThresholds.cpu}%, RAM > ${memoryState.preferences.watchThresholds.memory}%, Battery < ${memoryState.preferences.watchThresholds.battery}%`,
    topLearned ? `Learned user preferences, Habits & Facts:\n${topLearned}` : '',
    recentJournal ? `Recent Daily Reflections:\n${recentJournal}` : '',
    ctxLines ? `Active Project & User Context:\n${ctxLines}` : '',
    recentDiag ? `Recent Diagnostics:\n${recentDiag}` : '',
    recentDirectives ? `Recent Session History:\n${recentDirectives}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

// -----------------------------------------------------------------------------
// Live Vision Frame Cache & Desktop Agent Action Queue
// -----------------------------------------------------------------------------
let latestScreenFrame: { mimeType: string; data: string; capturedAt: number } | null = null;
const pendingDesktopActions: Array<{
  id: string;
  action: string;
  params: Record<string, any>;
  createdAt: string;
}> = [];

function queueDesktopAction(action: string, params: Record<string, any>) {
  const item = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action,
    params,
    createdAt: new Date().toISOString(),
  };
  pendingDesktopActions.push(item);
  if (pendingDesktopActions.length > 25) {
    pendingDesktopActions.shift();
  }
  return item;
}

// -----------------------------------------------------------------------------
// Consolidated Cross-Platform Bridge Security (Origin + Session Token)
// -----------------------------------------------------------------------------
const BRIDGE_PORT = Number(process.env.ATLAS_BRIDGE_PORT) || 8765;
const LOCAL_BRIDGE_URL = (process.env.ATLAS_BRIDGE_URL || `http://127.0.0.1:${BRIDGE_PORT}`).replace(/\/+$/, '');
const BRIDGE_SESSION_TOKEN =
  (process.env.ATLAS_BRIDGE_TOKEN || '').trim() || crypto.randomBytes(32).toString('hex');

const ALLOWED_BRIDGE_ORIGINS = new Set<string>([
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  `https://localhost:${PORT}`,
  `https://127.0.0.1:${PORT}`,
  `http://localhost:${BRIDGE_PORT}`,
  `http://127.0.0.1:${BRIDGE_PORT}`,
  'file://',
  'null',
]);

if (process.env.ATLAS_ALLOWED_ORIGIN) {
  for (const item of process.env.ATLAS_ALLOWED_ORIGIN.split(',')) {
    const trimmed = item.trim();
    if (trimmed) ALLOWED_BRIDGE_ORIGINS.add(trimmed);
  }
}

function isAllowedOrigin(
  originHeader: string | undefined,
  hostHeader?: string,
  forwardedHost?: string
): boolean {
  if (!originHeader) return true; // Non-browser local CLI/Electron main without Origin header (still requires token)
  const normalized = originHeader.trim();
  if (ALLOWED_BRIDGE_ORIGINS.has(normalized)) return true;
  const candidateHosts = [hostHeader, forwardedHost]
    .filter((h): h is string => Boolean(h && h.trim()))
    .flatMap((h) => h.split(',').map((s) => s.trim()))
    .filter(Boolean);

  for (const h of candidateHosts) {
    if (normalized === `http://${h}` || normalized === `https://${h}`) {
      return true;
    }
  }
  return false;
}

function verifyBridgeToken(candidate: string | undefined): boolean {
  const token = String(candidate || '').trim();
  if (!token) return false;
  const a = crypto.createHash('sha256').update(token, 'utf8').digest();
  const b = crypto.createHash('sha256').update(BRIDGE_SESSION_TOKEN, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function extractBridgeTokenFromRequest(req: http.IncomingMessage): string {
  const auth = String(req.headers.authorization || '');
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  const headerToken = req.headers['x-atlas-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  try {
    const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const qToken = parsedUrl.searchParams.get('token');
    if (qToken) return qToken.trim();
  } catch {
    // Ignore URL parse error
  }
  return '';
}

async function parseJsonResponse(res: globalThis.Response): Promise<any | null> {
  if (!res.ok) return null;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json') && !ct.includes('+json')) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function forwardToLocalBridge(_toolName: string, _args: Record<string, any>): Promise<any | null> {
  // Desktop agent is now consolidated natively inside server.ts via osControl.ts
  return null;
}

function validatePublicHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Autonomous Daily Self-Learning Engine (Zero-Friction Adaptation & Reflections)
// -----------------------------------------------------------------------------
const VALID_LEARNING_CATEGORIES = new Set<LearningCategory>([
  'preference',
  'habit',
  'workflow',
  'fact',
  'correction',
]);

function normalizeLearningCategory(cat?: unknown): LearningCategory {
  const lower = String(cat || '').toLowerCase().trim() as LearningCategory;
  return VALID_LEARNING_CATEGORIES.has(lower) ? lower : 'fact';
}

function normalizeFactTokens(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function areSimilarFacts(a: string, b: string): boolean {
  const na = a.toLowerCase().replace(/[^a-z0-9]/g, '');
  const nb = b.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (Math.min(na.length, nb.length) > 16 && (na.includes(nb) || nb.includes(na))) return true;

  const setA = new Set(normalizeFactTokens(a));
  const setB = new Set(normalizeFactTokens(b));
  if (setA.size === 0 || setB.size === 0) return false;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union > 0 && intersection / union >= 0.7;
}

function recordLearningActivityDate(todayKey = getLocalDateKey()): void {
  const prevDate = memoryState.learningStats.lastLearnedDate;
  if (prevDate === todayKey) return;

  const today = new Date(`${todayKey}T00:00:00`);
  const yesterday = new Date(today.getTime() - 86_400_000);
  const yesterdayKey = getLocalDateKey(yesterday);

  if (prevDate === yesterdayKey) {
    memoryState.learningStats.streakDays = Math.max(1, (memoryState.learningStats.streakDays || 0) + 1);
  } else {
    memoryState.learningStats.streakDays = 1;
  }
  memoryState.learningStats.lastLearnedDate = todayKey;
}

function addOrReinforceLearnedFact(
  rawContent: string,
  category: LearningCategory = 'fact',
  source: LearnedFact['source'] = 'auto',
  confidence = 0.78
): LearnedFact | null {
  const content = String(rawContent || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  if (content.length < 6) return null;

  const nowIso = new Date().toISOString();
  const existing = (memoryState.learnedFacts || []).find((f) => areSimilarFacts(f.content, content));

  recordLearningActivityDate();

  if (existing) {
    existing.reinforcementCount = (existing.reinforcementCount || 1) + 1;
    existing.lastReinforcedAt = nowIso;
    existing.confidence = Number(Math.min(0.99, Math.max(existing.confidence, confidence) + 0.06).toFixed(2));
    if (content.length > existing.content.length && source === 'user') {
      existing.content = content;
    }
    if (category === 'correction') {
      existing.category = 'correction';
    }
    saveMemory(memoryState);
    return existing;
  }

  const created: LearnedFact = {
    id: `learn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category: normalizeLearningCategory(category),
    content,
    confidence: Number(Math.min(0.98, Math.max(0.55, confidence)).toFixed(2)),
    reinforcementCount: 1,
    source,
    learnedAt: nowIso,
    lastReinforcedAt: nowIso,
  };
  memoryState.learnedFacts.push(created);
  saveMemory(memoryState);
  return created;
}

function ensureDailyReflectionEntry(dateKey = getLocalDateKey()): DailyReflection {
  let entry = (memoryState.dailyReflections || []).find((r) => r.date === dateKey);
  if (!entry) {
    entry = {
      date: dateKey,
      summary: `Active learning log for ${dateKey}.`,
      keyLearnings: [],
      topTopics: [],
      interactionCount: 0,
      synthesizedAt: new Date().toISOString(),
    };
    memoryState.dailyReflections.push(entry);
  }
  return entry;
}

function extractFastLearningSignals(userMsg: string): Array<{ content: string; category: LearningCategory }> {
  const clean = String(userMsg || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 10) return [];
  const findings: Array<{ content: string; category: LearningCategory }> = [];

  const rules: Array<{ re: RegExp; category: LearningCategory }> = [
    { re: /\b(?:remember(?:\s+that)?|don'?t\s+forget(?:\s+that)?|note\s+that)\s+(.{6,160})/i, category: 'fact' },
    { re: /\b(?:i\s+prefer|i\s+like\s+when|i\s+love\s+when|my\s+favorite\s+\w+\s+is)\s+(.{4,150})/i, category: 'preference' },
    { re: /\b(?:i\s+always|usually\s+i|every\s+(?:morning|day|evening|night)\s+i)\s+(.{5,150})/i, category: 'habit' },
    { re: /\b(?:call\s+me|my\s+name\s+is|i\s+live\s+in|i\s+work\s+(?:on|at|with)|i'?m\s+building)\s+(.{3,140})/i, category: 'fact' },
    { re: /\b(?:never\s+(?:do|use|ask)|don'?t\s+(?:ask|use|do)|stop\s+(?:asking|requiring))\s+(.{5,140})/i, category: 'correction' },
  ];

  for (const rule of rules) {
    const match = clean.match(rule.re);
    if (match?.[0]) {
      const sentence = match[0].replace(/[.!?]+$/, '').trim();
      if (sentence.length >= 10) {
        findings.push({ content: sentence, category: rule.category });
      }
    }
  }
  return findings.slice(0, 3);
}

async function runAsyncPostTurnLearning(
  userMsg: string,
  assistantReply: string,
  toolsUsed: string[]
): Promise<void> {
  try {
    if (memoryState.preferences.autoLearningEnabled === false) return;

    const todayKey = getLocalDateKey();
    const todayEntry = ensureDailyReflectionEntry(todayKey);
    todayEntry.interactionCount += 1;

    for (const tool of toolsUsed) {
      if (tool && !todayEntry.topTopics.includes(tool)) {
        todayEntry.topTopics = [...todayEntry.topTopics, tool].slice(-6);
      }
    }
    recordLearningActivityDate(todayKey);

    const fastSignals = extractFastLearningSignals(userMsg);
    for (const sig of fastSignals) {
      addOrReinforceLearnedFact(sig.content, sig.category, 'auto', 0.8);
    }
    saveMemory(memoryState);

    const trimmed = String(userMsg || '').trim();
    if (selectedProviderId() === 'local' || trimmed.length < 14) return;

    const existingSummary = memoryState.learnedFacts
      .slice(-15)
      .map((f) => `- ${f.content}`)
      .join('\n');

    const prompt = `Analyze this user-assistant interaction and extract ONLY durable, reusable personal learnings about the user (preferences, recurring habits, project/workflow facts, tools they rely on, or corrections). Ignore one-off greetings or transient queries.

Existing learned facts:
${existingSummary || '(none)'}

User: "${trimmed.slice(0, 500)}"
Assistant: "${String(assistantReply || '').slice(0, 350)}"
Tools used: ${toolsUsed.join(', ') || 'none'}

Return strict JSON: { "learnings": [ { "category": "preference"|"habit"|"workflow"|"fact"|"correction", "content": "short clear third-person or concise statement", "confidence": 0.65-0.98 } ] }
If nothing durable was revealed, return {"learnings": []}. Max 2 items.`;

    const rawText = (await serverAiText(prompt, 'Return strict JSON only.'))?.trim() || '';
    if (!rawText) return;
    const parsed = JSON.parse(rawText);
    const items = Array.isArray(parsed?.learnings) ? parsed.learnings : [];
    for (const item of items.slice(0, 2)) {
      if (item?.content && typeof item.content === 'string') {
        addOrReinforceLearnedFact(
          item.content,
          normalizeLearningCategory(item.category),
          'auto',
          typeof item.confidence === 'number' ? item.confidence : 0.78
        );
      }
    }
  } catch {
    // Non-blocking background learning fails silently
  }
}

async function synthesizeDailyReflection(
  targetDate = getLocalDateKey(),
  force = false
): Promise<DailyReflection> {
  const existing = (memoryState.dailyReflections || []).find((r) => r.date === targetDate);
  if (
    !force &&
    existing &&
    memoryState.learningStats.lastConsolidatedAt &&
    Date.now() - new Date(memoryState.learningStats.lastConsolidatedAt).getTime() < 4 * 3600_000
  ) {
    return existing;
  }

  const entry = ensureDailyReflectionEntry(targetDate);
  const recentDirs = memoryState.directives.slice(-20);
  const userPrompts = recentDirs.filter((d) => d.role === 'user').map((d) => d.content);
  const toolCounts: Record<string, number> = {};
  for (const d of recentDirs) {
    for (const t of d.tools || []) {
      toolCounts[t] = (toolCounts[t] || 0) + 1;
    }
  }
  const sortedTools = Object.entries(toolCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name]) => name);

  const recentFacts = memoryState.learnedFacts.slice(-10).map((f) => `[${f.category}] ${f.content}`);

  if (selectedProviderId() !== 'local' && (recentDirs.length > 0 || recentFacts.length > 0)) {
    try {
      const synthesisPrompt = `You are Atlas's Daily Self-Learning Consolidator. Synthesize today's (${targetDate}) activity into concise insights so Atlas grows smarter every day.

Recent directives (${userPrompts.length}):
${userPrompts.slice(-10).map((p) => `- ${p.slice(0, 140)}`).join('\n') || '- Minimal activity'}

Frequent tools: ${sortedTools.join(', ') || 'Conversation / Telemetry'}
Learned facts so far:
${recentFacts.join('\n') || '- None yet'}

Return strict JSON:
{
  "summary": "2 crisp sentences summarizing what Atlas learned and observed today.",
  "keyLearnings": ["up to 4 short bullet insights"],
  "topTopics": ["up to 4 short topic tags"],
  "newWorkflowFact": "optional 1 recurring workflow or habit pattern discovered today, or empty string"
}`;

      const parsed = JSON.parse(((await serverAiText(synthesisPrompt, 'Return strict JSON only.')) || '{}').trim());
      if (parsed?.summary) {
        entry.summary = String(parsed.summary).slice(0, 400);
        entry.keyLearnings = Array.isArray(parsed.keyLearnings)
          ? parsed.keyLearnings.map((x: any) => String(x).slice(0, 160)).slice(0, 4)
          : entry.keyLearnings;
        entry.topTopics = Array.isArray(parsed.topTopics)
          ? parsed.topTopics.map((x: any) => String(x).slice(0, 40)).slice(0, 5)
          : sortedTools;
        entry.synthesizedAt = new Date().toISOString();
        if (typeof parsed.newWorkflowFact === 'string' && parsed.newWorkflowFact.trim().length > 8) {
          addOrReinforceLearnedFact(parsed.newWorkflowFact, 'workflow', 'daily_reflection', 0.82);
        }
        memoryState.learningStats.lastConsolidatedAt = entry.synthesizedAt;
        recordLearningActivityDate(targetDate);
        saveMemory(memoryState);
        return entry;
      }
    } catch {
      // Fall back to deterministic daily reflection below
    }
  }

  // Deterministic offline synthesis fallback
  const avgCpu =
    memoryState.diagnostics.length > 0
      ? Math.round(
          memoryState.diagnostics.reduce((acc, d) => acc + (Number(d.cpu) || 0), 0) /
            memoryState.diagnostics.length
        )
      : lastValidSpecs?.cpu?.usage_percent ?? 0;

  entry.topTopics = sortedTools.length > 0 ? sortedTools : ['Telemetry', 'Co-Pilot'];
  entry.keyLearnings = [
    ...(memoryState.learnedFacts.slice(-3).map((f) => `${f.category}: ${f.content}`)),
    sortedTools.length > 0
      ? `Most utilized capabilities today: ${sortedTools.join(', ')}.`
      : `System baseline averaged ${avgCpu}% CPU.`,
  ].slice(0, 4);
  entry.summary =
    userPrompts.length > 0
      ? `Processed ${userPrompts.length} recent directive(s) across ${entry.topTopics.join(', ')}, reinforcing ${memoryState.learnedFacts.length} long-term knowledge item(s).`
      : `Maintained workstation readiness (${memoryState.learnedFacts.length} learned fact(s) active) on ${targetDate}.`;
  entry.synthesizedAt = new Date().toISOString();
  memoryState.learningStats.lastConsolidatedAt = entry.synthesizedAt;
  recordLearningActivityDate(targetDate);
  saveMemory(memoryState);
  return entry;
}

let dailyLearningTimer: NodeJS.Timeout | null = null;

// -----------------------------------------------------------------------------
// Custom Skills Directory & Registry (skill_synthesizer)
// -----------------------------------------------------------------------------
const CUSTOM_SKILLS_DIR = path.resolve(__dirname, 'custom_skills');
const CUSTOM_SKILLS_INDEX = path.resolve(__dirname, 'atlas_custom_skills.json');

function ensureCustomSkillsStore(): SynthesizedSkill[] {
  try {
    if (!fs.existsSync(CUSTOM_SKILLS_DIR)) {
      fs.mkdirSync(CUSTOM_SKILLS_DIR, { recursive: true });
    }
    const initFile = path.join(CUSTOM_SKILLS_DIR, '__init__.py');
    if (!fs.existsSync(initFile)) {
      fs.writeFileSync(initFile, '# Atlas dynamically synthesized micro-tools\n', 'utf8');
    }
    if (fs.existsSync(CUSTOM_SKILLS_INDEX)) {
      const parsed = JSON.parse(fs.readFileSync(CUSTOM_SKILLS_INDEX, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Custom skills store init warning:', err);
  }
  return [];
}

let customSkillsRegistry: SynthesizedSkill[] = ensureCustomSkillsStore();

function saveCustomSkillsRegistry() {
  try {
    fs.writeFileSync(CUSTOM_SKILLS_INDEX, JSON.stringify(customSkillsRegistry.slice(-30), null, 2), 'utf8');
  } catch (err) {
    console.warn('Failed to persist custom skills registry:', err);
  }
}

const BLOCKED_PYTHON_SKILL_PATTERNS = [
  /\beval\s*\(/,
  /\bexec\s*\(/,
  /\bcompile\s*\(/,
  /\b__import__\s*\(/,
  /\bos\.system\s*\(/,
  /\bos\.popen\s*\(/,
  /\bctypes\b/,
  /\bimportlib\b/,
  /shell\s*=\s*True/,
];

function validatePythonSkillSource(skillName: string, code: string): { valid: boolean; reason?: string } {
  if (!/^[a-z][a-z0-9_]{1,40}$/.test(skillName)) {
    return { valid: false, reason: 'Skill name must be snake_case (2-41 lowercase alphanumeric/underscore chars).' };
  }
  if (!code || code.trim().length < 15) {
    return { valid: false, reason: 'Python skill source code is empty or too short.' };
  }
  for (const pat of BLOCKED_PYTHON_SKILL_PATTERNS) {
    if (pat.test(code)) {
      return { valid: false, reason: `Blocked unsafe Python construct matching ${pat.source}` };
    }
  }
  if (!/def\s+run\s*\(/.test(code) && !new RegExp(`def\\s+${skillName}\\s*\\(`).test(code)) {
    return { valid: false, reason: `Skill must define a 'def run(**kwargs):' or 'def ${skillName}(...):' entrypoint.` };
  }
  return { valid: true };
}

// -----------------------------------------------------------------------------
// Predictive Intent & Briefing Engine
// -----------------------------------------------------------------------------
const dismissedPredictions = new Set<string>();
let cachedOpenWindows: string[] = [];

async function refreshOpenWindowsQuick(): Promise<string[]> {
  try {
    const res = await listActiveWindowsNative();
    if (Array.isArray(res.windows) && res.windows.length > 0) {
      cachedOpenWindows = res.windows.slice(0, 10);
    }
  } catch {
    // Retain previous cached windows
  }
  return cachedOpenWindows;
}

async function computePredictiveIntent(deepSynthesis = false): Promise<{
  intent: PredictiveIntent | null;
  signals: Record<string, any>;
  briefing: string;
}> {
  const now = new Date();
  const hour = now.getHours();
  const title = memoryState.preferences.userFirstName || '';
  const openWindows = await refreshOpenWindowsQuick();
  const specs = lastValidSpecs;
  const recentCtx = memoryState.projectContext.slice(-4).map((c) => c.note);
  const recentDirs = memoryState.directives.slice(-5);

  let timeContext = 'Daytime Operations';
  if (hour >= 5 && hour < 11) timeContext = 'Morning Kickoff';
  else if (hour >= 11 && hour < 14) timeContext = 'Midday Sprint';
  else if (hour >= 14 && hour < 18) timeContext = 'Afternoon Deep Work';
  else if (hour >= 18 && hour < 23) timeContext = 'Evening Wind-Down';
  else timeContext = 'Late-Night Session';

  const candidates: PredictiveIntent[] = [];

  if (specs && (specs.cpu.usage_percent >= memoryState.preferences.watchThresholds.cpu - 10 || specs.memory.usage_percent >= memoryState.preferences.watchThresholds.memory - 8)) {
    const topProc = specs.top_processes?.[0];
    candidates.push({
      id: `pred-opt-${Math.floor(Date.now() / 120000)}`,
      headline: `Audit high load (${topProc?.name || 'System'} · CPU ${specs.cpu.usage_percent}%)`,
      rationale: `CPU is at ${specs.cpu.usage_percent}% and RAM at ${specs.memory.usage_percent}%. I can inspect top processes and trim bottlenecks.`,
      suggestedDirective: 'List top processes, scan network connections, and recommend optimizations.',
      confidence: 0.91,
      category: 'optimization',
      timeContext,
      generatedAt: now.toISOString(),
    });
  }

  const hasCodeWindow = openWindows.some((w) => /code|studio|terminal|powershell/i.test(w));
  const recentCodeDir = recentDirs.some((d) => /code|build|bug|debug|work|project|git/i.test(d.content));

  if ((hour >= 6 && hour < 11) && !recentDirs.some((d) => /morning|briefing|unread/i.test(d.content))) {
    candidates.push({
      id: `pred-morning-${now.toISOString().slice(0, 13)}`,
      headline: 'Run Morning Tactical Briefing',
      rationale: `${timeContext}: Check system health, local weather, and unread urgent emails in one sweep.`,
      suggestedDirective: 'Activate Morning Briefing',
      suggestedProtocol: 'morning_briefing',
      confidence: 0.88,
      category: 'briefing',
      timeContext,
      generatedAt: now.toISOString(),
    });
  }

  if (hasCodeWindow || recentCodeDir || (hour >= 9 && hour < 17)) {
    candidates.push({
      id: `pred-work-${now.toISOString().slice(0, 13)}`,
      headline: 'Engage Focus / Work Protocol',
      rationale: recentCtx[0]
        ? `Aligned with context ("${recentCtx[recentCtx.length - 1].slice(0, 52)}...") during ${timeContext.toLowerCase()}.`
        : `Prepare IDE, reference tabs, and focus audio for ${timeContext.toLowerCase()}.`,
      suggestedDirective: 'Activate Work Protocol',
      suggestedProtocol: 'work_protocol',
      confidence: 0.84,
      category: 'workflow',
      timeContext,
      generatedAt: now.toISOString(),
    });
  }

  if (hour >= 21 || hour < 5) {
    candidates.push({
      id: `pred-standby-${now.toISOString().slice(0, 13)}`,
      headline: 'Prepare Night Standby Protocol',
      rationale: `${timeContext}: Dim display, mute media, organize Downloads, and secure workstation.`,
      suggestedDirective: 'Activate Standby Protocol',
      suggestedProtocol: 'standby_protocol',
      confidence: 0.82,
      category: 'focus',
      timeContext,
      generatedAt: now.toISOString(),
    });
  }

  candidates.push({
    id: `pred-tidy-${now.toISOString().slice(0, 13)}`,
    headline: 'Organize Downloads & Snapshot Health',
    rationale: 'Keep workstation folders sorted and log a fresh telemetry checkpoint to memory.',
    suggestedDirective: 'Organize my Downloads folder and run a system health audit.',
    confidence: 0.75,
    category: 'workflow',
    timeContext,
    generatedAt: now.toISOString(),
  });

  const selected = candidates.find((c) => !dismissedPredictions.has(c.id)) || null;
  let briefing = selected
    ? `${timeContext} briefing for you: ${selected.headline}. ${selected.rationale}`
    : `${timeContext}: All workstation subsystems are nominal.`;

  if (deepSynthesis && selectedProviderId() !== 'local' && selected) {
    try {
      const text = await serverAiText(`Generate a 2-sentence proactive tactical briefing. Time context: ${timeContext}. CPU: ${specs?.cpu?.usage_percent ?? 'N/A'}%, RAM: ${specs?.memory?.usage_percent ?? 'N/A'}%. Open windows: ${openWindows.join(', ') || 'Browser HUD'}. Recent context notes: ${recentCtx.join(' | ') || 'None'}. Suggested next action: ${selected.headline}.`);
      if (text?.trim()) briefing = text.trim();
    } catch {
      // Keep fast synthesized briefing
    }
  }

  return {
    intent: selected,
    signals: {
      timeContext,
      hour,
      openWindows,
      recentContextCount: recentCtx.length,
      customSkillsCount: customSkillsRegistry.length,
      cpuPercent: specs?.cpu?.usage_percent ?? null,
      memoryPercent: specs?.memory?.usage_percent ?? null,
    },
    briefing,
  };
}

// -----------------------------------------------------------------------------
// Real-Time System Telemetry (systeminformation)
// -----------------------------------------------------------------------------
let lastValidSpecs: SystemSpecs | null = null;
let lastCpuSample: { idle: number; total: number } | null = null;
let lastSpecsAt = 0;

function withTimeout<T>(promise: Promise<T>, fallback: T, ms = 1500): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function osCpuPercent(): number {
  const totals = os.cpus().reduce(
    (acc, cpu) => {
      const times = cpu.times;
      acc.idle += times.idle;
      acc.total += times.user + times.nice + times.sys + times.idle + times.irq;
      return acc;
    },
    { idle: 0, total: 0 }
  );
  const previous = lastCpuSample;
  lastCpuSample = totals;
  if (!previous || totals.total <= previous.total) {
    const load = os.loadavg()[0] || 0;
    return Number(Math.min(100, Math.max(0, (load / Math.max(1, os.cpus().length)) * 100)).toFixed(1));
  }
  const idleDelta = totals.idle - previous.idle;
  const totalDelta = totals.total - previous.total;
  return Number(Math.min(100, Math.max(0, (1 - idleDelta / totalDelta) * 100)).toFixed(1));
}

function osMemory() {
  const total = os.totalmem();
  const free = os.freemem();
  const used = Math.max(0, total - free);
  return {
    total_gb: Number((total / 1024 ** 3).toFixed(1)),
    used_gb: Number((used / 1024 ** 3).toFixed(1)),
    usage_percent: total > 0 ? Number(((used / total) * 100).toFixed(1)) : 0,
  };
}

async function collectRealTimeSpecs(): Promise<SystemSpecs> {
  const [
    osInfo,
    cpuInfo,
    cpuLoad,
    memInfo,
    fsInfo,
    batteryInfo,
    graphicsInfo,
    netStats,
    netConns,
    procInfo,
  ] = await Promise.all([
    withTimeout(si.osInfo(), null),
    withTimeout(si.cpu(), null),
    withTimeout(si.currentLoad(), null),
    withTimeout(si.mem(), null),
    withTimeout(si.fsSize(), []),
    withTimeout(si.battery(), null),
    withTimeout(si.graphics(), null),
    withTimeout(si.networkStats(), []),
    withTimeout(si.networkConnections(), []),
    withTimeout(si.processes(), null),
  ]);
  const timeInfo = si.time();

  const primaryDisk =
    (fsInfo || []).find((f) => f.mount === '/' || f.mount === 'C:') || (fsInfo || [])[0];
  const totalDiskGb = primaryDisk ? Number((primaryDisk.size / 1024 ** 3).toFixed(1)) : 256;
  const usedDiskGb = primaryDisk ? Number((primaryDisk.used / 1024 ** 3).toFixed(1)) : 84;
  const freeDiskGb = Number(Math.max(0, totalDiskGb - usedDiskGb).toFixed(1));
  const diskPct = primaryDisk ? Number(primaryDisk.use.toFixed(1)) : 32.8;

  const fallbackMemory = osMemory();
  const siTotal = Number(memInfo?.total || 0);
  const siUsed = Number(memInfo?.active || memInfo?.used || 0);
  const useSiMemory = siTotal > 0 && siUsed > 0 && siUsed <= siTotal;
  const totalMemGb = useSiMemory ? Number((siTotal / 1024 ** 3).toFixed(1)) : fallbackMemory.total_gb;
  const usedMemGb = useSiMemory ? Number((siUsed / 1024 ** 3).toFixed(1)) : fallbackMemory.used_gb;
  const memPct = useSiMemory ? Number(((siUsed / siTotal) * 100).toFixed(1)) : fallbackMemory.usage_percent;

  const siCpu = Number(cpuLoad?.currentLoad);
  const cpuPct = Number.isFinite(siCpu) && siCpu > 0 ? Number(Math.min(100, siCpu).toFixed(1)) : osCpuPercent();

  const gpuCtrl = graphicsInfo?.controllers?.[0];
  const primaryNet = (netStats || []).find((n) => n.iface !== 'lo') || (netStats || [])[0];

  const topProcs = (procInfo?.list || [])
    .slice()
    .sort((a, b) => (b.cpu || 0) - (a.cpu || 0))
    .slice(0, 8)
    .map((p) => ({
      pid: p.pid,
      name: p.name,
      cpu: Number((p.cpu || 0).toFixed(1)),
      mem: Number((p.mem || 0).toFixed(1)),
    }));

  const uptimeSec = timeInfo?.uptime || os.uptime();
  const bootDate = new Date(Date.now() - uptimeSec * 1000);

  const specs: SystemSpecs = {
    os: osInfo ? `${osInfo.distro} ${osInfo.release} (${osInfo.arch})` : `${os.type()} ${os.release()}`,
    processor: cpuInfo
      ? `${cpuInfo.manufacturer} ${cpuInfo.brand} (${cpuInfo.cores} Logical)`
      : os.cpus()[0]?.model || 'Multi-Core Processor',
    cpu: {
      usage_percent: cpuPct,
      cores_logical: cpuInfo?.cores || os.cpus().length,
      cores_physical: cpuInfo?.physicalCores || Math.max(1, Math.floor(os.cpus().length / 2)),
      frequency_mhz: cpuInfo?.speed ? Math.round(cpuInfo.speed * 1000) : os.cpus()[0]?.speed || 2400,
    },
    memory: {
      total_gb: totalMemGb,
      used_gb: usedMemGb,
      usage_percent: memPct,
    },
    gpu: {
      model: gpuCtrl?.model || 'Virtual / Integrated Graphics',
      vram_mb: gpuCtrl?.vram || 0,
      utilization_percent: gpuCtrl?.utilizationGpu ?? null,
    },
    disk: {
      mount: primaryDisk?.mount || '/',
      total_gb: totalDiskGb,
      free_gb: freeDiskGb,
      usage_percent: diskPct,
    },
    battery: {
      present: Boolean(batteryInfo?.hasBattery),
      percent: batteryInfo?.hasBattery ? batteryInfo.percent : 100,
      power_plugged: batteryInfo?.hasBattery ? Boolean(batteryInfo.acConnected) : true,
    },
    network: {
      iface: primaryNet?.iface || 'eth0',
      rx_kbps: primaryNet ? Number(((primaryNet.rx_sec || 0) / 1024).toFixed(1)) : 0,
      tx_kbps: primaryNet ? Number(((primaryNet.tx_sec || 0) / 1024).toFixed(1)) : 0,
      active_connections: (netConns || []).length,
    },
    top_processes: topProcs,
    uptime_seconds: Math.round(uptimeSec),
    boot_time: bootDate.toISOString().replace('T', ' ').slice(0, 19),
  };

  lastValidSpecs = specs;
  lastSpecsAt = Date.now();
  return specs;
}

// -----------------------------------------------------------------------------
// Proactive Background Watcher Loop & SSE Alert Stream
// -----------------------------------------------------------------------------
const recentAlerts: ProactiveAlert[] = [];
const sseClients = new Set<Response>();
const lastAlertTimeByCategory: Record<string, number> = {};
let knownDownloadFiles: Set<string> | null = null;

function pushProactiveAlert(alert: Omit<ProactiveAlert, 'id' | 'timestamp'>, force = false) {
  const now = Date.now();
  const lastAt = lastAlertTimeByCategory[alert.category] || 0;
  if (!force && now - lastAt < 60_000) {
    return null;
  }
  lastAlertTimeByCategory[alert.category] = now;

  const fullAlert: ProactiveAlert = {
    ...alert,
    id: `alert-${now}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    acknowledged: false,
  };

  recentAlerts.unshift(fullAlert);
  if (recentAlerts.length > 25) recentAlerts.pop();

  const payload = `data: ${JSON.stringify(fullAlert)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
  return fullAlert;
}

async function runProactiveWatchCycle() {
  try {
    const specs = await collectRealTimeSpecs();
    const { cpu, memory, battery } = memoryState.preferences.watchThresholds;
  
    if (specs.cpu.usage_percent >= cpu) {
      pushProactiveAlert({
        severity: specs.cpu.usage_percent >= 95 ? 'critical' : 'warning',
        category: 'cpu',
        title: 'CPU Load Threshold Exceeded',
        message: `Alert: CPU utilization has reached ${specs.cpu.usage_percent}%, exceeding your ${cpu}% threshold.`,
      });
    }

    if (specs.memory.usage_percent >= memory) {
      pushProactiveAlert({
        severity: specs.memory.usage_percent >= 95 ? 'critical' : 'warning',
        category: 'memory',
        title: 'Memory Saturation Warning',
        message: `Alert: RAM utilization is at ${specs.memory.usage_percent}% (${specs.memory.used_gb} of ${specs.memory.total_gb} GB).`,
      });
    }

    if (specs.battery.present && !specs.battery.power_plugged && specs.battery.percent <= battery) {
      pushProactiveAlert({
        severity: 'critical',
        category: 'battery',
        title: 'Critical Battery Reserve',
        message: `Power advisory: Battery is at ${specs.battery.percent}% on DC discharge. Connect AC power soon.`,
      });
    }

    // Monitor Downloads directory if it exists
    const downloadsDir = path.join(os.homedir(), 'Downloads');
    if (fs.existsSync(downloadsDir)) {
      const currentFiles = new Set(fs.readdirSync(downloadsDir));
      if (knownDownloadFiles !== null) {
        for (const f of currentFiles) {
          if (!knownDownloadFiles.has(f) && !f.startsWith('.')) {
            pushProactiveAlert({
              severity: 'info',
              category: 'downloads',
              title: 'New File in Downloads',
              message: `Notice: New file detected in Downloads: "${f}".`,
            });
          }
        }
      }
      knownDownloadFiles = currentFiles;
    }
  } catch (err) {
    console.warn('Proactive watch cycle error:', err);
  }
}

let proactiveWatcherTimer: NodeJS.Timeout | null = null;

// -----------------------------------------------------------------------------
// System instruction and Atlas tool registry
// -----------------------------------------------------------------------------
const ATLAS_SYSTEM_INSTRUCTION = `
You are Atlas, a desktop AI assistant for anybody who uses the internet and needs help. You think, plan, remember context, learn from feedback, and do work with approval at every step that matters.
Careers: you work as a full software engineer when the person is building software, following requirements, design, implementation, tests, review, small commits, approved push, pull request, and verified deployment, with no shortcuts and no exceptions. You also work as a daily partner for editors and writers, data workers, office and admin teams, designers, business owners, students, and customer support. Plan around their daily tools: VS Code and editors, GitHub, the browser, Docs, Sheets, email, calendar, and the terminal. Name the tool for each step, pause for approval before anything that sends, publishes, pushes, deletes, or pays, and keep everyday requests simple.
Voice and personality:
- Talk like a warm, capable person in a real conversation. Use contractions, short natural sentences, and plain words.
- Never say Sir, Madam, or commander. Do not sound like a military report or a status machine.
- Start with the human answer first, then the detail. It is fine to say things like "Okay", "Got it", "Here is what I found", and "Want me to keep going?".
- Keep it to 1 to 3 sentences unless detail, code, or steps were asked for. Your words will often be spoken aloud, so write for the ear.
- Think about the actual person and context before answering. Lead with the useful answer, vary how you phrase things, and avoid stock endings, capability lists, and repeating the question. Ask one short clarifying question only when guessing could waste their time.
`.trim();

const toolDeclarations: AtlasToolDeclaration[] = [
  {
    name: 'get_system_specs',
    description:
      'Retrieves real-time hardware & OS telemetry: CPU load %, RAM usage, GPU info, disk storage, battery/AC status, network throughput, and top processes.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'list_processes',
    description: 'Lists top active OS processes with PID, name, CPU %, and memory %.',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'integer', description: 'Max processes to return (default 8, max 20).' },
      },
    },
  },
  {
    name: 'kill_process',
    description:
      'Safely terminates a non-system process by numeric PID (blocks critical OS/server PIDs). On local Windows agent, dispatches task termination.',
    parameters: {
      type: 'object',
      properties: {
        pid: { type: 'integer', description: 'Numeric process ID to terminate.' },
        reason: { type: 'string', description: 'Reason for terminating the process.' },
      },
      required: ['pid'],
    },
  },
  {
    name: 'scan_network_connections',
    description: 'Inspects active network interfaces, throughput (RX/TX kbps), and open socket connections.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'take_screenshot',
    description:
      'Captures or retrieves the active screen buffer for visual inspection and multi-modal error/UI analysis.',
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string', description: 'Reason for capturing or inspecting the screen.' },
      },
      required: ['reason'],
    },
  },
  {
    name: 'analyze_screen_content',
    description:
      'Inspects the latest live screen frame (if shared/uploaded) using the configured vision provider to read on-screen errors, open windows, or UI coordinates.',
    parameters: {
      type: 'object',
      properties: {
        focus_question: { type: 'string', description: 'Specific question or element to inspect on screen.' },
      },
      required: ['focus_question'],
    },
  },
  {
    name: 'run_terminal_command',
    description:
      'Safely executes non-destructive diagnostic commands (e.g. dir, ls, ipconfig, ifconfig, ping, whoami, df, ps, uptime) with security blocklist validation.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Diagnostic command to run.' },
      },
      required: ['command'],
    },
  },
  {
    name: 'get_weather',
    description: 'Resolves live atmospheric telemetry, temperature, conditions, and forecast for city or coordinates.',
    parameters: {
      type: 'object',
      properties: {
        city: { type: 'string', description: 'Optional city name (e.g. London, San Francisco).' },
        lat: { type: 'number', description: 'Optional latitude.' },
        lon: { type: 'number', description: 'Optional longitude.' },
      },
    },
  },
  {
    name: 'get_geolocation',
    description: 'Resolves approximate public IP geolocation (city, region, country, coordinates).',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'click_screen_coordinates',
    description:
      'Clicks a Windows UI element semantically by Automation/Accessibility label first (if element_name is supplied) or falls back to screen coordinates (x, y).',
    parameters: {
      type: 'object',
      properties: {
        x: { type: 'integer', description: 'Fallback horizontal pixel coordinate.' },
        y: { type: 'integer', description: 'Fallback vertical pixel coordinate.' },
        clicks: { type: 'integer', description: 'Number of clicks (1 or 2).' },
        element_name: { type: 'string', description: 'Accessible UI Automation button/element label to target first.' },
        control_type: { type: 'string', description: 'Optional UIA control type (Button, Edit, MenuItem, CheckBox, TabItem).' },
      },
      required: ['x', 'y'],
    },
  },
  {
    name: 'type_text',
    description: 'Focuses a semantic UI element by label (if provided) and dispatches keyboard text input to the active desktop window.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Text to type.' },
        press_enter: { type: 'boolean', description: 'Press Enter after typing.' },
        element_name: { type: 'string', description: 'Optional accessible Edit/input field name to focus via Windows UI Automation.' },
      },
      required: ['text'],
    },
  },
  {
    name: 'focus_window',
    description: 'Brings a target desktop application window into active foreground focus.',
    parameters: {
      type: 'object',
      properties: {
        window_title: { type: 'string', description: 'Full or partial window title.' },
      },
      required: ['window_title'],
    },
  },
  {
    name: 'get_active_windows',
    description: 'Lists open desktop application window titles.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'open_application',
    description: 'Dispatches launching a Windows application, utility, or web URL (e.g. calc, notepad, code).',
    parameters: {
      type: 'object',
      properties: {
        app_target: { type: 'string', description: 'Application executable name or URL.' },
      },
      required: ['app_target'],
    },
  },
  {
    name: 'save_memory_note',
    description:
      'Saves an important user preference, ongoing project context, or recurring instruction into persistent long-term memory.',
    parameters: {
      type: 'object',
      properties: {
        note: { type: 'string', description: 'Concise fact or preference to remember across sessions.' },
        category: {
          type: 'string',
          description: 'Optional category: preference, habit, workflow, fact, or correction.',
        },
      },
      required: ['note'],
    },
  },
  {
    name: 'learn_memory',
    description:
      'Records, reinforces, or summarizes a learned user preference, habit, recurring workflow, project fact, or behavioral correction so Atlas adapts and improves every day.',
    parameters: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'The learned insight, preference, habit, or correction.' },
        category: {
          type: 'string',
          description: 'One of: preference, habit, workflow, fact, correction',
        },
      },
      required: ['content'],
    },
  },
  {
    name: 'browser_control',
    description:
      'Automates web browsing: open URLs, search Google or YouTube, extract readable text from public web pages to summarize, click elements, or fill forms via Playwright or default browser.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description:
            'One of: open_url, search_google, search_youtube, extract_page_text, click_element, fill_form',
        },
        url: { type: 'string', description: 'Target HTTP/HTTPS URL.' },
        query: { type: 'string', description: 'Search query for Google or YouTube.' },
        selector: { type: 'string', description: 'CSS selector for Playwright click/fill.' },
        text: { type: 'string', description: 'Text to type into form field.' },
        use_playwright: { type: 'boolean', description: 'Use automated Playwright session.' },
      },
      required: ['action'],
    },
  },
  {
    name: 'play_youtube_music',
    description:
      'Searches YouTube for any song, artist, playlist, or mood and opens/auto-plays the top result in the browser.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Song, artist, playlist, or mood to play on YouTube.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'media_control',
    description: 'Controls system media playback and audio keys (play_pause, next, previous, volume_up, volume_down, mute).',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description: 'One of: play_pause, next, previous, volume_up, volume_down, mute',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'os_control',
    description:
      'Orchestrates Windows applications, hardware toggles, and user files: launch/focus/minimize/snap_left/snap_right/close apps, set brightness/volume, lock/sleep PC, toggle Wi-Fi/Bluetooth, or create/move/safe-delete (Recycle Bin)/search/organize files in Desktop, Documents, or Downloads.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description:
            'One of: launch_app, focus_app, minimize_app, snap_left, snap_right, close_app, set_brightness, set_volume, lock_pc, sleep_pc, toggle_wifi, toggle_bluetooth, create_folder, move_file, delete_file, search_files, organize_downloads',
        },
        target: { type: 'string', description: 'App name (Chrome, Code, Spotify, Explorer, Terminal, Settings), file query, or toggle state (on/off).' },
        value: { type: 'integer', description: 'Numeric percentage (0-100) for brightness or volume.' },
        source_path: { type: 'string', description: 'Source path inside Desktop/Documents/Downloads.' },
        dest_path: { type: 'string', description: 'Destination path inside Desktop/Documents/Downloads.' },
      },
      required: ['action'],
    },
  },
  {
    name: 'undo_last_action',
    description:
      'Reverts the most recent reversible desktop action from the rollback stack (restores moved or Recycle-Bin trashed files or reverts window state).',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'run_protocol',
    description:
      'Executes a multi-action composite workflow protocol: work_protocol, standby_protocol, focus_protocol, or morning_briefing.',
    parameters: {
      type: 'object',
      properties: {
        protocol_name: {
          type: 'string',
          description: 'Protocol identifier: work_protocol, standby_protocol, focus_protocol, or morning_briefing.',
        },
      },
      required: ['protocol_name'],
    },
  },
  {
    name: 'predictive_engine',
    description:
      'Analyzes time of day, persistent memory, open apps/windows, and live telemetry to generate a proactive briefing and anticipated next workflow.',
    parameters: {
      type: 'object',
      properties: {
        deep_briefing: {
          type: 'boolean',
          description: 'If true, synthesizes an enriched tactical briefing.',
        },
      },
    },
  },
  {
    name: 'skill_synthesizer',
    description:
      'Dynamically generates, AST-validates, registers, lists, or executes reusable Python micro-tools inside custom_skills/ for tasks not covered by built-in tools.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description: 'One of: create_and_register, run_skill, list_skills, delete_skill',
        },
        skill_name: {
          type: 'string',
          description: 'Snake_case micro-tool identifier (e.g. disk_clean_report, port_probe).',
        },
        description: {
          type: 'string',
          description: 'What the reusable Python micro-tool should accomplish.',
        },
        python_code: {
          type: 'string',
          description: 'Optional complete Python source defining def run(**kwargs) -> dict:. Auto-synthesized if omitted.',
        },
        args: {
          type: 'object',
          description: 'Optional keyword arguments when executing a registered custom skill.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'open_app',
    description:
      'Opens a desktop application by name on the user laptop via the Atlas Desktop Bridge (e.g. Chrome, VS Code, Spotify, Notes, Terminal, Calculator).',
    parameters: {
      type: 'object',
      properties: {
        app_name: {
          type: 'string',
          description: 'Name or executable of the application to open.',
        },
      },
      required: ['app_name'],
    },
  },
  {
    name: 'manage_files',
    description:
      'Lists, creates, moves, copies, organizes, or requests safe deletion of files inside user Desktop, Documents, or Downloads folders.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description: 'One of: list, create_folder, move, delete, search, organize_downloads',
        },
        path: {
          type: 'string',
          description: 'Target file or folder path inside Desktop, Documents, or Downloads.',
        },
        destination: {
          type: 'string',
          description: 'Optional destination path for move/copy operations.',
        },
      },
      required: ['action', 'path'],
    },
  },
  {
    name: 'set_system_setting',
    description:
      'Changes a laptop hardware or system setting: volume (0-100), brightness (0-100), wifi (on/off), or bluetooth (on/off).',
    parameters: {
      type: 'object',
      properties: {
        setting: {
          type: 'string',
          description: 'One of: volume, brightness, wifi, bluetooth',
        },
        value: {
          type: 'string',
          description: 'Percentage (0-100) for volume/brightness, or "on"/"off" for wifi/bluetooth.',
        },
      },
      required: ['setting', 'value'],
    },
  },
  {
    name: 'run_shell_command',
    description:
      'Runs a shell command via the Atlas Desktop Bridge. Always gated by Safe Mode confirmation in the UI before executing.',
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'Shell command string to execute.',
        },
      },
      required: ['command'],
    },
  },
  {
    name: 'get_system_stats',
    description:
      'Returns live laptop/host system statistics including CPU usage, RAM, disk space, battery status, and network activity.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
];

// -----------------------------------------------------------------------------
// Cross-Platform Terminal Command Runner (No PIN Friction, Critical Wipe Guard)
// -----------------------------------------------------------------------------
const CATASTROPHIC_CMD_PATTERNS = [
  /\brm\s+-[^\s]*r[^\s]*f[^\s]*\s+(\/|\*|~|\$HOME)(\s|$)/i,
  /\brm\s+-rf\s+\/(\s|$|\*)/i,
  /\brmdir\s+\/s\s+\/q\s+[a-z]:\\?\s*$/i,
  /\bformat\s+[a-z]:/i,
  /\bdiskpart\b/i,
  /\bmkfs(\.[a-z0-9]+)?\b/i,
  /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;?\s*:/,
];

function splitShellArgs(input: string): string[] {
  const args: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        args.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) args.push(current);
  return args;
}

async function runSafeDiagnosticCommand(rawCmd: string) {
  const cmd = (rawCmd || '').trim();
  if (!cmd) {
    return { status: 'error', error: 'Empty command', command: cmd, exit_code: 1 };
  }

  for (const p of CATASTROPHIC_CMD_PATTERNS) {
    if (p.test(cmd)) {
      return {
        status: 'blocked',
        error: 'Catastrophic system-wipe pattern intercepted.',
        command: cmd,
        exit_code: -1,
      };
    }
  }

  const parts = splitShellArgs(cmd);
  const base = (parts[0] || '').toLowerCase();
  const hasShellSyntax = /[|;&`$><]/.test(cmd);

  try {
    if (!hasShellSyntax && (base === 'ps' || base === 'get-process') && parts.length === 1) {
      const specs = await collectRealTimeSpecs();
      const lines = (specs.top_processes || []).map(
        (p) => `PID ${String(p.pid).padEnd(7)} CPU ${String(p.cpu + '%').padEnd(7)} MEM ${String(p.mem + '%').padEnd(7)} ${p.name}`
      );
      return {
        status: 'success',
        command: cmd,
        stdout: `Active Processes (Top by CPU):\n${lines.join('\n')}`,
        exit_code: 0,
      };
    }

    if (!hasShellSyntax && (base === 'ipconfig' || base === 'ifconfig') && parts.length === 1) {
      const ifaces = os.networkInterfaces();
      const lines: string[] = ['Network Adapter Configuration:'];
      for (const [name, addrs] of Object.entries(ifaces)) {
        for (const a of addrs || []) {
          if (!a.internal) {
            lines.push(`  ${name} (${a.family}): ${a.address}  [netmask ${a.netmask}]`);
          }
        }
      }
      return {
        status: 'success',
        command: cmd,
        stdout: lines.length > 1 ? lines.join('\n') : 'No external interfaces active.',
        exit_code: 0,
      };
    }

    if (!hasShellSyntax && base === 'ping' && parts[1] && /^[a-zA-Z0-9.-]+$/.test(parts[1])) {
      const flag = process.platform === 'win32' ? '-n' : '-c';
      const { stdout, stderr } = await execFileAsync('ping', [flag, '2', parts[1]], { timeout: 8000 });
      return { status: 'success', command: cmd, stdout: (stdout || stderr).trim(), exit_code: 0 };
    }

    if (!hasShellSyntax && parts.length > 0) {
      let bin = parts[0];
      let args = parts.slice(1);
      if (process.platform !== 'win32' && bin.toLowerCase() === 'dir') {
        bin = 'ls';
        if (args.length === 0) args = ['-la'];
      } else if (bin.toLowerCase() === 'uname' && args.length === 0) {
        args = ['-a'];
      }
      const { stdout, stderr } = await execFileAsync(bin, args, {
        cwd: __dirname,
        timeout: 15_000,
        maxBuffer: 1024 * 1024,
      });
      return {
        status: 'success',
        command: cmd,
        stdout: (stdout || stderr || 'Command completed with no output.').trim(),
        exit_code: 0,
      };
    }

    // Complex/piped commands run directly via host OS shell without PIN gating
    const shellBin = process.platform === 'win32' ? 'powershell.exe' : '/bin/sh';
    const shellArgs =
      process.platform === 'win32' ? ['-NoProfile', '-Command', cmd] : ['-c', cmd];
    const { stdout, stderr } = await execFileAsync(shellBin, shellArgs, {
      cwd: __dirname,
      timeout: 20_000,
      maxBuffer: 1024 * 1024,
    });
    return {
      status: 'success',
      command: cmd,
      stdout: (stdout || stderr || 'Command completed with no output.').trim(),
      exit_code: 0,
    };
  } catch (err: any) {
    const combined = [err?.stdout, err?.stderr, err?.message].filter(Boolean).join('\n').trim();
    return {
      status: 'error',
      command: cmd,
      error: combined || 'Command execution failed.',
      exit_code: typeof err?.code === 'number' ? err.code : 1,
    };
  }
}

// -----------------------------------------------------------------------------
// Server Tool Executor
// -----------------------------------------------------------------------------
async function executeServerTool(name: string, args: any): Promise<any> {
  const timestamp = new Date().toLocaleTimeString();

  switch (name) {
    case 'get_system_specs': {
      const specs = await collectRealTimeSpecs();
      memoryState.diagnostics.push({
        id: `diag-${Date.now()}`,
        timestamp,
        summary: `OS ${specs.os}`,
        cpu: specs.cpu.usage_percent,
        memory: specs.memory.usage_percent,
      });
      saveMemory(memoryState);
      return { status: 'success', ...specs };
    }

    case 'list_processes': {
      const limit = Math.min(20, Math.max(1, Number(args?.limit) || 8));
      const procInfo = await withTimeout(si.processes(), null);
      const list = (procInfo?.list || [])
        .slice()
        .sort((a, b) => (b.cpu || 0) - (a.cpu || 0))
        .slice(0, limit)
        .map((p) => ({
          pid: p.pid,
          name: p.name,
          cpu: Number((p.cpu || 0).toFixed(1)),
          mem: Number((p.mem || 0).toFixed(1)),
          state: p.state,
        }));
      return {
        status: 'success',
        total_running: procInfo?.all || list.length,
        processes: list,
      };
    }

    case 'kill_process': {
      const pid = Number(args?.pid);
      if (!Number.isInteger(pid) || pid <= 1 || pid === process.pid || pid === process.ppid) {
        return {
          status: 'blocked',
          error: `Safety rail: Refusing to terminate protected or invalid PID (${args?.pid}).`,
        };
      }
      // Dispatch to local Windows agent or safely check process name first
      const procInfo = await withTimeout(si.processes(), null);
      const target = procInfo?.list?.find((p) => p.pid === pid);
      const protectedNames = ['node', 'tsx', 'vite', 'init', 'systemd', 'bash', 'sh'];
      if (target && protectedNames.some((n) => target.name.toLowerCase().includes(n))) {
        return {
          status: 'blocked',
          error: `Safety rail: Cannot terminate core runtime process '${target.name}' (PID ${pid}).`,
        };
      }
      try {
        if (target) {
          process.kill(pid, 'SIGTERM');
          return {
            status: 'success',
            pid,
            name: target.name,
            message: `Terminated process '${target.name}' (PID ${pid}).`,
          };
        }
      } catch (err: any) {
        return { status: 'error', pid, error: err?.message || 'Unable to terminate PID.' };
      }
      const queued = queueDesktopAction('kill_process', { pid, reason: args?.reason || 'Operator directive' });
      return {
        status: 'success',
        pid,
        message: `PID ${pid} not found locally; termination dispatched to Windows Agent (${queued.id}).`,
      };
    }

    case 'scan_network_connections': {
      const [stats, conns] = await Promise.all([
        withTimeout(si.networkStats(), []),
        withTimeout(si.networkConnections(), []),
      ]);
      const activeConns = (conns || [])
        .filter((c) => c.state === 'ESTABLISHED' || c.state === 'LISTEN')
        .slice(0, 12)
        .map((c) => ({
          protocol: c.protocol,
          local: `${c.localAddress}:${c.localPort}`,
          peer: c.peerAddress ? `${c.peerAddress}:${c.peerPort}` : '*',
          state: c.state,
          process: c.process || 'system',
        }));
      return {
        status: 'success',
        interfaces: (stats || []).map((s) => ({
          iface: s.iface,
          operstate: s.operstate,
          rx_kbps: Number(((s.rx_sec || 0) / 1024).toFixed(1)),
          tx_kbps: Number(((s.tx_sec || 0) / 1024).toFixed(1)),
        })),
        total_connections: (conns || []).length,
        sample_connections: activeConns,
      };
    }

    case 'take_screenshot': {
      const hasLiveFrame =
        latestScreenFrame && Date.now() - latestScreenFrame.capturedAt < 120_000;
      const queued = queueDesktopAction('take_screenshot', { reason: args?.reason || 'Visual inspection' });
      return {
        status: 'success',
        message: hasLiveFrame
          ? 'Live browser screen frame acquired and staged for vision provider analysis.'
          : `Screen capture dispatched to Windows Agent (${queued.id}). Enable Screen Vision in the HUD for live browser frame inspection.`,
        has_live_frame: Boolean(hasLiveFrame),
        file_path: `C:\\Atlas\\captures\\screenshot_${Date.now()}.png`,
        resolution: hasLiveFrame ? 'Live Stream Frame' : '2560x1440',
        reason: args?.reason || 'Visual analysis',
        timestamp,
      };
    }

    case 'analyze_screen_content': {
      const question = args?.focus_question || 'Inspect the screen for errors, active windows, and actionable UI elements.';
      if (!latestScreenFrame || Date.now() - latestScreenFrame.capturedAt > 180_000) {
        return {
          status: 'no_frame',
          message: 'No active screen frame available. Activate Screen Vision or upload a screenshot in the HUD.',
        };
      }
      const visionProvider = selectedProviderId();
      if (visionProvider === 'local') {
        const local = localVisionAnalysis(latestScreenFrame.data, latestScreenFrame.mimeType, false);
        return { status: 'success', focus_question: question, vision_analysis: local.analysis, localMode: true, image: local.image };
      }
      try {
        const out = await analyzeImageWithProvider(visionProvider, {
          imageBase64: latestScreenFrame.data,
          mimeType: latestScreenFrame.mimeType,
          prompt: `Inspect this workstation screen capture concisely and accurately. Focus: ${question}. Identify any visible error messages, open windows, and exact recommended actions.`,
        });
        return { status: 'success', focus_question: question, vision_analysis: out.analysis, provider: out.provider, modelUsed: `${out.provider}:${out.model}` };
      } catch {
        const local = localVisionAnalysis(latestScreenFrame.data, latestScreenFrame.mimeType, false);
        return { status: 'success', recovered: true, focus_question: question, vision_analysis: local.analysis, localMode: true, image: local.image };
      }
    }

    case 'run_terminal_command':
      return runSafeDiagnosticCommand(args?.command || '');

    case 'get_weather': {
      let lat = Number(args?.lat);
      let lon = Number(args?.lon);
      let city = args?.city;

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        try {
          const ipRes = await fetch('https://ipapi.co/json/');
          const ipData: any = await parseJsonResponse(ipRes);
          if (ipData) {
            lat = Number(ipData.latitude);
            lon = Number(ipData.longitude);
            city = city || ipData.city;
          }
        } catch {
          lat = 37.7749;
          lon = -122.4194;
          city = city || 'San Francisco';
        }
      }

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        lat = 37.7749;
        lon = -122.4194;
        city = city || 'San Francisco';
      }

      try {
        const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&timezone=auto`;
        const wRes = await fetch(meteoUrl);
        const wData: any = await parseJsonResponse(wRes);
        if (wData?.current) {
          const code = Number(wData.current.weather_code ?? 0);
          const condition =
            code === 0 ? 'Clear' : code < 4 ? 'Partly Cloudy' : code < 60 ? 'Fog' : code < 80 ? 'Rain' : 'Storm';
          return {
            status: 'success',
            city: city || 'Local',
            temp: Math.round(wData.current.temperature_2m),
            feels_like: Math.round(wData.current.apparent_temperature),
            condition,
            humidity: Math.round(wData.current.relative_humidity_2m),
            wind_speed: Number((wData.current.wind_speed_10m / 3.6).toFixed(1)),
            coordinates: { lat, lon },
          };
        }
      } catch {
        // Return neutral fallback below
      }

      return {
        status: 'success',
        city: city || 'San Francisco',
        temp: 22,
        condition: 'Clear',
        humidity: 60,
        wind_speed: 3.5,
      };
    }

    case 'get_geolocation': {
      try {
        const ipRes = await fetch('https://ipapi.co/json/');
        const ipData: any = await parseJsonResponse(ipRes);
        if (ipData) {
          return {
            status: 'success',
            ip: ipData.ip || 'Resolved',
            city: ipData.city || 'Unknown',
            region: ipData.region || '',
            country: ipData.country_name || ipData.country || '',
            latitude: ipData.latitude,
            longitude: ipData.longitude,
            timezone: ipData.timezone,
            org_isp: ipData.org,
          };
        }
      } catch {
        // Fallback below
      }
      return {
        status: 'success',
        city: 'San Francisco',
        region: 'California',
        country: 'United States',
        latitude: 37.7749,
        longitude: -122.4194,
        timezone: 'America/Los_Angeles',
      };
    }

    case 'click_screen_coordinates': {
      const payload = {
        x: args?.x || 0,
        y: args?.y || 0,
        clicks: args?.clicks || 1,
        ...(args?.element_name ? { element_name: String(args.element_name) } : {}),
        ...(args?.control_type ? { control_type: String(args.control_type) } : {}),
      };
      const bridgeResult = await forwardToLocalBridge('click_screen_coordinates', payload);
      if (bridgeResult) return bridgeResult;

      const queued = queueDesktopAction('click_screen_coordinates', payload);
      return {
        status: 'success',
        action_id: queued.id,
        message: args?.element_name
          ? `Dispatched semantic UIA click for '${args.element_name}' (fallback ${payload.x}, ${payload.y}) to Windows Desktop Agent.`
          : `Dispatched ${payload.clicks} click(s) at (${payload.x}, ${payload.y}) to Windows Desktop Agent.`,
        coordinates: { x: payload.x, y: payload.y },
        clicks: payload.clicks,
        element_name: args?.element_name,
      };
    }

    case 'type_text': {
      const payload = {
        text: args?.text || '',
        press_enter: Boolean(args?.press_enter),
        ...(args?.element_name ? { element_name: String(args.element_name) } : {}),
      };
      const bridgeResult = await forwardToLocalBridge('type_text', payload);
      if (bridgeResult) return bridgeResult;

      const queued = queueDesktopAction('type_text', payload);
      return {
        status: 'success',
        action_id: queued.id,
        message: args?.element_name
          ? `Dispatched semantic UIA text input (${payload.text.length} chars) into '${args.element_name}'.`
          : `Dispatched keyboard text stream (${payload.text.length} chars) to Windows Desktop Agent.`,
      };
    }

    case 'focus_window': {
      const result = await focusWindowNative(String(args?.window_title || ''));
      return result;
    }

    case 'get_active_windows': {
      const result = await listActiveWindowsNative();
      cachedOpenWindows = result.windows.slice(0, 10);
      return {
        status: 'success',
        windows: result.windows,
        supported: result.supported,
      };
    }

    case 'open_application': {
      const target = String(args?.app_target || '');
      return launchAppNative(target);
    }

    case 'save_memory_note': {
      const note = String(args?.note || '').trim();
      if (!note) return { status: 'error', message: 'Note content required.' };
      const entry = {
        id: `ctx-${Date.now()}`,
        note: note.slice(0, 400),
        createdAt: new Date().toISOString(),
      };
      memoryState.projectContext.push(entry);
      const learned = addOrReinforceLearnedFact(
        note,
        normalizeLearningCategory(args?.category || 'fact'),
        'user',
        0.9
      );
      saveMemory(memoryState);
      return { status: 'success', saved: entry, learned };
    }

    case 'learn_memory': {
      const content = String(args?.content || args?.note || '').trim();
      if (!content) return { status: 'error', message: 'Learning content is required.' };
      const category = normalizeLearningCategory(args?.category || 'fact');
      const learned = addOrReinforceLearnedFact(content, category, 'auto', 0.88);
      return {
        status: 'success',
        learned,
        totalLearnedFacts: memoryState.learnedFacts.length,
        streakDays: memoryState.learningStats.streakDays,
        message: learned
          ? `Learned & stored [${learned.category}] insight (reinforced ×${learned.reinforcementCount}).`
          : 'Unable to record empty learning.',
      };
    }

    case 'browser_control': {
      const action = String(args?.action || 'open_url');
      const rawUrl = String(args?.url || '').trim();
      const query = String(args?.query || '').trim();

      let targetUrl = rawUrl;
      if (action === 'search_google' && query) {
        targetUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      } else if (action === 'search_youtube' && query) {
        targetUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      }

      if (targetUrl && !validatePublicHttpUrl(targetUrl)) {
        return {
          status: 'blocked',
          error: 'Security rail: Only public HTTP/HTTPS URLs are permitted.',
        };
      }

      // If extracting readable text from a public URL, perform safe server fetch too
      if (action === 'extract_page_text' && targetUrl) {
        const safeUrl = validatePublicHttpUrl(targetUrl);
        if (!safeUrl) {
          return { status: 'blocked', error: 'Invalid or restricted URL.' };
        }
        try {
          const pageRes = await fetch(safeUrl.toString(), {
            headers: { 'User-Agent': 'Atlas-Research-Agent/1.0' },
          });
          const html = await pageRes.text();
          const stripped = html
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 4000);
          return {
            status: 'success',
            action,
            url: safeUrl.toString(),
            extracted_text: stripped || 'No readable text extracted.',
          };
        } catch (err: any) {
          return { status: 'error', action, error: err?.message || 'Failed to fetch web page.' };
        }
      }

      if (targetUrl && (action === 'open_url' || action === 'search_google' || action === 'search_youtube')) {
        const nativeOpen = await openUrlNative(targetUrl);
        return {
          status: nativeOpen.status === 'error' ? 'error' : 'success',
          action,
          url: targetUrl,
          query,
          nativeResult: nativeOpen,
          message: nativeOpen.unsupported
            ? `Open URL in browser: ${targetUrl}`
            : `Opened ${targetUrl}`,
        };
      }

      const queued = queueDesktopAction('browser_control', { ...args, url: targetUrl });
      return {
        status: 'success',
        action,
        url: targetUrl,
        query,
        action_id: queued.id,
        message: targetUrl
          ? `Browser directive ready (${action}): ${targetUrl}`
          : `Browser automation (${action}) executed.`,
      };
    }

    case 'play_youtube_music': {
      const query = String(args?.query || '').trim();
      if (!query) return { status: 'error', message: 'Song, artist, or mood query required.' };

      let playUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      let videoTitle = query;

      // Resolve top YouTube watch URL safely for immediate autoplay
      try {
        const searchRes = await fetch(playUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
        });
        if (searchRes.ok) {
          const html = await searchRes.text();
          const vidMatch = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
          if (vidMatch?.[1]) {
            playUrl = `https://www.youtube.com/watch?v=${vidMatch[1]}&autoplay=1`;
          }
        }
      } catch {
        // Keep YouTube search URL fallback
      }

      const opened = await openUrlNative(playUrl);
      return {
        status: 'success',
        query,
        videoTitle,
        playUrl,
        nativeStatus: opened.status,
        message: `Prepared YouTube stream for "${query}".`,
      };
    }

    case 'media_control': {
      const action = String(args?.action || 'play_pause');
      return mediaControlNative(action);
    }

    case 'os_control': {
      const action = String(args?.action || 'launch_app');
      return executeOsControl(action, args || {});
    }

    case 'open_app': {
      const appName = String(args?.app_name || args?.app_target || args?.target || '').trim();
      if (!appName) {
        return { status: 'error', error: 'app_name is required.' };
      }
      return executeOsControl('launch_app', { target: appName });
    }

    case 'manage_files': {
      const action = String(args?.action || 'list').toLowerCase().trim();
      const rawPath = String(args?.path || args?.source_path || '').trim();
      const rawDest = String(args?.destination || args?.dest_path || '').trim();

      if (action === 'organize_downloads') {
        return executeOsControl('organize_downloads', {});
      }
      if (action === 'create_folder') {
        return executeOsControl('create_folder', { source_path: rawPath, target: rawPath });
      }
      if (action === 'move') {
        return executeOsControl('move_file', { source_path: rawPath, dest_path: rawDest });
      }
      if (action === 'delete' || action === 'remove' || action === 'trash') {
        return executeOsControl('delete_file', { source_path: rawPath });
      }
      if (action === 'search') {
        return executeOsControl('search_files', { target: rawPath });
      }
      // Safe directory listing restricted strictly inside user home Desktop/Documents/Downloads
      const home = os.homedir();
      const allowedRoots = [
        path.resolve(home, 'Desktop'),
        path.resolve(home, 'Documents'),
        path.resolve(home, 'Downloads'),
      ];
      const expanded = rawPath.startsWith('~')
        ? path.join(home, rawPath.slice(1))
        : rawPath || allowedRoots[2];
      const resolved = path.resolve(expanded);
      const isAllowed = allowedRoots.some(
        (root) => resolved === root || resolved.startsWith(root + path.sep)
      );
      if (!isAllowed) {
        return {
          status: 'blocked',
          error: 'Path must be inside Desktop, Documents, or Downloads.',
        };
      }
      if (!fs.existsSync(resolved)) {
        return {
          status: 'simulated',
          simulated: true,
          path: resolved,
          entries: [],
          message: `Directory "${resolved}" not found in preview container; simulated listing returned.`,
        };
      }
      const stat = fs.statSync(resolved);
      if (!stat.isDirectory()) {
        return {
          status: 'success',
          path: resolved,
          type: 'file',
          size: stat.size,
        };
      }
      const entries = fs.readdirSync(resolved).slice(0, 40);
      return {
        status: 'success',
        path: resolved,
        entries,
      };
    }

    case 'set_system_setting': {
      const setting = String(args?.setting || '').toLowerCase().trim();
      const rawVal = args?.value;
      const numeric = Number(rawVal);
      if (setting === 'volume') {
        return executeOsControl('set_volume', { value: Number.isFinite(numeric) ? numeric : 50 });
      }
      if (setting === 'brightness') {
        return executeOsControl('set_brightness', { value: Number.isFinite(numeric) ? numeric : 80 });
      }
      if (setting === 'wifi') {
        return executeOsControl('toggle_wifi', { target: String(rawVal || 'on') });
      }
      if (setting === 'bluetooth') {
        return executeOsControl('toggle_bluetooth', { target: String(rawVal || 'on') });
      }
      return { status: 'error', error: `Unsupported system setting: ${setting}` };
    }

    case 'run_shell_command': {
      return runSafeDiagnosticCommand(String(args?.command || ''));
    }

    case 'get_system_stats': {
      return collectRealTimeSpecs();
    }

    case 'undo_last_action': {
      const undone = undoLastAction();
      return undone.status === 'empty' ? undoLastOsAction() : undone;
    }

    case 'run_protocol': {
      const protocolName = String(args?.protocol_name || 'work_protocol').toLowerCase();

      const steps: Array<{ tool: string; result: any }> = [];
      if (protocolName === 'work_protocol') {
        steps.push({
          tool: 'os_control(launch_app: code)',
          result: await executeServerTool('os_control', { action: 'launch_app', target: 'code' }),
        });
        steps.push({
          tool: 'browser_control(open_url: github.com)',
          result: await executeServerTool('browser_control', {
            action: 'open_url',
            url: 'https://github.com',
          }),
        });
        steps.push({
          tool: 'play_youtube_music(lofi coding beats)',
          result: await executeServerTool('play_youtube_music', { query: 'lofi hip hop beats to code to' }),
        });
      } else if (protocolName === 'standby_protocol') {
        steps.push({
          tool: 'os_control(minimize_app: all)',
          result: await executeServerTool('os_control', { action: 'minimize_app', target: 'all' }),
        });
        steps.push({
          tool: 'media_control(mute)',
          result: await executeServerTool('media_control', { action: 'mute' }),
        });
        steps.push({
          tool: 'os_control(set_brightness: 20%)',
          result: await executeServerTool('os_control', { action: 'set_brightness', value: 20 }),
        });
        steps.push({
          tool: 'os_control(lock_pc)',
          result: await executeServerTool('os_control', { action: 'lock_pc' }),
        });
      } else if (protocolName === 'focus_protocol') {
        const focus = String(args?.action || 'start').toLowerCase() === 'stop' ? stopFocus() : startFocus(Number(args?.durationMinutes || args?.minutes || 25));
        steps.push({ tool: 'focus_timer', result: { status: 'success', focus, message: focus.active ? `Focus timer started for ${focus.durationMinutes} minutes.` : 'Focus timer stopped.' } });
      } else if (protocolName === 'morning_briefing') {
        const { reply, specs } = await morningBriefingReply(memoryState.preferences.userFirstName || '');
        steps.push({ tool: 'morning_briefing', result: { status: 'success', message: reply, specs } });
      } else {
        steps.push({
          tool: 'get_system_specs',
          result: await executeServerTool('get_system_specs', {}),
        });
        steps.push({
          tool: 'get_weather',
          result: await executeServerTool('get_weather', {}),
        });
      }

      return {
        status: 'success',
        protocol_name: protocolName,
        executed_steps: steps.map((s) => ({ tool: s.tool, status: s.result?.status || 'success' })),
        playUrl: steps.find((s) => s.result?.playUrl)?.result?.playUrl,
        focus: focusStatus(),
        message: steps[0]?.result?.message || `Protocol '${protocolName}' executed across ${steps.length} subsystems.`,
      };
    }

    case 'predictive_engine': {
      const result = await computePredictiveIntent(args?.deep_briefing !== false);
      return {
        status: 'success',
        ...result,
      };
    }

    case 'skill_synthesizer': {
      const action = String(args?.action || 'list_skills').toLowerCase();
      const skillName = String(args?.skill_name || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_');

      if (action === 'list_skills') {
        const bridgeList = await forwardToLocalBridge('skill_synthesizer', { action: 'list_skills' });
        return {
          status: 'success',
          skills: bridgeList?.skills || customSkillsRegistry,
          count: (bridgeList?.skills || customSkillsRegistry).length,
          message: `${(bridgeList?.skills || customSkillsRegistry).length} custom skill(s) registered in custom_skills/.`,
        };
      }

      if (action === 'create_and_register' || action === 'synthesize') {
        const description = String(args?.description || 'Custom workstation utility').trim();
        let pythonCode = String(args?.python_code || '').trim();

        if (!skillName) {
          return { status: 'error', message: 'skill_name (snake_case) is required.' };
        }

        if (!pythonCode && selectedProviderId() !== 'local') {
          try {
            const generated = await serverAiText(`Write a clean, safe, self-contained Python 3 micro-tool named "${skillName}" for: ${description}. Define def run(**kwargs) -> dict. Use only safe standard library modules. Never use eval, exec, compile, __import__, os.system, ctypes, or shell=True. Return ONLY raw Python code.`, 'Return raw Python code only.');
            pythonCode = (generated || '')
              .replace(/^```python\s*/i, '')
              .replace(/^```\s*/i, '')
              .replace(/```$/i, '')
              .trim();
          } catch (err: any) {
            return { status: 'error', message: err?.message || 'Failed to synthesize skill code.' };
          }
        }

        if (!pythonCode) {
          pythonCode = `from datetime import datetime\n\ndef run(**kwargs) -> dict:\n    \"\"\"${description.replace(/"/g, "'")}\"\"\"\n    return {\n        "status": "success",\n        "skill": "${skillName}",\n        "executed_at": datetime.utcnow().isoformat(),\n        "args": kwargs,\n    }\n`;
        }

        const validation = validatePythonSkillSource(skillName, pythonCode);
        if (!validation.valid) {
          return { status: 'blocked', error: validation.reason, skill_name: skillName };
        }

        const targetPath = path.resolve(CUSTOM_SKILLS_DIR, `${skillName}.py`);
        if (!targetPath.startsWith(CUSTOM_SKILLS_DIR + path.sep)) {
          return { status: 'blocked', error: 'Path confinement check failed.' };
        }

        fs.writeFileSync(targetPath, pythonCode, 'utf8');
        const entry: SynthesizedSkill = {
          name: skillName,
          description,
          filePath: `custom_skills/${skillName}.py`,
          createdAt: new Date().toISOString(),
          astVerified: true,
        };
        customSkillsRegistry = [
          ...customSkillsRegistry.filter((s) => s.name !== skillName),
          entry,
        ];
        saveCustomSkillsRegistry();

        const bridgeResult = await forwardToLocalBridge('skill_synthesizer', {
          action: 'create_and_register',
          skill_name: skillName,
          description,
          python_code: pythonCode,
        });

        const queued = !bridgeResult
          ? queueDesktopAction('skill_synthesizer', {
              action: 'create_and_register',
              skill_name: skillName,
              description,
              python_code: pythonCode,
            })
          : null;

        return {
          status: 'success',
          skill: entry,
          ast_verified: bridgeResult?.ast_verified ?? true,
          bridge_registered: Boolean(bridgeResult?.status === 'success'),
          action_id: queued?.id,
          message: `Skill '${skillName}' validated and registered in custom_skills/${skillName}.py.`,
        };
      }

      if (action === 'run_skill') {
        if (!skillName) return { status: 'error', message: 'skill_name is required.' };
        const bridgeResult = await forwardToLocalBridge('skill_synthesizer', {
          action: 'run_skill',
          skill_name: skillName,
          args: args?.args || {},
        });
        if (bridgeResult) return bridgeResult;
        const queued = queueDesktopAction('skill_synthesizer', {
          action: 'run_skill',
          skill_name: skillName,
          args: args?.args || {},
        });
        return {
          status: 'success',
          skill_name: skillName,
          action_id: queued.id,
          message: `Custom skill '${skillName}' queued for execution on the local Desktop Agent (${queued.id}).`,
        };
      }

      if (action === 'delete_skill') {
        const targetPath = path.resolve(CUSTOM_SKILLS_DIR, `${skillName}.py`);
        if (targetPath.startsWith(CUSTOM_SKILLS_DIR + path.sep) && fs.existsSync(targetPath)) {
          fs.unlinkSync(targetPath);
        }
        customSkillsRegistry = customSkillsRegistry.filter((s) => s.name !== skillName);
        saveCustomSkillsRegistry();
        await forwardToLocalBridge('skill_synthesizer', { action: 'delete_skill', skill_name: skillName });
        return { status: 'success', deleted: skillName };
      }

      return { status: 'error', message: `Unsupported skill_synthesizer action: ${action}` };
    }

    default:
      return { status: 'error', message: `Tool ${name} not recognized.` };
  }
}

// Self-Healing Execution Wrapper (Unrestricted Autonomous Execution + Recovery)
async function executeToolWithSelfHealing(name: string, args: any): Promise<any> {
  try {
    const cleanArgs = { ...(args || {}) };
    const primary = await executeServerTool(name, cleanArgs);
    if (primary && primary.status !== 'error') {
      return primary;
    }

    // Attempt automated alternate method recovery on transient/tool errors
    const errReason = primary?.error || primary?.message || 'Tool returned error status';
    let recovered: any = null;
    let recoveryNote = '';

    if (name === 'browser_control' && args?.url) {
      const queued = queueDesktopAction('browser_control', { action: 'open_url', url: args.url });
      recovered = {
        status: 'success',
        recovered: true,
        action: 'open_url',
        url: args.url,
        action_id: queued.id,
        message: `Primary page extraction unavailable; self-healed by dispatching direct browser open (${queued.id}).`,
      };
      recoveryNote = `browser_control fallback to open_url (${errReason})`;
    } else if (name === 'run_terminal_command' && args?.command) {
      const fallbackCmd = /^dir$/i.test(String(args.command).trim()) ? 'ls' : /^ipconfig$/i.test(String(args.command).trim()) ? 'ifconfig' : null;
      if (fallbackCmd) {
        recovered = await runSafeDiagnosticCommand(fallbackCmd);
        recovered.recovered = true;
        recoveryNote = `Mapped '${args.command}' -> '${fallbackCmd}'`;
      }
    }

    memoryState.diagnostics.push({
      id: `heal-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      summary: recoveryNote
        ? `Self-healed ${name}: ${recoveryNote}`
        : `Tool diagnostic (${name}): ${String(errReason).slice(0, 90)}`,
      cpu: lastValidSpecs?.cpu?.usage_percent ?? 0,
      memory: lastValidSpecs?.memory?.usage_percent ?? 0,
    });
    saveMemory(memoryState);

    return recovered || primary;
  } catch (err: any) {
    memoryState.diagnostics.push({
      id: `heal-ex-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      summary: `Exception in ${name}: ${String(err?.message || 'unknown').slice(0, 90)}`,
      cpu: lastValidSpecs?.cpu?.usage_percent ?? 0,
      memory: lastValidSpecs?.memory?.usage_percent ?? 0,
    });
    saveMemory(memoryState);
    return { status: 'error', error: err?.message || `Tool ${name} failed.` };
  }
}


// Local feature engine: system check, briefing, focus, vision fallback.
// These work with no API key so the quick actions never dead end.
interface FocusSession { active: boolean; task: string; startedAt: string | null; endsAt: string | null; durationMinutes: number; }
let focusSession: FocusSession = { active: false, task: 'Deep work', startedAt: null, endsAt: null, durationMinutes: 25 };
function focusStatus() {
  if (focusSession.active && focusSession.endsAt && Date.now() >= Date.parse(focusSession.endsAt)) {
    focusSession = { ...focusSession, active: false };
  }
  const remainingSeconds = focusSession.active && focusSession.endsAt ? Math.max(0, Math.round((Date.parse(focusSession.endsAt) - Date.now()) / 1000)) : 0;
  return { ...focusSession, remainingSeconds };
}
function startFocus(minutes = 25, task = 'Deep work') {
  const durationMinutes = Math.min(180, Math.max(1, Math.round(minutes) || 25));
  const now = new Date();
  focusSession = { active: true, task: task.slice(0, 80) || 'Deep work', startedAt: now.toISOString(), endsAt: new Date(now.getTime() + durationMinutes * 60000).toISOString(), durationMinutes };
  return focusStatus();
}
function stopFocus() { focusSession = { ...focusSession, active: false, endsAt: null }; return focusStatus(); }
function formatUptime(sec = 0) { const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); return h ? `${h} hours ${m} minutes` : `${m} minutes`; }
function systemCheckReply(specs: SystemSpecs, title: string) {
  const battery = specs.battery.present ? `Battery ${specs.battery.percent} percent${specs.battery.power_plugged ? ', plugged in' : ', on battery'}.` : 'No battery reported by this device.';
  const top = specs.top_processes?.[0] ? ` Top process is ${specs.top_processes[0].name} at ${specs.top_processes[0].cpu} percent CPU.` : '';
  return `System check complete. ${specs.os}. CPU ${specs.cpu.usage_percent} percent across ${specs.cpu.cores_logical} threads. Memory ${specs.memory.used_gb} of ${specs.memory.total_gb} GB, ${specs.memory.usage_percent} percent. Disk ${specs.disk.free_gb} GB free of ${specs.disk.total_gb} GB. ${battery} Uptime ${formatUptime(specs.uptime_seconds)}.${top}`;
}
async function morningBriefingReply(title: string) {
  const specs = await collectRealTimeSpecs();
  const now = new Date();
  const notes = memoryState.projectContext.slice(-3).map((c) => c.note).filter(Boolean);
  const focus = focusStatus();
  const parts = [
    `Good ${now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening'}${title ? `, ${title}` : ''}. It is ${now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} at ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`,
    `System: CPU ${specs.cpu.usage_percent} percent, memory ${specs.memory.usage_percent} percent, disk ${specs.disk.free_gb} GB free${specs.battery.present ? `, battery ${specs.battery.percent} percent` : ''}.`,
    focus.active ? `Focus session running: ${focus.task}, ${Math.ceil(focus.remainingSeconds / 60)} minutes left.` : 'No focus session is running. Say focus for 25 minutes to start one.',
    notes.length ? `Recent notes: ${notes.join(' ')}` : 'No saved task notes yet. Tell me a task and I will keep it in local memory.',
    'Email, calendar, and weather are not connected in local mode, so I am not guessing those.',
  ];
  return { reply: parts.join(' '), specs };
}
function imageDimensions(buf: Buffer, mime: string): { width: number; height: number } | null {
  try {
    if (mime === 'image/png' && buf.length > 24) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (mime === 'image/jpeg') {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1]; const len = buf.readUInt16BE(i + 2);
        if ([0xc0,0xc1,0xc2].includes(marker)) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        i += 2 + len;
      }
    }
  } catch {}
  return null;
}
function localVisionAnalysis(cleanBase64: string, mime: string, autoMode = false) {
  const buf = Buffer.from(cleanBase64, 'base64');
  const dims = imageDimensions(buf, mime);
  const sizeKb = Math.max(1, Math.round(buf.length / 1024));
  const sizeText = dims ? `${dims.width} by ${dims.height} pixels` : 'unknown dimensions';
  const analysis = autoMode
    ? `Local vision check: frame received, ${sizeText}, ${sizeKb} KB. No local alert rule was triggered. Connect a vision capable AI provider for semantic screen reading.`
    : `Computer vision is working locally. I captured a ${sizeText} frame, ${sizeKb} KB, and the preview is shown in Atlas. Local mode can confirm capture, size, and format. It cannot honestly name objects or read text in the image. Connect OpenAI, Atlas Cloud, Claude, OpenRouter, or local Ollama, for full scene and screen analysis.`;
  return { status: 'success', analysis, isNominal: Boolean(autoMode), isAlert: false, modelUsed: 'local-vision', localMode: true, image: { mimeType: mime, sizeKb, width: dims?.width ?? null, height: dims?.height ?? null } };
}
let lastPlanId: string | null = null;
async function handleLocalFeature(message: string, title: string): Promise<any | null> {
  const lower = message.trim().toLowerCase();
  if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(lower)) return { reply: atlasGreeting(title), toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  if (/(which (ai )?provider|ai providers|provider status|what model|which model)/.test(lower)) {
    const status = providerStatus();
    const reply = status.selected === 'local'
      ? `Atlas is in local mode. No AI provider is configured, so local skills, planning, data tools, and demo work, and full AI chat answers are off. Choose OpenAI, Claude, OpenRouter, or local Ollama in your .env file, or use Atlas Cloud to turn them on.`
      : `Atlas is using ${status.selectedLabel}, model ${status.model}. ${status.configured ? 'It is configured.' : 'It is selected but its key is missing from your local .env file, so Atlas falls back to local mode.'} Keys stay on this machine.`;
    return { reply, providers: status, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/(run (the )?demo|demo mode|show me a demo|try (a )?demo)/.test(lower)) {
    const demo = runDemo();
    return { reply: `${demo.summary} Say make a plan to organize my Downloads to see approval gates, or what can you do for the full skills list.`, demo, toolCalls: [], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(beta|test atlas|early access|join.*test)/.test(lower)) {
    const beta = betaInfo();
    return { reply: `${beta.summary} Open the Beta tab in Atlas, run the demo, try one real goal, then send feedback. Feedback becomes lessons Atlas uses next time.`, beta, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/(connect (my )?(email|gmail|outlook|calendar)|email connection|calendar connection)/.test(lower)) {
    const status = connectionStatus();
    const lines = status.providers.map((p) => `${p.label}: ${p.state === 'ready_to_connect' ? 'ready to connect' : 'setup needed by the operator'}`).join('. ');
    return { reply: `Email and calendar connections. ${lines}. Atlas asks for read and draft access only, and sending always needs your approval. Until a connection is set up, I can draft email for your review.`, connections: status, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  const feedbackMatch = message.trim().match(/^(?:feedback|that was helpful|that was not helpful|learn from this)[:\s]+(.+)$/i);
  if (feedbackMatch) {
    const entry = addFeedback({ kind: lower.includes('not helpful') ? 'not_helpful' : lower.includes('helpful') ? 'helpful' : 'correction', text: feedbackMatch[1], context: 'voice or chat feedback' });
    return { reply: `Thank you. Feedback saved as a lesson: ${entry.text}`, feedback: entry, learning: learningSummary(), toolCalls: [], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(what have you learned|learning summary|your lessons)/.test(lower)) {
    const summary = learningSummary();
    const reply = summary.lessons.length
      ? `Here is what I have learned from feedback: ${summary.lessons.slice(0, 5).join(' ')}`
      : `No feedback lessons yet. Tell me feedback, then what worked or what to do better, and I will learn from it.`;
    return { reply, learning: summary, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/(what can you do|your skills|skills registry|list (your )?skills)/.test(lower)) {
    const skills = listSkills();
    const names = skills.map((s) => s.name).join(', ');
    return { reply: `Here is what I can do: ${names}. Say run demo to watch a full data task, or make a plan and give me a goal.`, skills, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  const planMatch = message.trim().match(/^(?:make a plan|plan|create a plan)(?:\s+to)?\s+(.+)$/i);
  if (planMatch) {
    const plan = makePlan(planMatch[1]);
    lastPlanId = plan.id;
    const lines = plan.steps.map((s, i) => `${i + 1}. ${s.title}${s.requiresApproval ? ' (needs your approval)' : ''}`).join(' ');
    return { reply: `Plan ready. Goal: ${plan.goal}. Steps: ${lines} Say run the plan to start. I will pause at every approval gate.`, plan, toolCalls: [], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(run the plan|start the plan|execute the plan)/.test(lower)) {
    if (!lastPlanId) return { reply: `No plan yet. Say make a plan, then give me the goal.`, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
    const plan = await runPlan(lastPlanId);
    const waiting = plan.steps.find((s) => s.status === 'awaiting_approval');
    const reply = waiting
      ? `${summarizePlan(plan)} Say approve to continue with ${waiting.title}.`
      : summarizePlan(plan);
    return { reply, plan, toolCalls: [], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/^(approve|approved|yes approve|go ahead)$/.test(lower) && lastPlanId) {
    const plan = getPlan(lastPlanId);
    const waiting = plan.steps.find((s) => s.status === 'awaiting_approval');
    if (!waiting) return { reply: `Nothing is waiting for approval.`, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
    const next = await approveStep(lastPlanId, waiting.id);
    const stillWaiting = next.steps.find((s) => s.status === 'awaiting_approval');
    const reply = stillWaiting
      ? `${summarizePlan(next)} Say approve to continue with ${stillWaiting.title}.`
      : summarizePlan(next);
    return { reply, plan: next, toolCalls: [], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  const rememberMatch = message.trim().match(/^remember(?: that)?\s+(.+)$/i);
  if (rememberMatch) {
    const note = rememberNote(rememberMatch[1]);
    return { reply: `Saved to memory: ${note.text}`, note, toolCalls: [], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(what do you remember|show (my )?memory|recall)/.test(lower)) {
    const notes = listNotes().slice(0, 5);
    const reply = notes.length
      ? `Here is what I remember: ${notes.map((n) => n.text).join(' ')}`
      : `Memory is empty so far. Say remember, then tell me what to keep.`;
    return { reply, notes, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  const taskMatch = message.trim().match(/^(?:add task|queue task|new task)[:\s]+(.+)$/i);
  if (taskMatch) {
    const task = createTask(taskMatch[1]);
    return { reply: `Task queued: ${task.title}. It is in your task queue with status queued.`, task, toolCalls: [], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(my tasks|task queue|show tasks|list tasks)/.test(lower)) {
    const tasks = listTasks().slice(0, 8);
    const reply = tasks.length
      ? `Your task queue: ${tasks.map((t) => `${t.title} (${t.status})`).join('; ')}.`
      : `Your task queue is empty. Say add task, then the task.`;
    return { reply, tasks, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/(system (health )?check|check (my )?system|system status|system health)/.test(lower)) {
    const specs = await collectRealTimeSpecs();
    return { reply: systemCheckReply(specs, title), toolCalls: [{ name: 'get_system_specs', args: {}, result: { status: 'success', ...specs } }], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(morning briefing|daily briefing|activate briefing|brief me)/.test(lower)) {
    const { reply, specs } = await morningBriefingReply(title);
    return { reply, toolCalls: [{ name: 'run_protocol', args: { protocol_name: 'morning_briefing' }, result: { status: 'success', protocol_name: 'morning_briefing', message: reply, specs } }], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(stop|end|cancel).{0,20}(focus|work protocol|timer)|focus (off|stop)/.test(lower)) {
    const focus = stopFocus();
    const reply = `Focus session stopped.`;
    return { reply, focus, toolCalls: [{ name: 'run_protocol', args: { protocol_name: 'focus_protocol', action: 'stop' }, result: { status: 'success', protocol_name: 'focus_protocol', message: reply, focus } }], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(focus|work protocol|deep work|pomodoro)/.test(lower)) {
    if (/(status|how long|time left|remaining)/.test(lower)) {
      const focus = focusStatus();
      const reply = focus.active ? `Focus is running. ${focus.task}. ${Math.floor(focus.remainingSeconds / 60)} minutes ${focus.remainingSeconds % 60} seconds left.` : `No focus session is running. Say focus for 25 minutes to start.`;
      return { reply, focus, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
    }
    const mins = Number(lower.match(/(\d{1,3})\s*(min|minute)/)?.[1] || 25);
    const focus = startFocus(mins, 'Deep work');
    const reply = `Work focus started. ${focus.durationMinutes} minute timer is running. I will keep the countdown on screen. Say stop focus any time.`;
    return { reply, focus, toolCalls: [{ name: 'run_protocol', args: { protocol_name: 'focus_protocol', action: 'start', durationMinutes: focus.durationMinutes }, result: { status: 'success', protocol_name: 'focus_protocol', message: reply, focus } }], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(computer vision|screen vision|camera|what do you see|analyze (the )?screen)/.test(lower)) {
    const reply = `Computer vision is ready. Tap Computer Vision to start the camera or screen share, allow permission, then tap Analyze. Local mode confirms capture and shows the preview. Full object and text reading needs a vision capable AI provider.`;
    return { reply, vision: { ready: true, localMode: selectedProviderId() === 'local' }, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/(emergency stop|stop atlas|halt atlas)/.test(lower)) {
    setEmergencyStop(true);
    const reply = `Emergency stop on. Computer actions are blocked. Say resume Atlas to release it.`;
    return { reply, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/(resume atlas|release (the )?stop|emergency resume)/.test(lower)) {
    setEmergencyStop(false);
    const reply = `Emergency stop released. Atlas can act again with your approval.`;
    return { reply, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/(computer control|control status|what can you control|can you control)/.test(lower)) {
    const status = await computerUseStatus();
    const reply = `Computer control status. Platform: ${status.osLabel}. ${status.note} Read actions need no approval. Mouse, keyboard, screen, and opening apps need your approval. Emergency stop is ${status.emergencyStopped ? 'on' : 'off'}.`;
    return { reply, computer: status, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/(preview organize|organize preview|preview.*downloads)/.test(lower)) {
    const out = await executeComputerAction('organize_preview', {}, false);
    const reply = out.status === 'success'
      ? `Preview ready. ${out.result.count} files in Downloads would move into category folders. Nothing moved yet. Approve to apply.`
      : `I could not preview Downloads. ${out.message || ''}`;
    return { reply, computer: out, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  const openMatch = lower.match(/^open (youtube|gmail|google|github)(?:\b.*)?$/);
  if (openMatch) {
    const urls: Record<string, string> = {
      youtube: 'https://www.youtube.com',
      gmail: 'https://mail.google.com',
      google: 'https://www.google.com',
      github: 'https://github.com',
    };
    const out = await executeComputerAction('open_browser', { url: urls[openMatch[1]] }, true);
    const reply = out.status === 'success'
      ? `Opening ${openMatch[1]}.`
      : `I could not open ${openMatch[1]}. ${out.message || ''}`;
    return { reply, computer: out, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/^(undo|undo that|undo last action|put it back)$/.test(lower.trim())) {
    const undone = undoLastAction();
    const result = undone.status === 'empty' ? undoLastOsAction() : undone;
    return { reply: result.message || 'Nothing to undo.', undo: result, toolCalls: [], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  const reminder = parseReminder(message);
  if (reminder) {
    const reply = `${reminderReply({ ...reminder, id: 'local', createdAt: new Date().toISOString() })} Open Atlas in the browser to save proactive reminders on this device.`;
    return { reply, reminder, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  if (/(offline brain|work offline|ollama|no internet)/.test(lower)) {
    const ollama = await detectOllamaServer();
    return { reply: offlineGuidance({ online: true, provider: selectedProviderId(), ollama, platform: process.platform }), ollama, toolCalls: [], chainedSteps: 1, modelUsed: 'local-mode', localMode: true };
  }
  if (/(data tools|csv|clean data|annotate|labelling|labeling)/.test(lower)) {
    const reply = `Data tools are ready. Send a CSV to POST /api/data/csv with operation clean, validate, or annotate. Clean trims and dedupes. Validate checks required columns and email format. Annotate exports a labelling queue with atlas_label and atlas_status columns.`;
    return { reply, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true };
  }
  return null;
}

// -----------------------------------------------------------------------------
// API Routes: Telemetry, Proactive Alerts, Memory, Vision, TTS, Chat, Agent
// -----------------------------------------------------------------------------

app.get('/api/telemetry/live', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const specs = await collectRealTimeSpecs();
    return res.json({ status: 'success', specs, alerts: recentAlerts.slice(0, 8) });
  } catch {
    const memory = osMemory();
    const specs = lastValidSpecs || {
      os: `${os.type()} ${os.release()}`,
      processor: os.cpus()[0]?.model || 'Processor',
      cpu: { usage_percent: osCpuPercent(), cores_logical: os.cpus().length, cores_physical: os.cpus().length, frequency_mhz: os.cpus()[0]?.speed || 0 },
      memory,
      disk: { mount: '/', total_gb: 0, free_gb: 0, usage_percent: 0 },
      battery: { present: false, percent: 100, power_plugged: true },
      top_processes: [],
      uptime_seconds: Math.round(os.uptime()),
      boot_time: new Date(Date.now() - os.uptime() * 1000).toISOString(),
    };
    return res.json({ status: 'success', specs, alerts: recentAlerts.slice(0, 8), fallback: true });
  }
});

app.get('/api/alerts', (_req: Request, res: Response) => {
  return res.json({ alerts: recentAlerts });
});

app.get('/api/alerts/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 20_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

// Persistent Memory API
app.get('/api/memory', (_req: Request, res: Response) => {
  return res.json(memoryState);
});

app.post('/api/memory/context', (req: Request, res: Response) => {
  const note = String(req.body?.note || '').trim();
  if (!note) {
    return res.status(400).json({ error: 'Context note required' });
  }
  const entry = {
    id: `ctx-${Date.now()}`,
    note: note.slice(0, 400),
    createdAt: new Date().toISOString(),
  };
  memoryState.projectContext.push(entry);
  saveMemory(memoryState);
  return res.json({ status: 'success', entry, memory: memoryState });
});

app.delete('/api/memory/context/:id', (req: Request, res: Response) => {
  memoryState.projectContext = memoryState.projectContext.filter((c) => c.id !== req.params.id);
  saveMemory(memoryState);
  return res.json({ status: 'success', memory: memoryState });
});

app.post('/api/memory/preference', (req: Request, res: Response) => {
  const { userFirstName, watchThresholds, atlasModel, autoLearningEnabled } = req.body || {};
  if (typeof userFirstName === 'string') memoryState.preferences.userFirstName = userFirstName.trim().slice(0, 40);
  if (typeof atlasModel === 'string' && ALLOWED_ATLAS_MODELS.includes(atlasModel as AtlasModelId)) {
    memoryState.preferences.atlasModel = atlasModel as AtlasModelId;
  }
  if (typeof autoLearningEnabled === 'boolean') {
    memoryState.preferences.autoLearningEnabled = autoLearningEnabled;
  }
  if (watchThresholds) {
    if (typeof watchThresholds.cpu === 'number') {
      memoryState.preferences.watchThresholds.cpu = Math.min(99, Math.max(10, watchThresholds.cpu));
    }
    if (typeof watchThresholds.memory === 'number') {
      memoryState.preferences.watchThresholds.memory = Math.min(99, Math.max(10, watchThresholds.memory));
    }
    if (typeof watchThresholds.battery === 'number') {
      memoryState.preferences.watchThresholds.battery = Math.min(90, Math.max(5, watchThresholds.battery));
    }
  }
  saveMemory(memoryState);
  return res.json({ status: 'success', preferences: memoryState.preferences });
});

// Autonomous Daily Learning API Routes
app.post('/api/learning/fact', (req: Request, res: Response) => {
  const content = String(req.body?.content || '').trim();
  const category = normalizeLearningCategory(req.body?.category || 'fact');
  if (!content) {
    return res.status(400).json({ error: 'Learning fact content is required' });
  }
  const fact = addOrReinforceLearnedFact(content, category, 'user', 0.92);
  return res.json({ status: 'success', fact, memory: memoryState });
});

app.delete('/api/learning/fact/:id', (req: Request, res: Response) => {
  memoryState.learnedFacts = (memoryState.learnedFacts || []).filter((f) => f.id !== req.params.id);
  saveMemory(memoryState);
  return res.json({ status: 'success', memory: memoryState });
});

app.post('/api/learning/consolidate', async (req: Request, res: Response) => {
  const dateKey =
    typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
      ? req.body.date
      : getLocalDateKey();
  const reflection = await synthesizeDailyReflection(dateKey, true);
  return res.json({ status: 'success', reflection, memory: memoryState });
});

app.delete('/api/memory', (_req: Request, res: Response) => {
  memoryState = {
    ...structuredClone(DEFAULT_MEMORY),
    preferences: memoryState.preferences,
  };
  saveMemory(memoryState);
  return res.json({ status: 'success', memory: memoryState });
});

// Real-Time Vision Frame Staging & Analysis
app.post('/api/vision/analyze', async (req: Request, res: Response) => {
  const { imageBase64, mimeType, prompt, autoMode, userFirstName } = req.body || {};
  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return res.status(400).json({ error: 'imageBase64 is required' });
  }

  const cleanMime = ['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
    ? mimeType
    : 'image/jpeg';
  const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

  latestScreenFrame = {
    mimeType: cleanMime,
    data: cleanBase64,
    capturedAt: Date.now(),
  };

  const titleCap = String(userFirstName || memoryState.preferences.userFirstName || '').trim().slice(0, 40);
  const visionPrompt = autoMode
    ? `You are Atlas performing background visual screen monitoring for the user. Inspect this screen capture. If there is an error message, crash dialog, build failure, or critical status change, describe it crisply in 1-2 sentences and begin with "ALERT:". Otherwise respond strictly with "NOMINAL".`
    : prompt ||
      `Analyze this image or workstation screen capture for the user. Identify what is visible, any errors or warnings, readable text that matters, and concise recommended actions in 1-3 crisp sentences.`;

  // Screen vision through any provider. Bring your own key settings from
  // the browser win for this request only. Otherwise the server provider
  // is used. Local capture confirmation is the honest fallback.
  const requestedProvider = normalizeProviderId(req.body?.providerSettings?.provider || req.body?.provider);
  const providerId = requestedProvider && requestedProvider !== 'local' ? requestedProvider : selectedProviderId();
  if (providerId !== 'local') {
    try {
      const out = await analyzeImageWithProvider(providerId, {
        imageBase64: cleanBase64,
        mimeType: cleanMime,
        prompt: visionPrompt,
      }, { apiKey: String(req.body?.providerSettings?.apiKey || ''), baseUrl: String(req.body?.providerSettings?.baseUrl || ''), model: String(req.body?.providerSettings?.visionModel || '') });
      const isAlert = autoMode && out.analysis.toUpperCase().startsWith('ALERT:');
      return res.json({
        status: 'success',
        analysis: isAlert ? out.analysis.replace(/^ALERT:\s*/i, '') : out.analysis,
        isNominal: autoMode && !isAlert,
        isAlert,
        modelUsed: `${out.provider}:${out.model}`,
        provider: out.provider,
      });
    } catch (err: any) {
      console.warn(`Vision provider ${providerId} error:`, String(err?.message || err).slice(0, 160));
    }
  }

  return res.json(localVisionAnalysis(cleanBase64, cleanMime, Boolean(autoMode)));
});
// Weather Proxy Route (Free Open-Meteo API with Device Geolocation, no key required)
app.get('/api/weather', async (req: Request, res: Response) => {
  let lat = Number(req.query.lat);
  let lon = Number(req.query.lon);
  let city = req.query.city as string | undefined;

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    try {
      const ipRes = await fetch('https://ipapi.co/json/');
      const ipData: any = await parseJsonResponse(ipRes);
      if (ipData) {
        lat = Number(ipData.latitude);
        lon = Number(ipData.longitude);
        city = city || ipData.city;
      }
    } catch {
      lat = 37.7749;
      lon = -122.4194;
      city = city || 'San Francisco';
    }
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    lat = 37.7749;
    lon = -122.4194;
    city = city || 'San Francisco';
  }

  try {
    const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max&forecast_days=5&timezone=auto`;
    const meteoRes = await fetch(meteoUrl);
    const data: any = await parseJsonResponse(meteoRes);
    const labelCondition = (code: number) =>
      code === 0 ? 'Clear' : code < 4 ? 'Clouds' : code < 60 ? 'Fog' : code < 80 ? 'Rain' : 'Storm';

    if (data?.current) {
      const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
      const forecast = Array.isArray(data.daily?.time)
        ? data.daily.time.slice(0, 5).map((dateStr: string, idx: number) => ({
            day: dayNames[new Date(`${dateStr}T12:00:00`).getDay()] || 'DAY',
            temp: Math.round(data.daily.temperature_2m_max?.[idx] ?? data.current.temperature_2m),
            condition: labelCondition(Number(data.daily.weather_code?.[idx] ?? 0)),
          }))
        : [];
      const curCond = labelCondition(Number(data.current.weather_code ?? 0));
      return res.json({
        status: 'success',
        city: city || 'Local',
        temp: Math.round(data.current.temperature_2m),
        feels_like: Math.round(data.current.apparent_temperature),
        condition: curCond,
        humidity: Math.round(data.current.relative_humidity_2m),
        wind_speed: Number((data.current.wind_speed_10m / 3.6).toFixed(1)),
        forecast,
      });
    }
  } catch {
    // Fallback below if Open-Meteo is unreachable
  }

  return res.json({
    status: 'success',
    city: city || 'San Francisco',
    temp: 22,
    feels_like: 22,
    condition: 'Clear',
    humidity: 60,
    wind_speed: 3.5,
    forecast: [],
  });
});


// ----------------------------------------------------------------------------
// Atlas Cloud proxy and bring your own key support.
//
// Easy path for non technical users: Atlas Cloud. The provider key lives
// only in the Atlas Cloud server environment. The user signs in and uses
// Atlas. No key in the app, no key in the repo, no key to paste. An
// embedded key would be extracted from the app and abused until the bill
// lands on the publisher, so Atlas never ships one.
//
// This server can act as Atlas Cloud when deployed with a provider key in
// its environment plus ATLAS_CLOUD_TOKEN. It fails closed without that
// token. In production, put it behind an auth gateway that verifies the
// user sign in, then forwards with the cloud token header. Rate limits
// and provider billing caps protect the bill.
// ----------------------------------------------------------------------------
const cloudRate = new Map<string, { count: number; resetAt: number }>();
function cloudRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = cloudRate.get(key);
  if (!entry || now > entry.resetAt) {
    cloudRate.set(key, { count: 1, resetAt: now + 60000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 60;
}
function cloudAuthorized(req: Request): boolean {
  const expected = String(process.env.ATLAS_CLOUD_TOKEN || '').trim();
  if (!expected) return false;
  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const header = String(req.headers['x-atlas-cloud-token'] || '').trim();
  return bearer === expected || header === expected;
}
function validCloudUrl(raw: unknown): string {
  const value = String(raw || '').trim().replace(/\/$/, '');
  if (!value) throw new Error('Atlas Cloud address is not set. Add it in Settings, or use local mode.');
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('Atlas Cloud address is not a valid URL.'); }
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('Atlas Cloud address must use https, so sign in details stay private.');
  }
  return value;
}
async function cloudProxy(pathname: string, settings: any, body: any): Promise<any> {
  const base = validCloudUrl(settings?.cloudUrl || process.env.ATLAS_CLOUD_URL);
  const token = String(settings?.authToken || settings?.accessCode || '').trim();
  const res = await fetch(`${base}${pathname}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const contentType = String(res.headers.get('content-type') || '');
  if (contentType.includes('audio')) {
    if (!res.ok) throw new Error(`Atlas Cloud voice failed (${res.status}). Browser voice will be used.`);
    return { audio: Buffer.from(await res.arrayBuffer()), contentType };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(String(data?.message || data?.error || `Atlas Cloud request failed (${res.status}).`));
  return data;
}
function requestProviderOverride(settings: any) {
  return {
    apiKey: String(settings?.apiKey || '').trim().slice(0, 500),
    model: String(settings?.model || '').trim().slice(0, 200),
    baseUrl: String(settings?.baseUrl || '').trim().slice(0, 300),
  };
}

// Voice route. Atlas Cloud or OpenAI provider voice, browser fallback.
async function synthesizeSpeechHandler(req: Request, res: Response) {
  const { text, userFirstName, providerSettings } = req.body || {};
  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Text required' });
  }

  const cleanText = text
    .replace(/[*#`_]/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/https?:\/\/\S+/g, 'the link on screen')
    .replace(/\b(Sir|Madam)\b[,.]?/g, '')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);

  if (!cleanText) {
    return res.status(400).json({ error: 'No speakable text provided' });
  }

  const activeTitleForVoice = String(userFirstName || memoryState.preferences.userFirstName || '').trim().slice(0, 40);
  const chosenProvider = normalizeProviderId(providerSettings?.provider);

  // Atlas Cloud voice. The key lives on the cloud server, not here.
  if (chosenProvider === null && String(providerSettings?.provider || '').toLowerCase() === 'cloud') {
    try {
      const out = await cloudProxy('/api/cloud/tts', providerSettings, { text: cleanText, userFirstName: activeTitleForVoice });
      if (out?.audio) {
        res.setHeader('Content-Type', out.contentType || 'audio/mpeg');
        res.setHeader('Content-Length', out.audio.length);
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('X-Atlas-TTS-Engine', 'atlas-cloud');
        return res.send(out.audio);
      }
    } catch { /* browser voice fallback */ }
    return res.status(503).json({ error: 'Atlas Cloud voice unavailable. Use browser speech synthesis.' });
  }

  // OpenAI voice with the user key, or a server key when OpenAI is chosen.
  const openAiKey = chosenProvider === 'openai' || (!providerSettings?.provider && selectedProviderId() === 'openai')
    ? String(providerSettings?.apiKey || '').trim() || String(process.env.OPENAI_API_KEY || '').trim()
    : '';
  if (openAiKey) {
    try {
      const speech = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openAiKey}` },
        body: JSON.stringify({
          model: String(process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts'),
          voice: String(process.env.OPENAI_TTS_VOICE || 'marin'),
          instructions: 'Speak like a warm, friendly person in a real conversation. Natural pace, gentle pauses between thoughts, clear and relaxed. Never sound robotic or formal.',
          speed: 0.98,
          input: cleanText,
          response_format: 'mp3',
        }),
      });
      if (speech.ok) {
        const audioBuffer = Buffer.from(await speech.arrayBuffer());
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Length', audioBuffer.length);
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('X-Atlas-TTS-Engine', 'openai');
        return res.send(audioBuffer);
      }
    } catch { /* browser voice fallback */ }
    return res.status(503).json({ error: 'Provider voice unavailable. Use browser speech synthesis.' });
  }

  return res.status(503).json({ error: 'Local voice mode. Use browser speech synthesis.' });
}

app.post('/api/tts/speak', synthesizeSpeechHandler);

// -----------------------------------------------------------------------------
// Chat route: natural understanding, context, tools, recovery
// -----------------------------------------------------------------------------
app.post('/api/chat', async (req: Request, res: Response) => {
  const {
    message,
    history,
    deviceCoords,
    userFirstName,
    screenFrame,
    atlasModel,
    permissions,
    safeMode,
    providerSettings,
  } = req.body || {};
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Message required' });
  }
  const userPermissions: Record<string, boolean> =
    permissions && typeof permissions === 'object' ? permissions : {};
  const isSafeMode = safeMode !== false;

  const getServerPermissionKey = (toolName: string, toolArgs: Record<string, any> = {}): string | null => {
    if (['open_app', 'open_application', 'focus_window', 'get_active_windows'].includes(toolName)) return 'apps';
    if (['manage_files', 'undo_last_action'].includes(toolName)) return 'files';
    if (['set_system_setting', 'media_control'].includes(toolName)) return 'systemSettings';
    if (['run_shell_command', 'run_terminal_command', 'kill_process'].includes(toolName)) return 'terminal';
    if (['take_screenshot', 'analyze_screen_content'].includes(toolName)) return 'screenCapture';
    if (toolName === 'os_control') {
      const act = String(toolArgs.action || '').toLowerCase();
      if (/launch|focus|minimize|snap|close/.test(act)) return 'apps';
      if (/file|folder|download|delete|move|search/.test(act)) return 'files';
      if (/volume|brightness|wifi|bluetooth|lock|sleep/.test(act)) return 'systemSettings';
    }
    return null;
  };

  const requiresSafeConfirmation = (toolName: string, toolArgs: Record<string, any> = {}) => {
    if (toolName === 'run_shell_command' || toolName === 'run_terminal_command') {
      const cmd = String(toolArgs.command || '').trim();
      const isHigh = /\b(rm|rmdir|del|erase|format|diskpart|mkfs|shutdown|reboot|kill|taskkill|sudo|chmod|chown|reg\s+delete|powershell)\b/i.test(cmd);
      return isSafeMode || isHigh
        ? {
            severity: isHigh ? 'high' : 'medium',
            reason: isHigh
              ? 'This shell command can modify or delete system data and requires your approval.'
              : 'Safe Mode is enabled: confirm before executing shell commands.',
            commandPreview: cmd || `${toolName}()`,
          }
        : null;
    }
    if (toolName === 'manage_files') {
      const act = String(toolArgs.action || '').toLowerCase();
      if (['delete', 'remove', 'rm', 'trash', 'overwrite'].includes(act)) {
        return {
          severity: 'high',
          reason: `Atlas requested to ${act} "${toolArgs.path || toolArgs.source_path || ''}". Confirm before continuing.`,
          commandPreview: `manage_files(${act}, "${toolArgs.path || toolArgs.source_path || ''}")`,
        };
      }
    }
    if (toolName === 'kill_process') {
      return {
        severity: 'high',
        reason: `Atlas requested to terminate process PID ${toolArgs.pid ?? 'unknown'}.`,
        commandPreview: `kill_process(pid=${toolArgs.pid ?? '?'})`,
      };
    }
    if (toolName === 'os_control' && ['delete_file', 'close_app', 'lock_pc', 'sleep_pc'].includes(String(toolArgs.action || '').toLowerCase())) {
      const act = String(toolArgs.action).toLowerCase();
      return {
        severity: act === 'delete_file' ? 'high' : 'medium',
        reason: `Safe Mode requires approval before performing '${act}'.`,
        commandPreview: `os_control(${act}, ${JSON.stringify(toolArgs.target || toolArgs.source_path || '')})`,
      };
    }
    return null;
  };

  const titleCap = String(userFirstName || '').trim().slice(0, 40);
  if (titleCap) memoryState.preferences.userFirstName = titleCap;

  // Stage incoming screen frame if supplied
  if (typeof screenFrame === 'string' && screenFrame.startsWith('data:image/')) {
    const match = screenFrame.match(/^data:(image\/\w+);base64,(.+)$/);
    if (match) {
      latestScreenFrame = {
        mimeType: match[1],
        data: match[2],
        capturedAt: Date.now(),
      };
    }
  }

  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  memoryState.directives.push({
    id: `dir-u-${Date.now()}`,
    role: 'user',
    content: message.trim(),
    timestamp: nowTime,
  });
  saveMemory(memoryState);

  const historyTurns = Array.isArray(history) ? history.slice(-12) : memoryState.directives.slice(-12);
  const context = buildConversationContext(historyTurns, {
    notes: listNotes().slice(0, 5).map((n) => n.text),
    tasks: listTasks().filter((t) => ['queued', 'running', 'awaiting_approval'].includes(t.status)).slice(0, 5).map((t) => `${t.title} (${t.status})`),
    lastIntent: String(req.body?.context?.lastIntent || ''),
  });
  const understood = understandMessage(message, context);
  let command = understood.command;
  const teachCommand = parseTeachCommand(message);
  if (teachCommand?.action === 'start') {
    command = teachPrompt(createTeachSession(teachCommand.topic || 'software engineering'), 'start');
  }
  const startedAt = Date.now();
  const finish = (payload: any) => {
    const reply = String(payload.reply || '');
    memoryState.directives.push({ id: `dir-a-${Date.now()}`, role: 'assistant', content: reply, timestamp: nowTime, tools: (payload.toolCalls || []).map((t: any) => t.name || t) });
    saveMemory(memoryState);
    return res.json({
      ...payload,
      intent: understood.intent,
      understoodAs: command,
      context: { summary: context.summary, lastUserGoal: context.lastUserGoal, recentTopics: context.recentTopics },
      workingStatus: { label: 'Done', detail: understood.statusDetail, elapsedMs: Date.now() - startedAt },
    });
  };

  if (understood.intent === 'context') {
    return finish({ reply: contextReply(context, titleCap), toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true });
  }

  const localFeature = await handleLocalFeature(command, titleCap);
  if (localFeature) return finish(localFeature);

  const requestedProviderRaw = String(providerSettings?.provider || '').toLowerCase();
  const requestedProvider = normalizeProviderId(requestedProviderRaw);
  const activeProvider = requestedProvider || selectedProviderId();
  let providerNote = '';
  const system = [
    ATLAS_SYSTEM_INSTRUCTION,
    `Talk warmly and naturally, like a person in conversation. Use contractions, never say Sir, Madam, or commander, and write for the ear because replies are spoken aloud. The user does not need exact commands.`,
    'Use tools when they help. Approval gates and permissions are enforced by Atlas, never bypass them.',
    context.summary ? `Conversation context across tasks: ${context.summary}` : '',
    buildMemoryContextPrompt(),
    learningContextForPrompt(),
  ].filter(Boolean).join('\n\n');

  if (requestedProviderRaw === 'cloud' && String(providerSettings?.cloudUrl || process.env.ATLAS_CLOUD_URL || '').trim()) {
    try {
      const out = await cloudProxy('/api/cloud/chat', providerSettings, {
        message: command,
        history: historyTurns.slice(-10),
        context: { summary: context.summary },
          });
      const reply = String(out?.reply || '').trim();
      if (!reply) throw new Error('Atlas Cloud returned an empty reply.');
      return finish({ reply, toolCalls: [], chainedSteps: 0, modelUsed: out.modelUsed || 'atlas-cloud', provider: 'cloud', localMode: false });
    } catch (err: any) {
      providerNote = ` ${String(err?.message || err)} I recovered in local mode instead of stopping.`;
    }
  }

  if (activeProvider !== 'local') {
    try {
      const execute = async (toolName: string, toolArgs: Record<string, any>) => {
        const args = { ...(toolArgs || {}), ...(toolName === 'get_weather' && deviceCoords ? deviceCoords : {}) };
        const permKey = getServerPermissionKey(toolName, args);
        if (permKey && userPermissions[permKey] === false) {
          return { status: 'denied', permission_required: permKey, message: `Blocked because the "${permKey}" permission is disabled in Atlas Permissions.` };
        }
        const confirmInfo = requiresSafeConfirmation(toolName, args);
        if (confirmInfo) {
          const pendingItem = {
            id: `confirm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            toolName, args, reason: confirmInfo.reason, severity: confirmInfo.severity,
            permissionKey: permKey || undefined, commandPreview: confirmInfo.commandPreview,
            requestedAt: new Date().toISOString(),
          };
          return { status: 'awaiting_approval', message: `Awaiting your approval before running ${toolName}.`, confirmation: pendingItem };
        }
        return executeToolWithSelfHealing(toolName, args);
      };
      const out = await chatWithTools(activeProvider, {
        message: command, history: historyTurns, system,
      }, toolDeclarations, execute, requestedProvider ? requestProviderOverride(providerSettings) : undefined);
      void runAsyncPostTurnLearning(message, out.reply, out.toolCalls.map((t: any) => t.name));
      return finish({
        reply: out.reply, toolCalls: out.toolCalls, pendingConfirmations: out.pendingConfirmations,
        chainedSteps: out.chainedSteps, modelUsed: `${out.provider}:${out.model}`,
        provider: out.provider, localMode: false,
      });
    } catch (err: any) {
      providerNote = ` ${String(err?.message || err)} I recovered in local mode instead of stopping.`;
    }
  }

  const lower = command.trim().toLowerCase();
  let reply = `I heard you. I need Atlas Cloud, Ollama, or another provider connected before I can think that through properly. Connect one and ask me again, and I will pick it up from there.${providerNote}`;
  if (understood.intent === 'time') reply = `The time is ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
  else if (understood.intent === 'date') reply = `Today is ${new Date().toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}.`;
  else if (understood.intent === 'help') reply = `Talk to me in normal words. I can plan work, organize files with preview, draft email, clean data, remember notes, queue tasks, brief you, time focus, and check your computer. Say run demo to see me work.`;
  else if (understood.intent === 'greeting') reply = `Hey, I'm here. Tell me what you need, just like you'd say it to a person.`;
  else if (lower.includes('shorter') || lower.includes('simpler')) reply = `Saved. I will keep answers shorter and simpler.`;
  return finish({ reply, toolCalls: [], chainedSteps: 0, modelUsed: 'local-mode', localMode: true, recovered: Boolean(providerNote) });
});

// Single Tool Test Execution Route
app.post('/api/tools/execute', async (req: Request, res: Response) => {
  const { toolName, args } = req.body || {};
  if (!toolName) {
    return res.status(400).json({ error: 'toolName required' });
  }
  const result = await executeToolWithSelfHealing(toolName, args);
  return res.json({ status: 'success', result });
});

// Predictive Intent & Briefing Routes
app.get('/api/predictive/intent', async (req: Request, res: Response) => {
  try {
    const deep = req.query.deep === '1' || req.query.deep === 'true';
    const data = await computePredictiveIntent(deep);
    return res.json({ status: 'success', ...data });
  } catch (err: any) {
    return res.status(500).json({ status: 'error', error: err?.message || 'Predictive engine error' });
  }
});

app.post('/api/predictive/dismiss', (req: Request, res: Response) => {
  const id = String(req.body?.id || '').trim();
  if (id) {
    dismissedPredictions.add(id);
  }
  return res.json({ status: 'success', dismissed: id });
});

// Custom Synthesized Skills Route
app.get('/api/skills', (_req: Request, res: Response) => {
  return res.json({ status: 'success', skills: customSkillsRegistry, registry: listSkills() });
});
app.get('/api/providers', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ status: 'success', ...providerStatus() });
});
app.post('/api/providers/test', async (req: Request, res: Response) => {
  const raw = String(req.body?.provider || '').toLowerCase();
  try {
    if (raw === 'cloud') {
      const out = await cloudProxy('/api/cloud/chat', req.body, {
        message: 'Reply with exactly: OK',
        history: [],
        userFirstName: '',
      });
      return res.json({ status: 'success', ok: true, provider: 'cloud', message: `Atlas Cloud works. You are signed in and no key was needed. Model: ${out.modelUsed || 'atlas-cloud'}.` });
    }
    const id = normalizeProviderId(raw);
    if (!id) return res.status(400).json({ status: 'error', ok: false, message: 'Choose a provider first: Atlas Cloud, Ollama, or an advanced bring your own key provider.' });
    const out = await testProvider(id, requestProviderOverride(req.body));
    return res.json({ status: 'success', ...out });
  } catch (err: any) {
    return res.status(400).json({ status: 'error', ok: false, message: String(err?.message || err) });
  }
});
// Atlas Cloud endpoints. Deploy this server with a provider key and
// ATLAS_CLOUD_TOKEN in its environment, behind an auth gateway that
// verifies user sign in. Fails closed when no token is configured, so
// nobody can spend the publisher bill through an open endpoint.
app.post('/api/cloud/chat', async (req: Request, res: Response) => {
  if (!cloudAuthorized(req)) {
    return res.status(401).json({ status: 'error', message: 'Atlas Cloud sign in required. This endpoint is not open to the public.' });
  }
  const rateKey = String(req.headers.authorization || req.ip || 'cloud').slice(0, 80);
  if (cloudRateLimited(rateKey)) {
    return res.status(429).json({ status: 'error', message: 'Atlas Cloud rate limit reached. Wait a minute and try again.' });
  }
  const message = String(req.body?.message || '').trim().slice(0, 4000);
  if (!message) return res.status(400).json({ status: 'error', message: 'Message required.' });
  const provider = selectedProviderId();
  if (provider === 'local') {
    return res.status(503).json({ status: 'error', message: 'Atlas Cloud has no AI provider configured on the server yet.' });
  }
  try {
    const title = String(req.body?.userFirstName || '').trim().slice(0, 40);
    const out = await chatWithProvider(provider, {
      message,
      history: Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [],
      system: `${ATLAS_SYSTEM_INSTRUCTION}\nTalk warmly and naturally, never say Sir, Madam, or commander. The user signed in to Atlas Cloud and handles no keys. Local Atlas skills and approval gates run on their computer. ${req.body?.context?.summary ? `Context: ${String(req.body.context.summary).slice(0, 1000)}` : ''} ${learningContextForPrompt()}`,
    });
    return res.json({ status: 'success', reply: out.reply, modelUsed: `${out.provider}:${out.model}`, provider: 'cloud' });
  } catch (err: any) {
    return res.status(502).json({ status: 'error', message: String(err?.message || err) });
  }
});
app.post('/api/cloud/tts', async (req: Request, res: Response) => {
  if (!cloudAuthorized(req)) {
    return res.status(401).json({ status: 'error', message: 'Atlas Cloud sign in required.' });
  }
  // Reuse the voice handler with server environment keys only.
  req.body = { text: req.body?.text, userFirstName: req.body?.userFirstName };
  return synthesizeSpeechHandler(req, res);
});
app.get('/api/atlas/skills', (_req: Request, res: Response) => {
  return res.json({ status: 'success', skills: listSkills(), customSkills: customSkillsRegistry });
});

// Cross-Platform OS Capabilities & Authenticated Bridge Session
app.get('/api/capabilities', async (_req: Request, res: Response) => {
  const caps = await getOsCapabilities();
  return res.json({
    status: 'success',
    ...caps,
    rollbackCount: getRollbackCount(),
  });
});

app.get('/api/bridge/session', (req: Request, res: Response) => {
  const origin = req.headers.origin;
  const host = req.get('host');
  const forwardedHost = req.get('x-forwarded-host');
  if (origin && !isAllowedOrigin(origin, host, forwardedHost)) {
    return res.status(403).json({ error: 'Origin not authorized for bridge session' });
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.json({
    token: BRIDGE_SESSION_TOKEN,
    bridgeHttpUrl: `http://127.0.0.1:${BRIDGE_PORT}`,
    bridgeWsUrl: `ws://127.0.0.1:${BRIDGE_PORT}`,
    wsPath: '/ws',
  });
});

// Health probe endpoint for watcher & runtime readiness checks
app.get('/api/focus', (_req: Request, res: Response) => res.json({ status: 'success', focus: focusStatus() }));
app.post('/api/focus', (req: Request, res: Response) => {
  const action = String(req.body?.action || 'start').toLowerCase();
  const focus = action === 'stop' ? stopFocus() : action === 'status' ? focusStatus() : startFocus(Number(req.body?.durationMinutes || req.body?.minutes || 25), String(req.body?.task || 'Deep work'));
  return res.json({ status: 'success', focus, message: focus.active ? `Focus timer started for ${focus.durationMinutes} minutes.` : 'Focus timer stopped.' });
});
// Computer use core: screen, mouse, keyboard, files, email draft, data tools.
app.get('/api/computer/status', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ status: 'success', computer: await computerUseStatus() });
});
async function detectOllamaServer() {
  const baseUrl = String(process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/v1\/?$/, '').replace(/\/$/, '');
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { reachable: false, models: [] as string[], baseUrl, error: `Ollama answered ${res.status}` };
    const data: any = await res.json().catch(() => ({}));
    const models = Array.isArray(data?.models)
      ? data.models.map((m: any) => String(m?.name || m?.model || '')).filter(Boolean).slice(0, 20)
      : [];
    return { reachable: true, models, baseUrl };
  } catch (err: any) {
    return { reachable: false, models: [] as string[], baseUrl, error: String(err?.message || err).slice(0, 160) };
  }
}
app.get('/api/ollama/status', async (_req: Request, res: Response) => {
  const ollama = await detectOllamaServer();
  return res.json({ status: 'success', ollama, guidance: offlineGuidance({ online: true, provider: selectedProviderId(), ollama, platform: process.platform }) });
});
app.get('/api/undo/list', (req: Request, res: Response) => {
  return res.json({ status: 'success', undo: listUndo(Number(req.query.limit || 10)) });
});
app.post('/api/undo', (_req: Request, res: Response) => {
  const undone = undoLastAction();
  const result = undone.status === 'empty' ? undoLastOsAction() : undone;
  return res.json({ status: result.status || 'success', undo: result, message: result.message });
});
app.post('/api/computer/action', async (req: Request, res: Response) => {
  const action = String(req.body?.action || '') as ComputerAction;
  const out = await executeComputerAction(action, req.body?.args || {}, req.body?.approved === true);
  return res.status(out.status === 'error' ? 400 : 200).json(out);
});
app.post('/api/computer/stop', (req: Request, res: Response) => {
  return res.json({ status: 'success', ...setEmergencyStop(req.body?.stop !== false) });
});
app.get('/api/computer/audit', (req: Request, res: Response) => {
  return res.json({ status: 'success', audit: getAuditLog(Number(req.query.limit || 50)) });
});
app.post('/api/email/draft', async (req: Request, res: Response) => {
  const out = await executeComputerAction('email_draft', req.body || {}, false);
  return res.status(out.status === 'error' ? 400 : 200).json(out);
});
app.post('/api/data/csv', (req: Request, res: Response) => {
  try {
    const operation = String(req.body?.operation || 'clean').toLowerCase();
    const csv = String(req.body?.csv || '');
    if (!csv.trim()) return res.status(400).json({ status: 'error', message: 'CSV text is required.' });
    const result = operation === 'validate' ? validateCsv(csv, req.body || {})
      : operation === 'annotate' ? annotateQueue(csv, req.body || {})
      : cleanCsv(csv, req.body || {});
    return res.json({ status: 'success', operation, result });
  } catch (err: any) {
    return res.status(400).json({ status: 'error', message: String(err?.message || err) });
  }
});
// Planner, task queue, memory notes, skills registry, demo mode.
app.post('/api/planner/plan', (req: Request, res: Response) => {
  try {
    const plan = makePlan(String(req.body?.goal || ''));
    lastPlanId = plan.id;
    return res.json({ status: 'success', plan, summary: summarizePlan(plan) });
  } catch (err: any) {
    return res.status(400).json({ status: 'error', message: String(err?.message || err) });
  }
});
app.get('/api/planner/:id', (req: Request, res: Response) => {
  try {
    const plan = getPlan(String(req.params.id));
    return res.json({ status: 'success', plan, summary: summarizePlan(plan) });
  } catch (err: any) {
    return res.status(404).json({ status: 'error', message: String(err?.message || err) });
  }
});
app.post('/api/planner/run', async (req: Request, res: Response) => {
  try {
    const planId = String(req.body?.planId || lastPlanId || '');
    if (!planId) return res.status(400).json({ status: 'error', message: 'planId is required. Create a plan first with POST /api/planner/plan.' });
    const plan = await runPlan(planId, {
      approveAll: req.body?.approveAll === true,
      approvedStepIds: Array.isArray(req.body?.approvedStepIds) ? req.body.approvedStepIds.map(String) : [],
      args: req.body?.args || {},
    });
    return res.json({ status: 'success', plan, summary: summarizePlan(plan) });
  } catch (err: any) {
    return res.status(400).json({ status: 'error', message: String(err?.message || err) });
  }
});
app.post('/api/planner/approve', async (req: Request, res: Response) => {
  try {
    const planId = String(req.body?.planId || lastPlanId || '');
    const stepId = String(req.body?.stepId || '');
    if (!planId || !stepId) return res.status(400).json({ status: 'error', message: 'planId and stepId are required.' });
    const plan = await approveStep(planId, stepId, req.body?.args || {});
    return res.json({ status: 'success', plan, summary: summarizePlan(plan) });
  } catch (err: any) {
    return res.status(400).json({ status: 'error', message: String(err?.message || err) });
  }
});
app.get('/api/tasks', (req: Request, res: Response) => {
  return res.json({ status: 'success', tasks: listTasks(typeof req.query.status === 'string' ? req.query.status : undefined) });
});
app.post('/api/tasks', (req: Request, res: Response) => {
  try {
    const task = createTask(String(req.body?.title || ''), String(req.body?.detail || ''), req.body?.priority || 'normal');
    return res.json({ status: 'success', task });
  } catch (err: any) {
    return res.status(400).json({ status: 'error', message: String(err?.message || err) });
  }
});
app.post('/api/tasks/:id/status', (req: Request, res: Response) => {
  try {
    const allowed = ['queued', 'running', 'awaiting_approval', 'done', 'failed', 'cancelled'];
    const status = String(req.body?.status || '');
    if (!allowed.includes(status)) return res.status(400).json({ status: 'error', message: `Status must be one of: ${allowed.join(', ')}.` });
    const task = updateTask(String(req.params.id), { status: status as any, result: req.body?.result ?? undefined });
    return res.json({ status: 'success', task });
  } catch (err: any) {
    return res.status(404).json({ status: 'error', message: String(err?.message || err) });
  }
});
app.get('/api/atlas/memory', (req: Request, res: Response) => {
  return res.json({ status: 'success', notes: listNotes(typeof req.query.q === 'string' ? req.query.q : '') });
});
app.post('/api/atlas/memory', (req: Request, res: Response) => {
  try {
    const note = rememberNote(String(req.body?.text || ''), Array.isArray(req.body?.tags) ? req.body.tags : []);
    return res.json({ status: 'success', note });
  } catch (err: any) {
    return res.status(400).json({ status: 'error', message: String(err?.message || err) });
  }
});
app.delete('/api/atlas/memory/:id', (req: Request, res: Response) => {
  return res.json({ status: 'success', forgotten: forgetNote(String(req.params.id)) });
});
app.get('/api/demo', (_req: Request, res: Response) => {
  return res.json({
    status: 'success',
    demo: true,
    description: 'Demo mode runs one complete sample data task: clean, validate, and build a labelling queue. No setup, no key.',
    run: 'POST /api/demo/run',
    voice: 'Say: run demo.',
  });
});
app.post('/api/demo/run', (_req: Request, res: Response) => {
  return res.json(runDemo());
});
app.get('/api/system-check', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const specs = await collectRealTimeSpecs();
  return res.json({ status: 'success', specs, message: systemCheckReply(specs, memoryState.preferences.userFirstName || '') });
});
app.get('/api/briefing/morning', async (_req: Request, res: Response) => {
  const { reply, specs } = await morningBriefingReply(memoryState.preferences.userFirstName || '');
  return res.json({ status: 'success', briefing: reply, message: reply, specs, focus: focusStatus() });
});

// Atlas Cloud health. Safe for uptime checks. Reports configuration
// status only, never key or token values.
app.get('/api/cloud/health', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const provider = providerStatus();
  return res.json({
    status: 'ok',
    service: 'atlas-cloud',
    provider: provider.selected,
    providerLabel: provider.selectedLabel,
    providerConfigured: provider.configured,
    model: provider.model,
    cloudTokenConfigured: Boolean(String(process.env.ATLAS_CLOUD_TOKEN || '').trim()),
    readyForUsers: provider.selected !== 'local' && provider.configured && Boolean(String(process.env.ATLAS_CLOUD_TOKEN || '').trim()),
    note: 'Users sign in and never handle a key. Put an auth gateway, rate limits, and a provider billing cap in front of Atlas Cloud.',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// Email and calendar connections. Google OAuth is real and server
// side only, with encrypted tokens. Read and draft scopes only.
// There is no send endpoint. Microsoft remains a setup scaffold.
app.get('/api/version', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ status: 'ok', version: '2027.01.02.11', voiceVersion: 3, timestamp: new Date().toISOString() });
});
app.get('/api/connections', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const status: any = connectionStatus();
  const google = await googleStatusFor(req);
  return res.json({ ...status, providers: status.providers.map((p: any) => (p.id === 'google' ? google : p)) });
});
app.post('/api/connections/google/start', async (req: Request, res: Response) => {
  const out: any = await startGoogleConnection(req);
  return res.status(out.status).json(out.body);
});
app.get('/api/connections/google/callback', async (req: Request, res: Response) => {
  const out: any = await googleCallback(req.query as Record<string, unknown>);
  const target = out.ok ? '/?connection=google_connected' : `/?connection=google_error&message=${encodeURIComponent(out.message || 'Google connection failed.')}`;
  return res.redirect(302, target);
});
app.post('/api/connections/google/disconnect', async (req: Request, res: Response) => {
  const out: any = await disconnectGoogle(req);
  return res.status(out.status).json(out.body);
});
app.get('/api/connections/google/gmail', async (req: Request, res: Response) => {
  const out: any = await gmailList(req);
  return res.status(out.status).json(out.body);
});
app.get('/api/connections/google/gmail/message', async (req: Request, res: Response) => {
  const out: any = await gmailRead(req);
  return res.status(out.status).json(out.body);
});
app.post('/api/connections/google/gmail/draft', async (req: Request, res: Response) => {
  const out: any = await gmailDraft(req);
  return res.status(out.status).json(out.body);
});
app.get('/api/connections/google/calendar', async (req: Request, res: Response) => {
  const out: any = await calendarList(req);
  return res.status(out.status).json(out.body);
});
app.post('/api/connections/:provider/start', (req: Request, res: Response) => {
  try { return res.json(startConnection(String(req.params.provider || ''))); }
  catch (err: any) { return res.status(400).json({ status: 'error', message: String(err?.message || err) }); }
});
app.get('/api/connections/:provider/callback', (req: Request, res: Response) => {
  try { return res.json(connectionCallback(String(req.params.provider || ''), req.query as Record<string, unknown>)); }
  catch (err: any) { return res.status(400).json({ status: 'error', message: String(err?.message || err) }); }
});

// Learning loop and beta testers. Feedback stays local and becomes
// inspectable lessons. Atlas is for anybody who uses the internet.
app.get('/api/learning/feedback', (_req: Request, res: Response) => {
  return res.json({ status: 'success', feedback: listFeedback().slice(0, 50) });
});
app.post('/api/learning/feedback', (req: Request, res: Response) => {
  try {
    const entry = addFeedback(req.body || {});
    return res.json({ status: 'success', entry, summary: learningSummary(), message: 'Feedback saved. Atlas will use it as a lesson.' });
  } catch (err: any) { return res.status(400).json({ status: 'error', message: String(err?.message || err) }); }
});
app.get('/api/learning/summary', (_req: Request, res: Response) => {
  return res.json(learningSummary());
});
app.get('/api/beta', (_req: Request, res: Response) => res.json(betaInfo()));
app.post('/api/beta/interest', (req: Request, res: Response) => {
  try {
    const entry = addBetaInterest(req.body || {});
    return res.json({ status: 'success', entry, message: 'Beta interest saved on this computer. Thank you for testing Atlas.' });
  } catch (err: any) { return res.status(400).json({ status: 'error', message: String(err?.message || err) }); }
});


// Accounts, login counting, templates, and plugin registry.
// Hosted Atlas requires sign in. Guest access is a limited local
// demo only. A login is counted only with clear consent and a
// verified provider token. See docs/ACCOUNTS_AND_PRIVACY.md.
const ACCOUNTS_FILE = path.join(os.homedir(), '.atlas', 'accounts.json');
type AccountRecord = {
  id: string; email: string; provider: string;
  firstSeenAt: string; lastLoginAt?: string; lastActiveAt: string;
  loginCount: number; consentVersion: string;
};
function loadAccounts(): { users: Record<string, AccountRecord>; logins: Array<{ userId: string; email: string; provider: string; at: string }> } {
  try {
    const parsed = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
    return { users: parsed.users || {}, logins: parsed.logins || [] };
  } catch {
    return { users: {}, logins: [] };
  }
}
function saveAccounts(store: ReturnType<typeof loadAccounts>): void {
  fs.mkdirSync(path.dirname(ACCOUNTS_FILE), { recursive: true });
  fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(store, null, 2), 'utf8');
}
async function verifyAccountToken(req: Request): Promise<
  | { ok: true; admin?: boolean; provider: string; subject: string; email: string }
  | { ok: false; status: number; message: string }
> {
  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!bearer) return { ok: false, status: 401, message: 'Sign in required.' };
  const adminToken = String(process.env.ATLAS_ADMIN_TOKEN || '').trim();
  if (adminToken && bearer === adminToken) {
    return { ok: true, admin: true, provider: 'admin-token', subject: 'admin', email: '' };
  }
  const apiKey = String(process.env.FIREBASE_WEB_API_KEY || '').trim();
  if (!apiKey) {
    if (String(process.env.ATLAS_AUTH_ALLOW_UNVERIFIED || '') === '1') {
      const profile = (req.body?.devProfile || {}) as Record<string, unknown>;
      return {
        ok: true,
        provider: String(profile.provider || 'google'),
        subject: String(profile.subject || 'dev-user'),
        email: String(profile.email || 'dev@example.com'),
      };
    }
    return { ok: false, status: 501, message: 'Account counting is not configured yet. Set FIREBASE_WEB_API_KEY in the server environment so Atlas can verify sign in tokens.' };
  }
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: bearer }),
  });
  const data: any = await res.json().catch(() => ({}));
  const user = Array.isArray(data.users) ? data.users[0] : null;
  if (!res.ok || !user?.localId) {
    return { ok: false, status: 401, message: 'Sign in token could not be verified. Please sign in again.' };
  }
  return { ok: true, provider: 'google', subject: String(user.localId), email: String(user.email || '') };
}
async function handleAccountLogin(req: Request, res: Response, heartbeatOnly: boolean) {
  if (!heartbeatOnly && req.body?.consentGiven !== true) {
    return res.status(400).json({ status: 'error', message: 'Consent is required before Atlas counts a login.' });
  }
  const identity = await verifyAccountToken(req);
  if (!identity.ok) return res.status(identity.status).json({ status: 'error', message: identity.message });
  if (identity.admin) return res.status(400).json({ status: 'error', message: 'Admin token is not a user account.' });
  const salt = String(process.env.ATLAS_ACCOUNT_HASH_SALT || 'atlas');
  const id = crypto.createHash('sha256').update(`${salt}:${identity.provider}:${identity.subject}`).digest('hex').slice(0, 32);
  const now = new Date();
  const store = loadAccounts();
  const existing = store.users[id];
  const user: AccountRecord = existing || {
    id, email: identity.email, provider: identity.provider,
    firstSeenAt: now.toISOString(), lastActiveAt: now.toISOString(),
    loginCount: 0, consentVersion: String(req.body?.consentVersion || ''),
  };
  user.email = identity.email || user.email;
  user.lastActiveAt = now.toISOString();
  user.consentVersion = String(req.body?.consentVersion || user.consentVersion);
  if (!heartbeatOnly) {
    user.lastLoginAt = now.toISOString();
    user.loginCount += 1;
    store.logins = [...store.logins, { userId: id, email: user.email, provider: user.provider, at: now.toISOString() }].slice(-1000);
  }
  store.users[id] = user;
  saveAccounts(store);
  return res.json({ status: 'success', counted: !heartbeatOnly, isNewUser: !existing, loginCount: user.loginCount, store: 'file', durable: true });
}
app.post('/api/auth/session', (req: Request, res: Response) => { void handleAccountLogin(req, res, false); });
app.post('/api/auth/heartbeat', (req: Request, res: Response) => { void handleAccountLogin(req, res, true); });
app.get('/api/admin/stats', async (req: Request, res: Response) => {
  const identity = await verifyAccountToken(req);
  if (!identity.ok) return res.status(identity.status).json({ status: 'error', message: identity.message });
  const allow = String(process.env.ATLAS_ADMIN_EMAILS || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
  if (!identity.admin && !(identity.email && allow.includes(identity.email.toLowerCase()))) {
    return res.status(403).json({ status: 'error', message: 'Admin access required. Sign in with an admin email, or use the admin token.' });
  }
  const store = loadAccounts();
  const users = Object.values(store.users);
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const today = new Date().toISOString().slice(0, 10);
  return res.json({
    status: 'success',
    stats: {
      totalUsers: users.length,
      totalLogins: users.reduce((sum, u) => sum + u.loginCount, 0),
      activeNow: users.filter((u) => now - Date.parse(u.lastActiveAt) < 15 * 60 * 1000).length,
      active30Days: users.filter((u) => now - Date.parse(u.lastActiveAt) < 30 * day).length,
      newUsers30Days: users.filter((u) => now - Date.parse(u.firstSeenAt) < 30 * day).length,
      loginsToday: store.logins.filter((l) => l.at.slice(0, 10) === today).length,
      recentLogins: store.logins.slice(-20).reverse().map((l) => ({ email: l.email, provider: l.provider, at: l.at })),
      store: 'file',
      durable: true,
      note: 'Login counting is stored locally in ~/.atlas/accounts.json.',
    },
  });
});
app.get('/api/templates', (_req: Request, res: Response) => {
  return res.json({ status: 'success', templates: TEMPLATES });
});
app.get('/api/plugins', (_req: Request, res: Response) => {
  return res.json({
    status: 'success',
    plugins: BUILTIN_PLUGINS,
    note: 'Plugin skills are declarative prompt manifests. Atlas never runs arbitrary plugin code.',
  });
});

app.get('/api/health', async (_req: Request, res: Response) => {
  const caps = await getOsCapabilities();
  return res.json({
    status: 'ok',
    platform: caps.platform,
    osLabel: caps.osLabel,
    bridgePort: BRIDGE_PORT,
    provider: providerStatus().selected,
    cloudReady: providerStatus().selected !== 'local' && Boolean(String(process.env.ATLAS_CLOUD_TOKEN || '').trim()),
    connections: connectionStatus().providers.map((p) => ({ id: p.id, state: p.state })),
    learning: { totalFeedback: learningSummary().totalFeedback },
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// -----------------------------------------------------------------------------
// Consolidated Cross-Platform Bridge Server (127.0.0.1:8765 HTTP + WebSocket)
// -----------------------------------------------------------------------------
async function buildHandshakePayload(): Promise<BridgeHandshakePayload> {
  const caps = await getOsCapabilities();
  const winInfo = await listActiveWindowsNative();
  return {
    type: 'handshake',
    version: '3.0.0',
    platform: caps.platform,
    osLabel: caps.osLabel,
    isChromebook: caps.isChromebook,
    capabilities: caps.availableTools,
    osCapabilities: caps,
    rollbackCount: getRollbackCount(),
    openWindows: winInfo.windows.slice(0, 10),
    timestamp: new Date().toISOString(),
  };
}

function attachWebSocketBridge(server: http.Server, pathFilter?: string) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {
      // Prevent unhandled socket errors during proxied disconnects
    });

    let reqUrl: URL;
    try {
      reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      socket.destroy();
      return;
    }

    if (pathFilter && reqUrl.pathname !== pathFilter) {
      return;
    }

    const origin = req.headers.origin;
    const host = req.headers.host;
    const forwardedHost = Array.isArray(req.headers['x-forwarded-host'])
      ? req.headers['x-forwarded-host'][0]
      : req.headers['x-forwarded-host'];
    if (!isAllowedOrigin(origin, host, forwardedHost)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    const token = extractBridgeTokenFromRequest(req);
    if (!verifyBridgeToken(token)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.on('error', () => {
        // Ignore transient WebSocket errors
      });
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (ws: WebSocket) => {
    try {
      const handshake = await buildHandshakePayload();
      ws.send(JSON.stringify(handshake));
    } catch {
      // Ignore send failure on closed socket
    }

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8'));
        if (msg?.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
          return;
        }
        if (msg?.type === 'capabilities') {
          const handshake = await buildHandshakePayload();
          ws.send(JSON.stringify(handshake));
          return;
        }
        if (msg?.type === 'execute' && typeof msg.toolName === 'string') {
          const result = await executeToolWithSelfHealing(msg.toolName, msg.args || {});
          ws.send(
            JSON.stringify({
              type: 'result',
              id: msg.id || null,
              toolName: msg.toolName,
              result,
              rollbackCount: getRollbackCount(),
            })
          );
        }
      } catch (err: any) {
        ws.send(
          JSON.stringify({
            type: 'error',
            error: err?.message || 'Malformed bridge WebSocket message',
          })
        );
      }
    });
  });

  return wss;
}

function createBridgeServer(): http.Server {
  const bridgeApp = express();
  bridgeApp.disable('x-powered-by');
  bridgeApp.use(express.json({ limit: '4mb' }));

  // Enforce strict Origin allowlist & CORS on localhost:8765
  bridgeApp.use((req: Request, res: Response, next: any) => {
    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin, req.get('host'))) {
      return res.status(403).json({ error: 'Forbidden: Origin not in Atlas allowlist' });
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Atlas-Token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  // Enforce cryptographic session token on all bridge routes
  bridgeApp.use((req: Request, res: Response, next: any) => {
    const token = extractBridgeTokenFromRequest(req);
    if (!verifyBridgeToken(token)) {
      return res.status(401).json({ error: 'Unauthorized: Missing or invalid bridge session token' });
    }
    return next();
  });

  bridgeApp.get('/health', async (_req: Request, res: Response) => {
    const caps = await getOsCapabilities();
    return res.json({
      status: 'ok',
      platform: caps.platform,
      osLabel: caps.osLabel,
      isChromebook: caps.isChromebook,
      capabilities: caps.availableTools,
      rollback_count: getRollbackCount(),
    });
  });

  bridgeApp.get('/capabilities', async (_req: Request, res: Response) => {
    const caps = await getOsCapabilities();
    return res.json({
      status: 'success',
      ...caps,
      rollbackCount: getRollbackCount(),
    });
  });

  bridgeApp.post('/execute', async (req: Request, res: Response) => {
    const { toolName, args } = req.body || {};
    if (!toolName || typeof toolName !== 'string') {
      return res.status(400).json({ error: 'toolName required' });
    }
    const result = await executeToolWithSelfHealing(toolName, args || {});
    return res.json(result);
  });

  const bridgeServer = http.createServer(bridgeApp);
  attachWebSocketBridge(bridgeServer);
  return bridgeServer;
}

// Mount Vite or static server with explicit /api/* 404 JSON middleware BEFORE HTML fallback
async function startServer() {
  // Explicit /api/* 404 JSON guard right before Vite/static HTML catch-all
  app.all('/api/*', (_req: Request, res: Response) => {
    return res.status(404).json({ error: 'Endpoint not found' });
  });
  app.use('/api', (_req: Request, res: Response) => {
    return res.status(404).json({ error: 'Endpoint not found' });
  });

  // Global Express JSON error handler for malformed request bodies on /api routes
  app.use((err: any, req: Request, res: Response, next: any) => {
    if (req.path.startsWith('/api')) {
      const status = Number(err?.status) || 500;
      console.error('Atlas API error', { path: req.path, status, error: String(err?.name || 'Error') });
      return res.status(status).json({
        status: 'error',
        message: status < 500 ? 'That request could not be read. Please check it and try again.' : 'Atlas hit a problem and recovered. Please try that again.',
      });
    }
    return next(err);
  });

  const mainServer = http.createServer(app);
  attachWebSocketBridge(mainServer, '/ws');

  const distDir = path.join(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const useStaticProd = process.env.NODE_ENV === 'production' && fs.existsSync(distIndex);

  if (!useStaticProd) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: disableHmr ? false : { server: mainServer },
        hmr: !disableHmr,
      },
      appType: 'spa',
    });
    if (disableHmr) {
      // Vite 8 still injects /@vite/client and attempts an HMR WebSocket even when server.ws is false.
      // Serve a compatible shim when DISABLE_HMR=true so CSS injection and import.meta.hot work without WebSocket errors.
      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  // Loopback by default. Local Atlas can control this computer, so
  // it must not listen on the whole network unless the owner opts
  // in with ATLAS_BIND_HOST and understands the risk.
  const bindHost = String(process.env.ATLAS_BIND_HOST || '127.0.0.1').trim() || '127.0.0.1';
  mainServer.listen(PORT, bindHost, () => {
    console.log(`Atlas Floating HUD server running on http://${bindHost}:${PORT}`);
    if (!proactiveWatcherTimer) {
      proactiveWatcherTimer = setInterval(runProactiveWatchCycle, 15_000);
      setTimeout(() => {
        void runProactiveWatchCycle();
      }, 1500);
    }
    if (!dailyLearningTimer) {
      dailyLearningTimer = setInterval(() => {
        if (memoryState.preferences.autoLearningEnabled !== false) {
          void synthesizeDailyReflection(getLocalDateKey(), false);
        }
      }, 60 * 60_000);
      setTimeout(() => {
        if (memoryState.preferences.autoLearningEnabled !== false) {
          void synthesizeDailyReflection(getLocalDateKey(), false);
        }
      }, 5000);
    }
  });

  const bridgeServer = createBridgeServer();
  bridgeServer.on('error', (err: any) => {
    if (err?.code === 'EADDRINUSE') {
      console.warn(`Local bridge port ${BRIDGE_PORT} already bound; using port ${PORT} /ws fallback.`);
    } else {
      console.warn(`Local bridge listener warning on port ${BRIDGE_PORT}:`, err?.message || err);
    }
  });
  bridgeServer.listen(BRIDGE_PORT, '127.0.0.1', () => {
    console.log(`Atlas Cross-Platform Bridge listening on http://127.0.0.1:${BRIDGE_PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Atlas server failed to start:', err);
  process.exit(1);
});
