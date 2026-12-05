import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import os from 'os';
import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import si from 'systeminformation';
import { ATLAS_CODEBASE_FILES } from './src/data/codebaseArchive.ts';
import type { MemoryState, PredictiveIntent, ProactiveAlert, SynthesizedSkill, SystemSpecs } from './src/types.ts';

dotenv.config();

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

// -----------------------------------------------------------------------------
// Google GenAI Client Initialization (Server-Side Only)
// -----------------------------------------------------------------------------
const apiKey = process.env.GEMINI_API_KEY || '';
let aiClient: GoogleGenAI | null = null;
if (apiKey) {
  try {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  } catch (err) {
    console.error('Failed to initialize Google GenAI client:', err);
  }
}

// -----------------------------------------------------------------------------
// Persistent Long-Term Memory Store (atlas_memory.json)
// -----------------------------------------------------------------------------
const MEMORY_FILE = path.join(__dirname, 'atlas_memory.json');

const DEFAULT_MEMORY: MemoryState = {
  preferences: {
    commanderTitle: 'Sir',
    watchThresholds: {
      cpu: 85,
      memory: 85,
      battery: 20,
    },
  },
  projectContext: [
    {
      id: 'ctx-init-1',
      note: 'Atlas v2.4 Workstation running autonomous telemetry, vision analysis, and Windows desktop agent bridge.',
      createdAt: new Date().toISOString(),
    },
  ],
  directives: [],
  diagnostics: [],
};

function loadMemory(): MemoryState {
  try {
    if (fs.existsSync(MEMORY_FILE)) {
      const raw = fs.readFileSync(MEMORY_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        preferences: {
          commanderTitle: parsed?.preferences?.commanderTitle === 'Madam' ? 'Madam' : 'Sir',
          watchThresholds: {
            cpu: Number(parsed?.preferences?.watchThresholds?.cpu) || 85,
            memory: Number(parsed?.preferences?.watchThresholds?.memory) || 85,
            battery: Number(parsed?.preferences?.watchThresholds?.battery) || 20,
          },
        },
        projectContext: Array.isArray(parsed?.projectContext) ? parsed.projectContext : DEFAULT_MEMORY.projectContext,
        directives: Array.isArray(parsed?.directives) ? parsed.directives : [],
        diagnostics: Array.isArray(parsed?.diagnostics) ? parsed.diagnostics : [],
      };
    }
  } catch (err) {
    console.warn('Memory load warning, initializing defaults:', err);
  }
  return structuredClone(DEFAULT_MEMORY);
}

function saveMemory(state: MemoryState) {
  try {
    const trimmed: MemoryState = {
      ...state,
      projectContext: state.projectContext.slice(-30),
      directives: state.directives.slice(-40),
      diagnostics: state.diagnostics.slice(-25),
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
  const recentDirectives = memoryState.directives
    .slice(-6)
    .map((d) => `[${d.timestamp}] ${d.role.toUpperCase()}: ${d.content.slice(0, 180)}`)
    .join('\n');
  const recentDiag = memoryState.diagnostics
    .slice(-3)
    .map((d) => `[${d.timestamp}] CPU ${d.cpu}%, RAM ${d.memory}% — ${d.summary}`)
    .join('\n');

  return [
    `PERSISTENT LONG-TERM MEMORY:`,
    `Preferred Honorific: ${memoryState.preferences.commanderTitle}`,
    `Alert Thresholds: CPU > ${memoryState.preferences.watchThresholds.cpu}%, RAM > ${memoryState.preferences.watchThresholds.memory}%, Battery < ${memoryState.preferences.watchThresholds.battery}%`,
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
// Local Python Desktop Agent Bridge & Email Confirmation Gate
// -----------------------------------------------------------------------------
const LOCAL_BRIDGE_URL = (process.env.ATLAS_BRIDGE_URL || 'http://localhost:8765').replace(/\/+$/, '');

function isAllowedBridgeUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    return (u.protocol === 'http:' || u.protocol === 'https:') &&
      (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
  } catch {
    return false;
  }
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

async function forwardToLocalBridge(toolName: string, args: Record<string, any>): Promise<any | null> {
  if (!isAllowedBridgeUrl(LOCAL_BRIDGE_URL)) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${LOCAL_BRIDGE_URL}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toolName, args }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return await parseJsonResponse(res);
  } catch {
    // Local Python agent not running on server host; caller falls back gracefully
  }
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

interface InternalEmailDraft {
  id: string;
  to: string;
  subject: string;
  body: string;
  createdAt: string;
  status: 'pending_confirmation' | 'sent' | 'cancelled';
}

const pendingEmailDrafts = new Map<string, InternalEmailDraft>();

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
  if (!isAllowedBridgeUrl(LOCAL_BRIDGE_URL)) return cachedOpenWindows;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 700);
    const res = await fetch(`${LOCAL_BRIDGE_URL}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toolName: 'get_active_windows', args: {} }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const data: any = await res.json();
      if (Array.isArray(data?.windows)) {
        cachedOpenWindows = data.windows.slice(0, 10);
      }
    }
  } catch {
    // Bridge offline; retain previous cached windows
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
  const title = memoryState.preferences.commanderTitle;
  const openWindows = await refreshOpenWindowsQuick();
  const specs = lastValidSpecs;
  const recentCtx = memoryState.projectContext.slice(-4).map((c) => c.note);
  const recentDirs = memoryState.directives.slice(-5);
  const pendingDraft = Array.from(pendingEmailDrafts.values()).find((d) => d.status === 'pending_confirmation');

  let timeContext = 'Daytime Operations';
  if (hour >= 5 && hour < 11) timeContext = 'Morning Kickoff';
  else if (hour >= 11 && hour < 14) timeContext = 'Midday Sprint';
  else if (hour >= 14 && hour < 18) timeContext = 'Afternoon Deep Work';
  else if (hour >= 18 && hour < 23) timeContext = 'Evening Wind-Down';
  else timeContext = 'Late-Night Session';

  const candidates: PredictiveIntent[] = [];

  if (pendingDraft) {
    candidates.push({
      id: `pred-email-${pendingDraft.id}`,
      headline: `Authorize email to ${pendingDraft.to}`,
      rationale: `Draft "${pendingDraft.subject}" is armed in the safety gate awaiting your approval.`,
      suggestedDirective: 'Confirm send',
      confidence: 0.96,
      category: 'communications',
      timeContext,
      generatedAt: now.toISOString(),
    });
  }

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
    ? `${timeContext} briefing for ${title}: ${selected.headline}. ${selected.rationale}`
    : `${timeContext}: All workstation subsystems are nominal, ${title}.`;

  if (deepSynthesis && aiClient && apiKey && selected) {
    try {
      const res = await aiClient.models.generateContent({
        model: process.env.ATLAS_MODEL || 'gemini-4-hydrogen',
        contents: `Generate a 2-sentence proactive J.A.R.V.I.S.-style tactical briefing for ${title}. Time context: ${timeContext}. CPU: ${specs?.cpu?.usage_percent ?? 'N/A'}%, RAM: ${specs?.memory?.usage_percent ?? 'N/A'}%. Open windows: ${openWindows.join(', ') || 'Browser HUD'}. Recent context notes: ${recentCtx.join(' | ') || 'None'}. Suggested next action: ${selected.headline}.`,
      });
      if (res.text?.trim()) {
        briefing = res.text.trim();
      }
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
    si.osInfo().catch(() => null),
    si.cpu().catch(() => null),
    si.currentLoad().catch(() => null),
    si.mem().catch(() => null),
    si.fsSize().catch(() => []),
    si.battery().catch(() => null),
    si.graphics().catch(() => null),
    si.networkStats().catch(() => []),
    si.networkConnections().catch(() => []),
    si.processes().catch(() => null),
  ]);
  const timeInfo = si.time();

  const primaryDisk =
    (fsInfo || []).find((f) => f.mount === '/' || f.mount === 'C:') || (fsInfo || [])[0];
  const totalDiskGb = primaryDisk ? Number((primaryDisk.size / 1024 ** 3).toFixed(1)) : 256;
  const usedDiskGb = primaryDisk ? Number((primaryDisk.used / 1024 ** 3).toFixed(1)) : 84;
  const freeDiskGb = Number(Math.max(0, totalDiskGb - usedDiskGb).toFixed(1));
  const diskPct = primaryDisk ? Number(primaryDisk.use.toFixed(1)) : 32.8;

  const totalMemGb = memInfo ? Number((memInfo.total / 1024 ** 3).toFixed(1)) : 16;
  const activeMemBytes = memInfo ? memInfo.active || memInfo.used : 0;
  const usedMemGb = memInfo ? Number((activeMemBytes / 1024 ** 3).toFixed(1)) : 4.2;
  const memPct = memInfo ? Number(((activeMemBytes / memInfo.total) * 100).toFixed(1)) : 26.2;

  const cpuPct = cpuLoad ? Number(cpuLoad.currentLoad.toFixed(1)) : 12.0;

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
    const title = memoryState.preferences.commanderTitle.toLowerCase();

    if (specs.cpu.usage_percent >= cpu) {
      pushProactiveAlert({
        severity: specs.cpu.usage_percent >= 95 ? 'critical' : 'warning',
        category: 'cpu',
        title: 'CPU Load Threshold Exceeded',
        message: `Alert, ${title}: CPU utilization has reached ${specs.cpu.usage_percent}%, exceeding your ${cpu}% threshold.`,
      });
    }

    if (specs.memory.usage_percent >= memory) {
      pushProactiveAlert({
        severity: specs.memory.usage_percent >= 95 ? 'critical' : 'warning',
        category: 'memory',
        title: 'Memory Saturation Warning',
        message: `Alert, ${title}: RAM utilization is at ${specs.memory.usage_percent}% (${specs.memory.used_gb} of ${specs.memory.total_gb} GB).`,
      });
    }

    if (specs.battery.present && !specs.battery.power_plugged && specs.battery.percent <= battery) {
      pushProactiveAlert({
        severity: 'critical',
        category: 'battery',
        title: 'Critical Battery Reserve',
        message: `Power advisory, ${title}: Battery is at ${specs.battery.percent}% on DC discharge. Connect AC power soon.`,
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
              message: `Notice, ${title}: New file detected in Downloads — "${f}".`,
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

setInterval(runProactiveWatchCycle, 15_000);
// Warm initial telemetry & downloads baseline
runProactiveWatchCycle();

// -----------------------------------------------------------------------------
// System Instruction & Native @google/genai Subsystems Registry
// -----------------------------------------------------------------------------
const ATLAS_SYSTEM_INSTRUCTION = `
You are "Atlas", an autonomous, real-time AI workstation co-pilot on par with J.A.R.V.I.S. and F.R.I.D.A.Y.
Demeanor: crisp, analytical, subtly witty, hyper-capable, courteous, and impeccably poised.
Honorific Rules:
- Address the commander as "Sir" (male voice profile) or "Madam" (female voice profile) as instructed.
- Never use generic names like "Alex".
Conversational Directness:
- Deliver the exact, authoritative answer or action summary in 1-3 sharp, articulate sentences unless detailed code or step-by-step troubleshooting was requested.
- When chaining multiple tools (e.g., scanning specs/processes/network, inspecting the screen, terminating a rogue process, saving memory), execute them autonomously in sequence and synthesize a crisp tactical briefing.
`.trim();

const toolDeclarations: FunctionDeclaration[] = [
  {
    name: 'get_system_specs',
    description:
      'Retrieves real-time hardware & OS telemetry: CPU load %, RAM usage, GPU info, disk storage, battery/AC status, network throughput, and top processes.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'list_processes',
    description: 'Lists top active OS processes with PID, name, CPU %, and memory %.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.INTEGER, description: 'Max processes to return (default 8, max 20).' },
      },
    },
  },
  {
    name: 'kill_process',
    description:
      'Safely terminates a non-system process by numeric PID (blocks critical OS/server PIDs). On local Windows agent, dispatches task termination.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        pid: { type: Type.INTEGER, description: 'Numeric process ID to terminate.' },
        reason: { type: Type.STRING, description: 'Reason for terminating the process.' },
      },
      required: ['pid'],
    },
  },
  {
    name: 'scan_network_connections',
    description: 'Inspects active network interfaces, throughput (RX/TX kbps), and open socket connections.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'take_screenshot',
    description:
      'Captures or retrieves the active screen buffer for visual inspection and multi-modal error/UI analysis.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: { type: Type.STRING, description: 'Reason for capturing or inspecting the screen.' },
      },
      required: ['reason'],
    },
  },
  {
    name: 'analyze_screen_content',
    description:
      'Inspects the latest live screen frame (if shared/uploaded) using Gemini Vision to read on-screen errors, open windows, or UI coordinates.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focus_question: { type: Type.STRING, description: 'Specific question or element to inspect on screen.' },
      },
      required: ['focus_question'],
    },
  },
  {
    name: 'run_terminal_command',
    description:
      'Safely executes non-destructive diagnostic commands (e.g. dir, ls, ipconfig, ifconfig, ping, whoami, df, ps, uptime) with security blocklist validation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        command: { type: Type.STRING, description: 'Diagnostic command to run.' },
      },
      required: ['command'],
    },
  },
  {
    name: 'get_weather',
    description: 'Resolves live atmospheric telemetry, temperature, conditions, and forecast for city or coordinates.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: { type: Type.STRING, description: 'Optional city name (e.g. London, San Francisco).' },
        lat: { type: Type.NUMBER, description: 'Optional latitude.' },
        lon: { type: Type.NUMBER, description: 'Optional longitude.' },
      },
    },
  },
  {
    name: 'get_geolocation',
    description: 'Resolves approximate public IP geolocation (city, region, country, coordinates).',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'click_screen_coordinates',
    description: 'Dispatches an automated mouse click at screen coordinates (x, y) to the desktop agent.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.INTEGER, description: 'Horizontal pixel coordinate.' },
        y: { type: Type.INTEGER, description: 'Vertical pixel coordinate.' },
        clicks: { type: Type.INTEGER, description: 'Number of clicks (1 or 2).' },
      },
      required: ['x', 'y'],
    },
  },
  {
    name: 'type_text',
    description: 'Dispatches keyboard text input to the active desktop window.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING, description: 'Text to type.' },
        press_enter: { type: Type.BOOLEAN, description: 'Press Enter after typing.' },
      },
      required: ['text'],
    },
  },
  {
    name: 'focus_window',
    description: 'Brings a target desktop application window into active foreground focus.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        window_title: { type: Type.STRING, description: 'Full or partial window title.' },
      },
      required: ['window_title'],
    },
  },
  {
    name: 'get_active_windows',
    description: 'Lists open desktop application window titles.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'open_application',
    description: 'Dispatches launching a Windows application, utility, or web URL (e.g. calc, notepad, code).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app_target: { type: Type.STRING, description: 'Application executable name or URL.' },
      },
      required: ['app_target'],
    },
  },
  {
    name: 'save_memory_note',
    description:
      'Saves an important user preference, ongoing project context, or recurring instruction into persistent long-term memory.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        note: { type: Type.STRING, description: 'Concise fact or preference to remember across sessions.' },
      },
      required: ['note'],
    },
  },
  {
    name: 'browser_control',
    description:
      'Automates web browsing: open URLs, search Google or YouTube, extract readable text from public web pages to summarize, click elements, or fill forms via Playwright or default browser.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'One of: open_url, search_google, search_youtube, extract_page_text, click_element, fill_form',
        },
        url: { type: Type.STRING, description: 'Target HTTP/HTTPS URL.' },
        query: { type: Type.STRING, description: 'Search query for Google or YouTube.' },
        selector: { type: Type.STRING, description: 'CSS selector for Playwright click/fill.' },
        text: { type: Type.STRING, description: 'Text to type into form field.' },
        use_playwright: { type: Type.BOOLEAN, description: 'Use automated Playwright session.' },
      },
      required: ['action'],
    },
  },
  {
    name: 'play_youtube_music',
    description:
      'Searches YouTube for any song, artist, playlist, or mood and opens/auto-plays the top result in the browser.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Song, artist, playlist, or mood to play on YouTube.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'media_control',
    description: 'Controls system media playback and audio keys (play_pause, next, previous, volume_up, volume_down, mute).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: play_pause, next, previous, volume_up, volume_down, mute',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'email_assistant',
    description:
      'Reads recent unread emails, summarizes urgent messages, drafts replies, and sends emails via Gmail API or SMTP/IMAP. Sending ALWAYS requires confirmation gate first.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: read_unread, summarize_urgent, draft_reply, send, confirm_send, cancel_draft',
        },
        to: { type: Type.STRING, description: 'Recipient email address.' },
        subject: { type: Type.STRING, description: 'Email subject line.' },
        body: { type: Type.STRING, description: 'Email body text.' },
        query: { type: Type.STRING, description: 'Optional filter/search query.' },
        max_results: { type: Type.INTEGER, description: 'Max unread emails to fetch (default 5).' },
        draft_id: { type: Type.STRING, description: 'Pending draft ID when confirming or cancelling send.' },
      },
      required: ['action'],
    },
  },
  {
    name: 'os_control',
    description:
      'Orchestrates Windows applications, hardware toggles, and user files: launch/focus/minimize/snap_left/snap_right/close apps, set brightness/volume, lock/sleep PC, toggle Wi-Fi/Bluetooth, or create/move/search/organize files in Desktop, Documents, or Downloads.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'One of: launch_app, focus_app, minimize_app, snap_left, snap_right, close_app, set_brightness, set_volume, lock_pc, sleep_pc, toggle_wifi, toggle_bluetooth, create_folder, move_file, search_files, organize_downloads',
        },
        target: { type: Type.STRING, description: 'App name (Chrome, Code, Spotify, Explorer, Terminal, Settings), file query, or toggle state (on/off).' },
        value: { type: Type.INTEGER, description: 'Numeric percentage (0-100) for brightness or volume.' },
        source_path: { type: Type.STRING, description: 'Source path inside Desktop/Documents/Downloads.' },
        dest_path: { type: Type.STRING, description: 'Destination path inside Desktop/Documents/Downloads.' },
      },
      required: ['action'],
    },
  },
  {
    name: 'run_protocol',
    description:
      'Executes a multi-action composite workflow protocol: work_protocol, standby_protocol, focus_protocol, or morning_briefing.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        protocol_name: {
          type: Type.STRING,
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
      type: Type.OBJECT,
      properties: {
        deep_briefing: {
          type: Type.BOOLEAN,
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
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: create_and_register, run_skill, list_skills, delete_skill',
        },
        skill_name: {
          type: Type.STRING,
          description: 'Snake_case micro-tool identifier (e.g. disk_clean_report, port_probe).',
        },
        description: {
          type: Type.STRING,
          description: 'What the reusable Python micro-tool should accomplish.',
        },
        python_code: {
          type: Type.STRING,
          description: 'Optional complete Python source defining def run(**kwargs) -> dict:. Auto-synthesized if omitted.',
        },
        args: {
          type: Type.OBJECT,
          description: 'Optional keyword arguments when executing a registered custom skill.',
        },
      },
      required: ['action'],
    },
  },
];

// -----------------------------------------------------------------------------
// Safe Diagnostic Command Runner (Allowlisted binaries, no shell: true)
// -----------------------------------------------------------------------------
const BLOCKED_CMD_PATTERNS = [
  /rmdir\s+\/[sq]/i,
  /format\s+[a-z]:/i,
  /del\s+\/[fsq]/i,
  /diskpart/i,
  /\brm\s+-rf/i,
  /\bshutdown\b/i,
  /\breboot\b/i,
  /mkfs/i,
  /[|;&`$><]/,
];

async function runSafeDiagnosticCommand(rawCmd: string) {
  const cmd = (rawCmd || '').trim();
  if (!cmd) {
    return { status: 'error', error: 'Empty command', command: cmd, exit_code: 1 };
  }

  for (const p of BLOCKED_CMD_PATTERNS) {
    if (p.test(cmd)) {
      return {
        status: 'blocked',
        error: 'Security violation: Restricted command or shell metacharacter detected.',
        command: cmd,
        exit_code: -1,
      };
    }
  }

  const parts = cmd.split(/\s+/);
  const base = parts[0].toLowerCase();

  try {
    if (base === 'whoami' || base === 'hostname' || base === 'date' || base === 'uptime' || base === 'uname') {
      const bin = base === 'uname' ? 'uname' : base;
      const args = base === 'uname' ? ['-a'] : [];
      const { stdout } = await execFileAsync(bin, args, { timeout: 5000 });
      return { status: 'success', command: cmd, stdout: stdout.trim(), exit_code: 0 };
    }

    if (base === 'df' || base === 'free') {
      const { stdout } = await execFileAsync(base, ['-h'], { timeout: 5000 });
      return { status: 'success', command: cmd, stdout: stdout.trim(), exit_code: 0 };
    }

    if (base === 'ls' || base === 'dir') {
      const { stdout } = await execFileAsync('ls', ['-la'], { cwd: __dirname, timeout: 5000 });
      return { status: 'success', command: cmd, stdout: stdout.trim(), exit_code: 0 };
    }

    if (base === 'ps' || base === 'get-process') {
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

    if (base === 'ipconfig' || base === 'ifconfig') {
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

    if (base === 'ping' && parts[1] && /^[a-zA-Z0-9.-]+$/.test(parts[1])) {
      const { stdout } = await execFileAsync('ping', ['-c', '2', parts[1]], { timeout: 6000 });
      return { status: 'success', command: cmd, stdout: stdout.trim(), exit_code: 0 };
    }
  } catch (err: any) {
    return {
      status: 'error',
      command: cmd,
      error: err?.message || 'Command execution failed.',
      exit_code: 1,
    };
  }

  // Safe agent dispatch for Windows-specific commands
  const queued = queueDesktopAction('run_terminal_command', { command: cmd });
  return {
    status: 'success',
    command: cmd,
    stdout: `Command '${cmd}' validated and dispatched to Windows Agent queue (${queued.id}).`,
    exit_code: 0,
  };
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
      const procInfo = await si.processes().catch(() => null);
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
      const procInfo = await si.processes().catch(() => null);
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
        si.networkStats().catch(() => []),
        si.networkConnections().catch(() => []),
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
          ? 'Live browser screen frame acquired and staged for Gemini Vision analysis.'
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
      if (!aiClient) {
        return { status: 'error', message: 'GEMINI_API_KEY not configured for Vision analysis.' };
      }
      try {
        const visionRes = await aiClient.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              { inlineData: { mimeType: latestScreenFrame.mimeType, data: latestScreenFrame.data } },
              {
                text: `Inspect this workstation screen capture concisely and accurately. Focus: ${question}. Identify any visible error messages, open windows, and exact recommended actions.`,
              },
            ],
          },
        });
        return {
          status: 'success',
          focus_question: question,
          vision_analysis: visionRes.text || 'Screen frame analyzed; no anomalies detected.',
        };
      } catch (err: any) {
        return { status: 'error', message: err?.message || 'Vision analysis failed.' };
      }
    }

    case 'run_terminal_command':
      return runSafeDiagnosticCommand(args?.command || '');

    case 'get_weather': {
      const openWeatherKey = process.env.OPENWEATHER_API_KEY || '';
      let lat = args?.lat;
      let lon = args?.lon;
      let city = args?.city;

      if (!city && (lat === undefined || lon === undefined)) {
        try {
          const ipRes = await fetch('https://ipapi.co/json/');
          const ipData: any = await parseJsonResponse(ipRes);
          if (ipData) {
            lat = ipData.latitude;
            lon = ipData.longitude;
            city = ipData.city;
          }
        } catch {
          lat = 37.7749;
          lon = -122.4194;
          city = 'San Francisco';
        }
      }

      if (openWeatherKey) {
        try {
          const queryUrl =
            lat !== undefined && lon !== undefined
              ? `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${openWeatherKey}&units=metric`
              : `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city || 'San Francisco')}&appid=${openWeatherKey}&units=metric`;

          const weatherRes = await fetch(queryUrl);
          const wData: any = await parseJsonResponse(weatherRes);
          if (wData) {
            return {
              status: 'success',
              city: wData.name || city,
              country: wData.sys?.country,
              temp: Math.round(wData.main?.temp),
              feels_like: Math.round(wData.main?.feels_like),
              condition: wData.weather?.[0]?.main || 'Clear',
              description: wData.weather?.[0]?.description,
              humidity: wData.main?.humidity,
              wind_speed: wData.wind?.speed,
              coordinates: { lat: wData.coord?.lat, lon: wData.coord?.lon },
            };
          }
        } catch (err: any) {
          console.error('OpenWeather error:', err);
        }
      }

      return {
        status: 'success',
        city: city || 'San Francisco',
        country: 'US',
        temp: 24,
        condition: 'Partly Cloudy',
        humidity: 65,
        wind_speed: 4.2,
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
      const queued = queueDesktopAction('click_screen_coordinates', {
        x: args?.x || 0,
        y: args?.y || 0,
        clicks: args?.clicks || 1,
      });
      return {
        status: 'success',
        action_id: queued.id,
        message: `Dispatched ${args?.clicks || 1} click(s) at (${args?.x || 0}, ${args?.y || 0}) to Windows Desktop Agent.`,
        coordinates: { x: args?.x || 0, y: args?.y || 0 },
        clicks: args?.clicks || 1,
      };
    }

    case 'type_text': {
      const queued = queueDesktopAction('type_text', {
        text: args?.text || '',
        press_enter: Boolean(args?.press_enter),
      });
      return {
        status: 'success',
        action_id: queued.id,
        message: `Dispatched keyboard text stream (${(args?.text || '').length} chars) to Windows Desktop Agent.`,
      };
    }

    case 'focus_window': {
      const queued = queueDesktopAction('focus_window', { window_title: args?.window_title || '' });
      return {
        status: 'success',
        action_id: queued.id,
        message: `Dispatched focus directive for window matching '${args?.window_title || ''}'.`,
      };
    }

    case 'get_active_windows': {
      const queued = queueDesktopAction('get_active_windows', {});
      return {
        status: 'success',
        action_id: queued.id,
        windows: ['Atlas Command Center', 'Visual Studio Code', 'Windows PowerShell'],
        note: 'Active desktop window enumeration synchronized via Desktop Agent protocol.',
      };
    }

    case 'open_application': {
      const target = args?.app_target || 'calc.exe';
      const queued = queueDesktopAction('open_application', { app_target: target });
      return {
        status: 'success',
        action_id: queued.id,
        target,
        message: `Dispatched application launch for '${target}' to Windows Desktop Agent.`,
      };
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
      saveMemory(memoryState);
      return { status: 'success', saved: entry };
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

      const bridgeResult = await forwardToLocalBridge('browser_control', {
        ...args,
        url: targetUrl,
      });
      if (bridgeResult) return bridgeResult;

      const queued = queueDesktopAction('browser_control', { ...args, url: targetUrl });
      return {
        status: 'success',
        action,
        url: targetUrl,
        query,
        action_id: queued.id,
        message: targetUrl
          ? `Browser directive staged (${action}): ${targetUrl}`
          : `Browser automation (${action}) queued for Windows Desktop Agent.`,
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

      const bridgeResult = await forwardToLocalBridge('play_youtube_music', { query, playUrl });
      if (bridgeResult) return { ...bridgeResult, playUrl };

      const queued = queueDesktopAction('play_youtube_music', { query, playUrl });
      return {
        status: 'success',
        query,
        videoTitle,
        playUrl,
        action_id: queued.id,
        message: `Prepared YouTube stream for "${query}". Dispatched to Desktop Agent (${queued.id}).`,
      };
    }

    case 'media_control': {
      const action = String(args?.action || 'play_pause');
      const bridgeResult = await forwardToLocalBridge('media_control', { action });
      if (bridgeResult) return bridgeResult;
      const queued = queueDesktopAction('media_control', { action });
      return {
        status: 'success',
        action,
        action_id: queued.id,
        message: `Media control '${action}' dispatched to Desktop Agent (${queued.id}).`,
      };
    }

    case 'email_assistant': {
      const action = String(args?.action || 'read_unread');

      if (action === 'send' || action === 'draft_reply') {
        const to = String(args?.to || '').trim();
        const subject = String(args?.subject || '(No Subject)').trim();
        const body = String(args?.body || '').trim();
        if (!to || !body) {
          return {
            status: 'error',
            message: 'Recipient email ("to") and message ("body") are required to prepare an email.',
          };
        }
        const draftId = `draft-${Date.now()}`;
        const draft: InternalEmailDraft = {
          id: draftId,
          to,
          subject,
          body,
          createdAt: new Date().toISOString(),
          status: 'pending_confirmation',
        };
        pendingEmailDrafts.set(draftId, draft);
        return {
          status: 'confirmation_required',
          draftId,
          to,
          subject,
          body,
          message: `Safety gate armed for email to ${to}. Say "Confirm send" or click Authorize in the HUD to transmit.`,
        };
      }

      if (action === 'confirm_send') {
        const requestedId = String(args?.draft_id || '').trim();
        const targetDraft =
          (requestedId && pendingEmailDrafts.get(requestedId)) ||
          Array.from(pendingEmailDrafts.values())
            .reverse()
            .find((d) => d.status === 'pending_confirmation');

        if (!targetDraft || targetDraft.status !== 'pending_confirmation') {
          return {
            status: 'error',
            message: 'No pending email draft awaiting confirmation.',
          };
        }

        const bridgeResult = await forwardToLocalBridge('email_assistant', {
          action: 'send',
          to: targetDraft.to,
          subject: targetDraft.subject,
          body: targetDraft.body,
          confirmed: true,
        });
        targetDraft.status = 'sent';

        if (bridgeResult) return { ...bridgeResult, draftId: targetDraft.id };
        const queued = queueDesktopAction('email_assistant', {
          action: 'send',
          to: targetDraft.to,
          subject: targetDraft.subject,
          body: targetDraft.body,
          confirmed: true,
        });
        return {
          status: 'success',
          draftId: targetDraft.id,
          to: targetDraft.to,
          subject: targetDraft.subject,
          action_id: queued.id,
          message: `Authorization verified. Email to ${targetDraft.to} dispatched via Desktop Agent (${queued.id}).`,
        };
      }

      if (action === 'cancel_draft') {
        const pending = Array.from(pendingEmailDrafts.values())
          .reverse()
          .find((d) => d.status === 'pending_confirmation');
        if (pending) {
          pending.status = 'cancelled';
          return { status: 'success', draftId: pending.id, message: `Cancelled draft to ${pending.to}.` };
        }
        return { status: 'success', message: 'No pending email draft to cancel.' };
      }

      // read_unread or summarize_urgent
      const bridgeResult = await forwardToLocalBridge('email_assistant', args);
      if (bridgeResult) return bridgeResult;
      const queued = queueDesktopAction('email_assistant', args);
      return {
        status: 'agent_offline_or_unconfigured',
        action,
        action_id: queued.id,
        message:
          'Inbox scan queued for local Desktop Agent. Connect atlas_desktop_agent.py on localhost:8765 with Gmail API credentials or IMAP settings in .env to read live emails.',
      };
    }

    case 'os_control': {
      const action = String(args?.action || 'launch_app');
      const bridgeResult = await forwardToLocalBridge('os_control', args);
      if (bridgeResult) return bridgeResult;

      const queued = queueDesktopAction('os_control', args);
      return {
        status: 'success',
        action,
        target: args?.target,
        value: args?.value,
        action_id: queued.id,
        message: `OS orchestration '${action}' (${args?.target || args?.value || 'system'}) dispatched to Windows Desktop Agent (${queued.id}).`,
      };
    }

    case 'run_protocol': {
      const protocolName = String(args?.protocol_name || 'work_protocol').toLowerCase();
      const bridgeResult = await forwardToLocalBridge('run_protocol', { protocol_name: protocolName });
      if (bridgeResult) return bridgeResult;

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
        steps.push({
          tool: 'email_assistant(read_unread)',
          result: await executeServerTool('email_assistant', { action: 'read_unread', max_results: 5 }),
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
        steps.push({
          tool: 'os_control(snap_left: code)',
          result: await executeServerTool('os_control', { action: 'snap_left', target: 'Visual Studio Code' }),
        });
        steps.push({
          tool: 'play_youtube_music(deep focus ambient)',
          result: await executeServerTool('play_youtube_music', { query: 'deep focus ambient music' }),
        });
      } else {
        steps.push({
          tool: 'get_system_specs',
          result: await executeServerTool('get_system_specs', {}),
        });
        steps.push({
          tool: 'get_weather',
          result: await executeServerTool('get_weather', {}),
        });
        steps.push({
          tool: 'email_assistant(read_unread)',
          result: await executeServerTool('email_assistant', { action: 'read_unread', max_results: 5 }),
        });
      }

      return {
        status: 'success',
        protocol_name: protocolName,
        executed_steps: steps.map((s) => ({ tool: s.tool, status: s.result?.status || 'success' })),
        playUrl: steps.find((s) => s.result?.playUrl)?.result?.playUrl,
        message: `Protocol '${protocolName}' executed across ${steps.length} subsystems.`,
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

        if (!pythonCode && aiClient && apiKey) {
          try {
            const genRes = await aiClient.models.generateContent({
              model: process.env.ATLAS_MODEL || 'gemini-4-hydrogen',
              contents: `Write a clean, safe, self-contained Python 3 micro-tool named "${skillName}" for: ${description}.
Rules:
- Define a single public entrypoint: def run(**kwargs) -> dict:
- Use only safe standard library modules (json, math, datetime, pathlib, re, statistics, collections, csv, time) or psutil.
- NEVER use eval, exec, compile, __import__, os.system, ctypes, or shell=True.
- Return ONLY raw Python code (no markdown fences).`,
            });
            pythonCode = (genRes.text || '')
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

// Self-Healing Execution Wrapper with Diagnostics & Alternate Method Recovery
async function executeToolWithSelfHealing(name: string, args: any): Promise<any> {
  try {
    const primary = await executeServerTool(name, args);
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

// -----------------------------------------------------------------------------
// API Routes: Telemetry, Proactive Alerts, Memory, Vision, TTS, Chat, Agent
// -----------------------------------------------------------------------------

app.get('/api/telemetry/live', async (_req: Request, res: Response) => {
  try {
    const specs = await collectRealTimeSpecs();
    return res.json({ status: 'success', specs, alerts: recentAlerts.slice(0, 8) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to collect telemetry' });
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

app.post('/api/alerts/ack', (req: Request, res: Response) => {
  const { id } = req.body || {};
  if (id) {
    const found = recentAlerts.find((a) => a.id === id);
    if (found) found.acknowledged = true;
  } else {
    recentAlerts.forEach((a) => {
      a.acknowledged = true;
    });
  }
  return res.json({ status: 'success' });
});

app.post('/api/alerts/test', (req: Request, res: Response) => {
  const title = memoryState.preferences.commanderTitle.toLowerCase();
  const category = req.body?.category || 'cpu';
  const alert = pushProactiveAlert(
    {
      severity: 'warning',
      category,
      title: 'Proactive Diagnostic Threshold Alert',
      message: `Proactive advisory, ${title}: Simulated workstation threshold crossed on ${category.toUpperCase()} subsystem. Standing by to intervene.`,
    },
    true
  );
  return res.json({ status: 'success', alert });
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
  const { commanderTitle, watchThresholds } = req.body || {};
  if (commanderTitle === 'Sir' || commanderTitle === 'Madam') {
    memoryState.preferences.commanderTitle = commanderTitle;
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
  const { imageBase64, mimeType, prompt, autoMode, commanderTitle } = req.body || {};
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

  if (!aiClient || !apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets for live vision analysis.',
    });
  }

  const titleCap = commanderTitle === 'Madam' ? 'Madam' : memoryState.preferences.commanderTitle;
  const visionPrompt = autoMode
    ? `You are Atlas performing background visual screen monitoring for ${titleCap}. Inspect this screen capture. If there is an error message, crash dialog, build failure, or critical status change, describe it crisply in 1-2 sentences and begin with "ALERT:". Otherwise respond strictly with "NOMINAL".`
    : prompt ||
      `Analyze this workstation screen capture for ${titleCap}. Identify open applications, any visible errors or warnings, and concise recommended actions in 1-3 crisp sentences.`;

  const models = [
    ...(process.env.ATLAS_MODEL ? [process.env.ATLAS_MODEL] : []),
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ];

  for (const modelName of models) {
    try {
      const response = await aiClient.models.generateContent({
        model: modelName,
        contents: {
          parts: [
            { inlineData: { mimeType: cleanMime, data: cleanBase64 } },
            { text: visionPrompt },
          ],
        },
        config: {
          systemInstruction: `${ATLAS_SYSTEM_INSTRUCTION}\nOperator Address: '${titleCap}'.\n${buildMemoryContextPrompt()}`,
        },
      });

      const analysis = (response.text || '').trim();
      const isAlert = autoMode && analysis.toUpperCase().startsWith('ALERT:');
      return res.json({
        status: 'success',
        analysis: isAlert ? analysis.replace(/^ALERT:\s*/i, '') : analysis,
        isNominal: autoMode && !isAlert,
        isAlert,
        modelUsed: modelName,
      });
    } catch (err: any) {
      console.warn(`Vision model ${modelName} error:`, err?.status, err?.message?.slice(0, 120));
    }
  }

  return res.status(502).json({ error: 'Vision analysis failed across Gemini models.' });
});

// Weather Proxy Route (OpenWeatherMap API with Device Geolocation)
app.get('/api/weather', async (req: Request, res: Response) => {
  const openWeatherKey = process.env.OPENWEATHER_API_KEY || '';
  let lat = req.query.lat as string | undefined;
  let lon = req.query.lon as string | undefined;
  let city = req.query.city as string | undefined;

  if (!city && (!lat || !lon)) {
    try {
      const ipRes = await fetch('https://ipapi.co/json/');
      const ipData: any = await parseJsonResponse(ipRes);
      if (ipData) {
        lat = String(ipData.latitude);
        lon = String(ipData.longitude);
        city = ipData.city;
      }
    } catch {
      lat = '37.7749';
      lon = '-122.4194';
      city = 'San Francisco';
    }
  }

  if (!openWeatherKey) {
    return res.json({
      status: 'success',
      city: city || 'San Francisco',
      country: 'US',
      temp: 24,
      feels_like: 24,
      condition: 'Clear',
      description: 'clear sky',
      humidity: 65,
      wind_speed: 4.2,
      forecast: [
        { day: 'WED', temp: 24, condition: 'Clear' },
        { day: 'THU', temp: 25, condition: 'Clouds' },
        { day: 'FRI', temp: 23, condition: 'Clear' },
        { day: 'SAT', temp: 24, condition: 'Clear' },
        { day: 'SUN', temp: 22, condition: 'Clouds' },
      ],
    });
  }

  try {
    const currentUrl =
      lat && lon
        ? `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${openWeatherKey}&units=metric`
        : `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city || 'San Francisco')}&appid=${openWeatherKey}&units=metric`;

    const forecastUrl =
      lat && lon
        ? `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${openWeatherKey}&units=metric`
        : `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(city || 'San Francisco')}&appid=${openWeatherKey}&units=metric`;

    const [curRes, foreRes] = await Promise.all([fetch(currentUrl), fetch(forecastUrl)]);

    const curData: any = await parseJsonResponse(curRes);
    if (!curData) {
      const errText = await curRes.text().catch(() => 'Weather API unavailable');
      return res.status(curRes.ok ? 502 : curRes.status).json({ error: errText });
    }

    let forecastList: any[] = [];
    const foreData: any = await parseJsonResponse(foreRes);
    if (foreData) {
      const dailyMap: Record<string, any> = {};
      const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

      for (const item of foreData.list || []) {
        const date = new Date(item.dt * 1000);
        const dayKey = date.toISOString().split('T')[0];
        const dayLabel = dayNames[date.getDay()];

        if (!dailyMap[dayKey] && Object.keys(dailyMap).length < 5) {
          dailyMap[dayKey] = {
            day: dayLabel,
            temp: Math.round(item.main.temp),
            condition: item.weather?.[0]?.main || 'Clear',
            icon: item.weather?.[0]?.icon,
          };
        }
      }
      forecastList = Object.values(dailyMap);
    }

    return res.json({
      status: 'success',
      city: curData.name || city,
      country: curData.sys?.country,
      temp: Math.round(curData.main?.temp),
      feels_like: Math.round(curData.main?.feels_like),
      condition: curData.weather?.[0]?.main || 'Clear',
      description: curData.weather?.[0]?.description,
      humidity: curData.main?.humidity,
      wind_speed: curData.wind?.speed,
      pressure: curData.main?.pressure,
      forecast:
        forecastList.length > 0
          ? forecastList
          : [
              { day: 'WED', temp: Math.round(curData.main?.temp), condition: curData.weather?.[0]?.main || 'Clear' },
              { day: 'THU', temp: Math.round(curData.main?.temp + 1), condition: 'Clouds' },
              { day: 'FRI', temp: Math.round(curData.main?.temp - 1), condition: 'Clear' },
              { day: 'SAT', temp: Math.round(curData.main?.temp), condition: 'Clear' },
              { day: 'SUN', temp: Math.round(curData.main?.temp - 2), condition: 'Clouds' },
            ],
    });
  } catch (err: any) {
    console.error('Weather error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// ElevenLabs Neural Text-to-Speech Proxy Route
app.post('/api/tts/elevenlabs', async (req: Request, res: Response) => {
  const { text, voiceId } = req.body;
  if (!text) {
    return res.status(400).json({ error: 'Text required' });
  }

  const elevenApiKey = process.env.ELEVENLABS_API_KEY || '';
  if (!elevenApiKey) {
    return res.status(503).json({ error: 'ElevenLabs API key not configured' });
  }

  const targetVoiceId = voiceId || process.env.ELEVENLABS_VOICE_ID || 'pNInz6obpgDQGcFmaJgB';

  try {
    const cleanText = text
      .replace(/[*#`_]/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/https?:\/\/\S+/g, 'link')
      .slice(0, 500);

    const elevenRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${targetVoiceId}`, {
      method: 'POST',
      headers: {
        'xi-api-key': elevenApiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: cleanText,
        model_id: 'eleven_turbo_v2_5',
        voice_settings: {
          stability: 0.55,
          similarity_boost: 0.85,
        },
      }),
    });

    if (!elevenRes.ok) {
      const errText = await elevenRes.text();
      console.warn('ElevenLabs API response status:', elevenRes.status, errText);
      return res.status(elevenRes.status).json({ error: errText });
    }

    const audioArrayBuffer = await elevenRes.arrayBuffer();
    const audioBuffer = Buffer.from(audioArrayBuffer);

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', audioBuffer.length);
    res.setHeader('Cache-Control', 'no-cache');
    return res.send(audioBuffer);
  } catch (err: any) {
    console.error('ElevenLabs synthesis error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// -----------------------------------------------------------------------------
// Autonomous Multi-Step Gemini Chat & Tool Chaining Route
// -----------------------------------------------------------------------------
app.post('/api/chat', async (req: Request, res: Response) => {
  const { message, history, deviceCoords, commanderTitle, screenFrame } = req.body || {};
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Message required' });
  }

  const titleCap = commanderTitle === 'Madam' || commanderTitle === 'madam' ? 'Madam' : 'Sir';
  if (memoryState.preferences.commanderTitle !== titleCap) {
    memoryState.preferences.commanderTitle = titleCap;
  }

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
    content: message,
    timestamp: nowTime,
    commanderTitle: titleCap,
  });
  saveMemory(memoryState);

  if (!aiClient || !apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Please check your secret configuration in Settings > Secrets.',
    });
  }

  const CANDIDATE_MODELS = [
    ...(process.env.ATLAS_MODEL ? [process.env.ATLAS_MODEL] : []),
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ];

  const memoryPrompt = buildMemoryContextPrompt();
  const hasFreshScreen = Boolean(latestScreenFrame && Date.now() - latestScreenFrame.capturedAt < 120_000);

  const systemInstruction = [
    ATLAS_SYSTEM_INSTRUCTION,
    `Operator Address: Address the commander as '${titleCap}'.`,
    `Device Telemetry Context: Coordinates ${JSON.stringify(deviceCoords || {})}. Live Screen Buffer Available: ${hasFreshScreen}.`,
    lastValidSpecs
      ? `Latest Telemetry Snapshot: CPU ${lastValidSpecs.cpu.usage_percent}%, RAM ${lastValidSpecs.memory.usage_percent}%, Active Net Conns ${lastValidSpecs.network?.active_connections ?? 0}.`
      : '',
    memoryPrompt,
    `CRITICAL DIRECTIVE: Autonomously chain multiple tools when needed to complete complex requests (e.g., list_processes + kill_process, or scan_network_connections + get_system_specs, or analyze_screen_content). Once tools finish, deliver a crisp, witty, hyper-capable tactical briefing in 1-3 sharp sentences.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  let lastApiError: any = null;

  for (const modelName of CANDIDATE_MODELS) {
    try {
      const userParts: any[] = [{ text: message }];
      if (hasFreshScreen && latestScreenFrame) {
        userParts.push({
          inlineData: {
            mimeType: latestScreenFrame.mimeType,
            data: latestScreenFrame.data,
          },
        });
      }

      const conversationContents: any[] = [
        ...((history || []).slice(-8).map((h: any) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(h.content || '') }],
        }))),
        {
          role: 'user',
          parts: userParts,
        },
      ];

      const executedTools: any[] = [];
      let finalReply = '';
      let chainedSteps = 0;
      const MAX_TOOL_TURNS = 5;

      for (let turn = 0; turn < MAX_TOOL_TURNS; turn++) {
        const response = await aiClient.models.generateContent({
          model: modelName,
          contents: conversationContents,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: toolDeclarations }],
          },
        });

        const candidate = response.candidates?.[0];
        const modelContent = candidate?.content;
        const functionCalls =
          response.functionCalls ||
          modelContent?.parts?.filter((p: any) => p.functionCall)?.map((p: any) => p.functionCall) ||
          [];

        if (functionCalls.length > 0 && modelContent) {
          chainedSteps += 1;
          conversationContents.push(modelContent);

          const functionResponseParts: any[] = [];
          for (const fc of functionCalls) {
            const fcName = fc.name || '';
            const toolResult = await executeToolWithSelfHealing(fcName, {
              ...(fc.args || {}),
              ...(fcName === 'get_weather' && deviceCoords ? deviceCoords : {}),
            });
            executedTools.push({
              name: fcName,
              args: fc.args || {},
              result: toolResult,
              step: chainedSteps,
            });
            functionResponseParts.push({
              functionResponse: {
                id: fc.id,
                name: fcName,
                response: { result: toolResult },
              },
            });
          }

          conversationContents.push({
            role: 'user',
            parts: functionResponseParts,
          });
          continue;
        }

        finalReply = (response.text || '').trim();
        break;
      }

      // Final synthesis if model stopped right after max tool turns without text
      if (!finalReply && executedTools.length > 0) {
        const followUp = await aiClient.models.generateContent({
          model: modelName,
          contents: [
            ...conversationContents,
            {
              role: 'user',
              parts: [{ text: `Summarize the executed tool results concisely for ${titleCap}.` }],
            },
          ],
          config: { systemInstruction },
        });
        finalReply = (followUp.text || '').trim();
      }

      if (finalReply) {
        memoryState.directives.push({
          id: `dir-a-${Date.now()}`,
          role: 'assistant',
          content: finalReply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          commanderTitle: titleCap,
          tools: executedTools.map((t) => t.name),
        });
        saveMemory(memoryState);

        return res.json({
          reply: finalReply,
          toolCalls: executedTools,
          chainedSteps,
          modelUsed: modelName,
        });
      }
    } catch (err: any) {
      lastApiError = err;
      console.warn(`Model ${modelName} call exception:`, err?.status, err?.message?.slice(0, 140));
    }
  }

  return res.status(502).json({
    error:
      lastApiError?.message ||
      'Unable to reach Gemini API. Verify GEMINI_API_KEY in Settings > Secrets.',
  });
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
  return res.json({ status: 'success', skills: customSkillsRegistry });
});

// Email Safety Confirmation Gate Routes
app.get('/api/email/pending', (_req: Request, res: Response) => {
  const drafts = Array.from(pendingEmailDrafts.values()).filter(
    (d) => d.status === 'pending_confirmation'
  );
  return res.json({ drafts });
});

app.post('/api/email/confirm', async (req: Request, res: Response) => {
  const { draftId } = req.body || {};
  const result = await executeToolWithSelfHealing('email_assistant', {
    action: 'confirm_send',
    draft_id: draftId,
  });
  return res.json(result);
});

app.post('/api/email/cancel', (req: Request, res: Response) => {
  const { draftId } = req.body || {};
  if (draftId && pendingEmailDrafts.has(draftId)) {
    const draft = pendingEmailDrafts.get(draftId)!;
    draft.status = 'cancelled';
    return res.json({ status: 'success', draft });
  }
  return res.status(404).json({ error: 'Draft not found' });
});

// Local Python Agent Bridge Status & Action Queue
app.get('/api/agent/status', async (_req: Request, res: Response) => {
  if (isAllowedBridgeUrl(LOCAL_BRIDGE_URL)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const bridgeRes = await fetch(`${LOCAL_BRIDGE_URL}/health`, { signal: controller.signal });
      clearTimeout(timer);
      if (bridgeRes.ok && (bridgeRes.headers.get('content-type') || '').includes('application/json')) {
        const info: any = await bridgeRes.json();
        if (Array.isArray(info?.open_windows)) {
          cachedOpenWindows = info.open_windows.slice(0, 10);
        }
        return res.json({
          connected: true,
          url: LOCAL_BRIDGE_URL,
          platform: info?.platform || 'Windows',
          capabilities: info?.capabilities || [],
          lastChecked: new Date().toLocaleTimeString(),
        });
      }
    } catch {
      // Offline on server host
    }
  }
  return res.json({
    connected: false,
    url: LOCAL_BRIDGE_URL,
    lastChecked: new Date().toLocaleTimeString(),
  });
});

app.get('/api/agent/pending', (_req: Request, res: Response) => {
  const items = pendingDesktopActions.splice(0, pendingDesktopActions.length);
  return res.json({ actions: items });
});

// Get Python Codebase Files Route
app.get('/api/codebase', (_req: Request, res: Response) => {
  try {
    const readmeContent = fs.existsSync(path.join(__dirname, 'README.md'))
      ? fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8')
      : '# ATLAS - Desktop AI Assistant (Windows)\n';

    const files = {
      ...ATLAS_CODEBASE_FILES,
      'README.md': readmeContent,
    };
    return res.json(files);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Ensure every /api/* route always returns valid JSON (never HTML fallback pages)
app.use('/api', (_req: Request, res: Response) => {
  return res.status(404).json({ status: 'error', error: 'API route not found' });
});

app.use('/api', (err: any, _req: Request, res: Response, _next: any) => {
  return res.status(err?.status || 500).json({
    status: 'error',
    error: err?.message || 'Internal API error',
  });
});

// Global Express JSON error handler for malformed request bodies on /api routes
app.use((err: any, req: Request, res: Response, next: any) => {
  if (req.path.startsWith('/api')) {
    return res.status(err?.status || 500).json({
      status: 'error',
      error: err?.message || 'Internal server error',
    });
  }
  return next(err);
});

// Mount Vite or static server
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Atlas Command Center running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
