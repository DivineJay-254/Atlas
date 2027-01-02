// Atlas computer use core.
// One local agent that sees the screen and uses mouse and keyboard like a
// person, plus file, email draft, and data tools. No browser extension.
// Honest limits: full control needs Atlas running locally on Windows, macOS,
// or full Linux. ChromeOS containers and hosted copies cannot control the
// whole desktop, and Atlas says so instead of faking it.
import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { recordUndo } from './undoJournal';

const execFileAsync = promisify(execFile);

export type PermissionTier = 'read' | 'act' | 'destructive';
export type ComputerAction =
  | 'status' | 'screen_capture' | 'mouse_move' | 'mouse_click'
  | 'keyboard_type' | 'keyboard_key' | 'open_app' | 'open_browser'
  | 'organize_preview' | 'organize_apply' | 'email_draft';

const ACTION_TIER: Record<ComputerAction, PermissionTier> = {
  status: 'read',
  organize_preview: 'read',
  email_draft: 'read',
  screen_capture: 'act',
  mouse_move: 'act',
  mouse_click: 'act',
  keyboard_type: 'act',
  keyboard_key: 'act',
  open_app: 'act',
  open_browser: 'act',
  organize_apply: 'destructive',
};

export interface AuditEntry {
  id: string;
  at: string;
  action: string;
  tier: PermissionTier | 'system';
  approved: boolean;
  ok: boolean;
  detail: string;
}

const auditLog: AuditEntry[] = [];
let emergencyStopped = false;

function auditFile(): string {
  return process.env.ATLAS_AUDIT_LOG || path.join(os.homedir(), '.atlas', 'audit.jsonl');
}

export function recordAudit(action: string, tier: AuditEntry['tier'], approved: boolean, ok: boolean, detail: string): AuditEntry {
  const entry: AuditEntry = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    action,
    tier,
    approved,
    ok,
    detail: String(detail).slice(0, 500),
  };
  auditLog.push(entry);
  if (auditLog.length > 500) auditLog.shift();
  try {
    const file = auditFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(entry) + '\n');
  } catch {
    // Audit file is best effort. The in memory log still works.
  }
  return entry;
}

export function getAuditLog(limit = 50): AuditEntry[] {
  return auditLog.slice(-Math.min(500, Math.max(1, limit)));
}

export function setEmergencyStop(stop: boolean): { stopped: boolean } {
  emergencyStopped = Boolean(stop);
  recordAudit(stop ? 'emergency_stop' : 'emergency_resume', 'system', true, true,
    stop ? 'Emergency stop engaged. Computer actions are blocked.' : 'Emergency stop released by user.');
  return { stopped: emergencyStopped };
}

export function isEmergencyStopped(): boolean {
  return emergencyStopped;
}

export function detectPlatform() {
  const hosted = Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.CF_PAGES || process.env.CLOUDFLARE_PAGES || process.env.ATLAS_HOSTING_PLATFORM);
  const chromeOs = process.platform === 'linux' && Boolean(
    process.env.CHROMEOS || process.env.SOMMELIER_VERSION || process.env.CROS_USER_ID_HASH ||
    fs.existsSync('/dev/.cros_milestone'),
  );
  const platform = hosted ? 'hosted' : chromeOs ? 'chromeos' : process.platform;
  const fullControl = !hosted && !chromeOs && ['win32', 'darwin', 'linux'].includes(process.platform);
  return {
    platform,
    osLabel: hosted ? 'Hosted web copy' : chromeOs ? 'ChromeOS (Linux container)'
      : process.platform === 'win32' ? 'Windows'
      : process.platform === 'darwin' ? 'macOS' : 'Linux',
    hosted,
    chromeOs,
    fullControl,
    note: hosted
      ? 'Hosted Atlas cannot see or control your computer. Run Atlas locally for computer control.'
      : chromeOs
        ? 'ChromeOS blocks a Linux container from controlling the whole desktop. Files, data tools, and drafts work here. Full mouse, keyboard, and screen control needs Windows, macOS, full Linux, or ChromeOS developer mode.'
        : 'Local Atlas can capture the screen and use mouse and keyboard, with your approval for actions.',
  };
}

async function hasBinary(name: string): Promise<boolean> {
  try {
    await execFileAsync(process.platform === 'win32' ? 'where.exe' : 'which', [name], { timeout: 1500 });
    return true;
  } catch {
    return false;
  }
}

export async function computerUseStatus() {
  const info = detectPlatform();
  const tools: Record<string, boolean> = {};
  if (process.platform === 'linux' && !info.hosted) {
    for (const bin of ['xdotool', 'scrot', 'grim', 'gnome-screenshot', 'import', 'xdg-open']) {
      tools[bin] = await hasBinary(bin);
    }
  }
  return {
    ...info,
    emergencyStopped,
    permissionTiers: {
      read: 'Status, file preview, data checks, and email drafts. No approval needed.',
      act: 'Screen capture, mouse, keyboard, open app or browser. Needs approved true.',
      destructive: 'Moving files and similar changes. Needs approved true and a preview first.',
    },
    tools,
    capabilities: {
      screenCapture: info.fullControl && (process.platform !== 'linux' || Boolean(tools.scrot || tools.grim || tools['gnome-screenshot'] || tools.import)),
      mouse: info.fullControl && (process.platform !== 'linux' || Boolean(tools.xdotool)),
      keyboard: info.fullControl && (process.platform !== 'linux' || Boolean(tools.xdotool)),
      openApp: !info.hosted,
      openBrowser: !info.hosted,
      fileOrganize: !info.hosted,
      emailDraft: true,
      dataTools: true,
    },
  };
}

function guard(action: ComputerAction, approved: boolean): string | null {
  const tier = ACTION_TIER[action];
  if (emergencyStopped && action !== 'status') {
    return 'Emergency stop is on. Say resume Atlas or POST /api/computer/stop with stop false.';
  }
  if (tier !== 'read' && !approved) {
    return `Approval needed. This is an ${tier} action. Send approved true after the user agrees.`;
  }
  const info = detectPlatform();
  if (info.hosted && !['status', 'email_draft'].includes(action)) {
    return info.note;
  }
  if (info.chromeOs && ['screen_capture', 'mouse_move', 'mouse_click', 'keyboard_type', 'keyboard_key'].includes(action)) {
    return info.note;
  }
  return null;
}

async function run(file: string, args: string[], timeout = 10000): Promise<string> {
  const { stdout } = await execFileAsync(file, args, { timeout, maxBuffer: 4 * 1024 * 1024, windowsHide: true });
  return String(stdout || '');
}

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

async function captureScreen(): Promise<any> {
  const out = path.join(os.tmpdir(), `atlas-screen-${Date.now()}.png`);
  if (process.platform === 'darwin') {
    await run('screencapture', ['-x', out]);
  } else if (process.platform === 'win32') {
    const script = [
      'Add-Type -AssemblyName System.Windows.Forms,System.Drawing;',
      '$b=[System.Windows.Forms.SystemInformation]::VirtualScreen;',
      '$bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height;',
      '$g=[System.Drawing.Graphics]::FromImage($bmp);',
      '$g.CopyFromScreen($b.Left,$b.Top,0,0,$bmp.Size);',
      `$bmp.Save(${psQuote(out)});`,
    ].join(' ');
    await run('powershell.exe', ['-NoProfile', '-Command', script], 20000);
  } else {
    const candidates: Array<[string, string[]]> = [
      ['scrot', [out]],
      ['grim', [out]],
      ['gnome-screenshot', ['-f', out]],
      ['import', ['-window', 'root', out]],
    ];
    let done = false;
    for (const [bin, args] of candidates) {
      if (await hasBinary(bin)) {
        try { await run(bin, args); done = fs.existsSync(out); } catch { done = false; }
        if (done) break;
      }
    }
    if (!done) {
      throw new Error('No screen capture tool found. Install scrot or grim on Linux, then try again.');
    }
  }
  const buf = fs.readFileSync(out);
  const result: any = { path: out, mimeType: 'image/png', sizeKb: Math.max(1, Math.round(buf.length / 1024)) };
  if (buf.length <= 2 * 1024 * 1024) result.dataUrl = `data:image/png;base64,${buf.toString('base64')}`;
  return result;
}

function validCoord(value: unknown, name: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 20000) throw new Error(`${name} must be a number from 0 to 20000.`);
  return Math.round(n);
}

async function mouseMove(x: number, y: number) {
  if (process.platform === 'linux') return run('xdotool', ['mousemove', String(x), String(y)]);
  if (process.platform === 'darwin') {
    if (await hasBinary('cliclick')) return run('cliclick', [`m:${x},${y}`]);
    throw new Error('Install cliclick on macOS for mouse control: brew install cliclick');
  }
  const script = `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${x},${y})`;
  return run('powershell.exe', ['-NoProfile', '-Command', script]);
}

async function mouseClick(x: number, y: number, button: string) {
  const btn = ['left', 'right', 'middle'].includes(button) ? button : 'left';
  if (process.platform === 'linux') {
    const code = btn === 'right' ? '3' : btn === 'middle' ? '2' : '1';
    return run('xdotool', ['mousemove', String(x), String(y), 'click', code]);
  }
  if (process.platform === 'darwin') {
    if (btn === 'middle') throw new Error('Middle click is not supported on macOS in this build. Use left or right click.');
    if (!(await hasBinary('cliclick'))) throw new Error('Install cliclick on macOS for mouse control: brew install cliclick');
    return run('cliclick', [`${btn === 'right' ? 'rc' : 'c'}:${x},${y}`]);
  }
  await mouseMove(x, y);
  const flag = btn === 'right' ? '0x0008,0x0010' : btn === 'middle' ? '0x0020,0x0040' : '0x0002,0x0004';
  const [down, up] = flag.split(',');
  const script = [
    'Add-Type -MemberDefinition \'[DllImport("user32.dll")] public static extern void mouse_event(int f,int x,int y,int d,int e);\' -Name U -Namespace W;',
    `[W.U]::mouse_event(${down},0,0,0,0); [W.U]::mouse_event(${up},0,0,0,0);`,
  ].join(' ');
  return run('powershell.exe', ['-NoProfile', '-Command', script]);
}

const KEY_ALLOW = new Set(['enter', 'tab', 'escape', 'space', 'backspace', 'delete', 'up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown']);

async function keyboardType(text: string) {
  const clean = String(text || '').slice(0, 5000);
  if (!clean) throw new Error('Text is required.');
  if (process.platform === 'linux') return run('xdotool', ['type', '--delay', '12', '--', clean], 30000);
  if (process.platform === 'darwin') {
    return run('osascript', ['-e', `tell application "System Events" to keystroke ${JSON.stringify(clean)}`], 30000);
  }
  const escaped = clean.replace(/([+^%~(){}[\]])/g, '{$1}');
  return run('powershell.exe', ['-NoProfile', '-Command',
    `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait(${psQuote(escaped)})`], 30000);
}

async function keyboardKey(key: string) {
  const k = String(key || '').toLowerCase().trim();
  const combo = k.split('+').map((p) => p.trim());
  const allowedCombo = combo.every((p) => KEY_ALLOW.has(p) || /^[a-z0-9]$/.test(p) || ['ctrl', 'control', 'alt', 'shift', 'super', 'cmd', 'command'].includes(p));
  if (!k || !allowedCombo) throw new Error(`Key not allowed. Use one of: ${[...KEY_ALLOW].join(', ')}, or a combo like ctrl+s.`);
  if (process.platform === 'linux') {
    const map: Record<string, string> = { enter: 'Return', escape: 'Escape', pageup: 'Prior', pagedown: 'Next', ctrl: 'ctrl', control: 'ctrl', cmd: 'super', command: 'super' };
    return run('xdotool', ['key', combo.map((p) => map[p] || p).join('+')]);
  }
  if (process.platform === 'darwin') {
    const codes: Record<string, number> = { enter: 36, tab: 48, space: 49, backspace: 51, escape: 53, left: 123, right: 124, down: 125, up: 126 };
    const mods: string[] = [];
    if (combo.includes('cmd') || combo.includes('command') || combo.includes('super')) mods.push('command down');
    if (combo.includes('ctrl') || combo.includes('control')) mods.push('control down');
    if (combo.includes('alt')) mods.push('option down');
    if (combo.includes('shift')) mods.push('shift down');
    const main = combo[combo.length - 1];
    const using = mods.length ? ` using {${mods.join(', ')}}` : '';
    if (codes[main] !== undefined && combo.length - mods.length === 1) {
      return run('osascript', ['-e', `tell application "System Events" to key code ${codes[main]}${using}`]);
    }
    if (/^[a-z0-9]$/.test(main)) {
      return run('osascript', ['-e', `tell application "System Events" to keystroke ${JSON.stringify(main)}${using}`]);
    }
    throw new Error('That key combo is not supported on macOS yet. Try a single special key or cmd plus a letter.');
  }
  const map: Record<string, string> = { enter: '{ENTER}', tab: '{TAB}', escape: '{ESC}', space: ' ', backspace: '{BACKSPACE}', delete: '{DEL}', up: '{UP}', down: '{DOWN}', left: '{LEFT}', right: '{RIGHT}', home: '{HOME}', end: '{END}', pageup: '{PGUP}', pagedown: '{PGDN}' };
  let send = '';
  if (combo.includes('ctrl') || combo.includes('control')) send += '^';
  if (combo.includes('alt')) send += '%';
  if (combo.includes('shift')) send += '+';
  const main = combo[combo.length - 1];
  send += map[main] || main;
  return run('powershell.exe', ['-NoProfile', '-Command',
    `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait(${psQuote(send)})`]);
}

async function openTarget(target: string) {
  if (process.platform === 'darwin') return run('open', [target]);
  if (process.platform === 'win32') return run('powershell.exe', ['-NoProfile', '-Command', `Start-Process ${psQuote(target)}`]);
  return run('xdg-open', [target]);
}

const CATEGORIES: Record<string, string[]> = {
  Images: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'heic'],
  Documents: ['pdf', 'doc', 'docx', 'txt', 'md', 'odt', 'rtf'],
  Spreadsheets: ['csv', 'xls', 'xlsx', 'ods', 'tsv'],
  Presentations: ['ppt', 'pptx', 'odp'],
  Archives: ['zip', 'tar', 'gz', 'rar', '7z'],
  Audio: ['mp3', 'wav', 'm4a', 'ogg', 'flac'],
  Video: ['mp4', 'mov', 'mkv', 'webm', 'avi'],
  Code: ['js', 'ts', 'tsx', 'jsx', 'py', 'json', 'html', 'css', 'sh'],
  Installers: ['exe', 'msi', 'dmg', 'deb', 'appimage', 'apk'],
};

export function organizePreview(dirInput?: string) {
  const dir = path.resolve(dirInput || path.join(os.homedir(), 'Downloads'));
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new Error(`Folder not found: ${dir}`);
  }
  const moves: Array<{ from: string; to: string; category: string }> = [];
  for (const name of fs.readdirSync(dir)) {
    const from = path.join(dir, name);
    if (!fs.statSync(from).isFile()) continue;
    const ext = path.extname(name).slice(1).toLowerCase();
    const category = Object.keys(CATEGORIES).find((c) => CATEGORIES[c].includes(ext)) || 'Other';
    moves.push({ from, to: path.join(dir, category, name), category });
  }
  return { dir, count: moves.length, moves, note: 'Preview only. Nothing moved. Approve organize_apply to move these files. Nothing is deleted.' };
}

export function organizeApply(dirInput?: string) {
  const preview = organizePreview(dirInput);
  const moved: Array<{ from: string; to: string }> = [];
  for (const move of preview.moves) {
    fs.mkdirSync(path.dirname(move.to), { recursive: true });
    let dest = move.to;
    let n = 1;
    while (fs.existsSync(dest)) {
      const ext = path.extname(move.to);
      dest = path.join(path.dirname(move.to), `${path.basename(move.to, ext)} (${n})${ext}`);
      n++;
    }
    fs.renameSync(move.from, dest);
    moved.push({ from: move.from, to: dest });
  }
  const undo = moved.length
    ? recordUndo({ kind: 'organize', description: `Organize ${moved.length} file(s) in ${preview.dir}`, items: moved })
    : null;
  return { dir: preview.dir, movedCount: moved.length, moved, undoId: undo?.id, note: 'Files moved into category folders. Nothing deleted. Say undo to put them back.' };
}

export function emailDraft(args: any) {
  const to = String(args?.to || '').trim();
  const subject = String(args?.subject || '').trim().slice(0, 200);
  const purpose = String(args?.purpose || args?.body || '').trim().slice(0, 4000);
  const tone = String(args?.tone || 'professional').toLowerCase();
  if (!purpose) throw new Error('Tell Atlas what the email should say (purpose).');
  const greeting = tone === 'friendly' ? 'Hi,' : 'Hello,';
  const closing = tone === 'friendly' ? 'Thanks,' : 'Best regards,';
  const body = `${greeting}\n\n${purpose}\n\n${closing}\nDivine`;
  const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { to, subject, body, mailto, note: 'Draft only. Atlas does not send email without your approval in your mail app.' };
}

export function validateComputerAction(action: ComputerAction, args: any = {}): { ok: true; normalized: Record<string, unknown> } {
  if (!ACTION_TIER[action]) throw new Error(`Unknown computer action: ${action}`);
  switch (action) {
    case 'mouse_move': return { ok: true, normalized: { x: validCoord(args.x, 'x'), y: validCoord(args.y, 'y') } };
    case 'mouse_click': {
      const button = String(args.button || 'left').toLowerCase();
      if (!['left', 'right', 'middle'].includes(button)) throw new Error('Mouse button must be left, right, or middle.');
      return { ok: true, normalized: { x: validCoord(args.x, 'x'), y: validCoord(args.y, 'y'), button } };
    }
    case 'keyboard_type': {
      const text = String(args.text || '');
      if (!text) throw new Error('Text is required.');
      if (text.length > 5000) throw new Error('Text is too long. Type at most 5000 characters at a time.');
      return { ok: true, normalized: { characters: text.length } };
    }
    case 'keyboard_key': {
      const k = String(args.key || '').toLowerCase().trim();
      const combo = k.split('+').map((part) => part.trim());
      const ok = Boolean(k) && combo.every((part) => KEY_ALLOW.has(part) || /^[a-z0-9]$/.test(part)
        || ['ctrl', 'control', 'alt', 'shift', 'super', 'cmd', 'command'].includes(part));
      if (!ok) throw new Error(`Key not allowed. Use one of: ${[...KEY_ALLOW].join(', ')}, or a combo like ctrl+s.`);
      return { ok: true, normalized: { key: k } };
    }
    case 'open_browser': {
      const url = String(args.url || 'https://www.google.com').trim();
      if (!/^https?:\/\//i.test(url)) throw new Error('Browser URL must start with http:// or https://');
      return { ok: true, normalized: { url } };
    }
    case 'open_app': {
      const appName = String(args.app || args.name || '').trim();
      if (!appName || /[;&|`$<>]/.test(appName)) throw new Error('Give a plain app name, for example code, chrome, or files.');
      return { ok: true, normalized: { app: appName } };
    }
    default: return { ok: true, normalized: {} };
  }
}

function auditDetail(action: ComputerAction, result: any): string {
  // Never log typed text, email bodies, screenshots, or file contents.
  if (action === 'screen_capture') return `Screen captured, ${result?.sizeKb || 0} KB. Image not logged.`;
  if (action === 'email_draft') return 'Email draft created. Body not logged.';
  if (action === 'keyboard_type') return `Typed ${result?.characters || 0} characters. Text not logged.`;
  if (action === 'organize_preview') return `Previewed ${result?.count || 0} files. Nothing moved.`;
  if (action === 'organize_apply') return `Moved ${result?.movedCount || 0} files into category folders.`;
  return JSON.stringify(result ?? {}).slice(0, 300);
}

export async function executeComputerAction(action: ComputerAction, args: any = {}, approved = false) {
  const tier = ACTION_TIER[action];
  if (!tier) throw new Error(`Unknown computer action: ${action}`);
  const blocked = guard(action, approved);
  if (blocked) {
    recordAudit(action, tier, approved, false, blocked);
    return { status: 'blocked', action, tier, approved, message: blocked, platform: detectPlatform() };
  }
  try {
    validateComputerAction(action, args);
    let result: any;
    switch (action) {
      case 'status': result = await computerUseStatus(); break;
      case 'screen_capture': result = await captureScreen(); break;
      case 'mouse_move': result = { moved: true, x: validCoord(args.x, 'x'), y: validCoord(args.y, 'y') }; await mouseMove(result.x, result.y); break;
      case 'mouse_click': result = { clicked: true, x: validCoord(args.x, 'x'), y: validCoord(args.y, 'y'), button: args.button || 'left' }; await mouseClick(result.x, result.y, String(args.button || 'left')); break;
      case 'keyboard_type': await keyboardType(String(args.text || '')); result = { typed: true, characters: String(args.text || '').length }; break;
      case 'keyboard_key': await keyboardKey(String(args.key || '')); result = { pressed: String(args.key) }; break;
      case 'open_browser': {
        const url = String(args.url || 'https://www.google.com').trim();
        if (!/^https?:\/\//i.test(url)) throw new Error('Browser URL must start with http:// or https://');
        await openTarget(url);
        result = { opened: url };
        break;
      }
      case 'open_app': {
        const appName = String(args.app || args.name || '').trim();
        if (!appName || /[;&|`$<>]/.test(appName)) throw new Error('Give a plain app name, for example code, chrome, or files.');
        await openTarget(appName);
        result = { opened: appName };
        break;
      }
      case 'organize_preview': result = organizePreview(args.dir || args.folder); break;
      case 'organize_apply': result = organizeApply(args.dir || args.folder); break;
      case 'email_draft': result = emailDraft(args); break;
    }
    recordAudit(action, tier, approved, true, auditDetail(action, result));
    return { status: 'success', action, tier, result };
  } catch (err: any) {
    const message = String(err?.message || err);
    recordAudit(action, tier, approved, false, message);
    return { status: 'error', action, tier, message, platform: detectPlatform() };
  }
}

// Data tools for Divine data jobs. Pure functions, no key needed.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const input = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
}

export function cleanCsv(csv: string, options: any = {}) {
  const parsed = parseCsv(csv);
  if (!parsed.length) throw new Error('CSV is empty.');
  const header = parsed[0].map((h) => h.trim());
  let rows = parsed.slice(1).map((r) => header.map((_, i) => String(r[i] ?? '').trim()));
  const before = rows.length;
  if (options.dropEmptyRows !== false) rows = rows.filter((r) => r.some((c) => c !== ''));
  let duplicatesRemoved = 0;
  if (options.dedupe !== false) {
    const seen = new Set<string>();
    rows = rows.filter((r) => {
      const key = r.join('\u0001').toLowerCase();
      if (seen.has(key)) { duplicatesRemoved++; return false; }
      seen.add(key);
      return true;
    });
  }
  const cleaned = toCsv([header, ...rows]);
  recordAudit('data_csv_clean', 'read', true, true, `${before} rows in, ${rows.length} rows out.`);
  const undo = recordUndo({
    kind: 'data_csv',
    description: `Clean CSV, ${before} rows in, ${rows.length} rows out`,
    items: [],
    data: { operation: 'clean', originalCsv: csv, resultCsv: cleaned },
  });
  return { header, rowsIn: before, rowsOut: rows.length, duplicatesRemoved, csv: cleaned, undoId: undo.id };
}

export function validateCsv(csv: string, options: any = {}) {
  const parsed = parseCsv(csv);
  if (!parsed.length) throw new Error('CSV is empty.');
  const header = parsed[0].map((h) => h.trim());
  const required: string[] = Array.isArray(options.requiredColumns) ? options.requiredColumns : [];
  const issues: Array<{ row: number; column: string; issue: string }> = [];
  for (const col of required) {
    if (!header.includes(col)) issues.push({ row: 0, column: col, issue: 'Required column missing' });
  }
  const emailCols = header.filter((h) => /email/i.test(h));
  parsed.slice(1).forEach((r, idx) => {
    header.forEach((h, i) => {
      const value = String(r[i] ?? '').trim();
      if (required.includes(h) && !value) issues.push({ row: idx + 2, column: h, issue: 'Required value missing' });
      if (emailCols.includes(h) && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        issues.push({ row: idx + 2, column: h, issue: 'Invalid email format' });
      }
    });
    if (r.length !== header.length) issues.push({ row: idx + 2, column: '*', issue: `Expected ${header.length} columns, found ${r.length}` });
  });
  recordAudit('data_csv_validate', 'read', true, issues.length === 0, `${issues.length} issues.`);
  return { header, rows: Math.max(0, parsed.length - 1), valid: issues.length === 0, issueCount: issues.length, issues: issues.slice(0, 200) };
}

export function annotateQueue(csv: string, options: any = {}) {
  const parsed = parseCsv(csv);
  if (!parsed.length) throw new Error('CSV is empty.');
  const header = [...parsed[0].map((h) => h.trim()), 'atlas_label', 'atlas_status'];
  const labels: string[] = Array.isArray(options.labels) ? options.labels.map(String) : [];
  const rows = parsed.slice(1).map((r) => [...r, '', 'pending']);
  const queueCsv = toCsv([header, ...rows]);
  recordAudit('data_annotate_queue', 'read', true, true, `${rows.length} rows queued.`);
  const undo = recordUndo({
    kind: 'data_csv',
    description: `Create annotation queue, ${rows.length} rows`,
    items: [],
    data: { operation: 'annotate', originalCsv: csv, resultCsv: queueCsv },
  });
  return {
    header,
    rows: rows.length,
    labels,
    instructions: labels.length
      ? `Label each row with one of: ${labels.join(', ')}. Fill atlas_label, set atlas_status to done.`
      : 'Fill atlas_label for each row, set atlas_status to done.',
    csv: queueCsv,
    undoId: undo.id,
  };
}
