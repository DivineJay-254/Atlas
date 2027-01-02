import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type { OsCapabilities } from '../types.ts';
import { recordUndo } from './undoJournal';

const execFileAsync = promisify(execFile);

interface RollbackEntry {
  id: string;
  type: 'move' | 'organize' | 'trash';
  description: string;
  items: Array<{ from: string; to: string }>;
  createdAt: string;
}

const rollbackStack: RollbackEntry[] = [];
const MAX_ROLLBACK = 20;

function pushRollback(entry: Omit<RollbackEntry, 'id' | 'createdAt'>) {
  recordUndo({
    kind: entry.type === 'trash' ? 'trash' : entry.type === 'organize' ? 'organize' : 'move',
    description: entry.description,
    items: entry.items,
  });
  rollbackStack.push({
    ...entry,
    id: `rb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  });
  if (rollbackStack.length > MAX_ROLLBACK) {
    rollbackStack.shift();
  }
}

export function getRollbackCount(): number {
  return rollbackStack.length;
}

async function hasBinary(binName: string): Promise<boolean> {
  if (process.platform === 'win32') {
    try {
      await execFileAsync('where.exe', [binName], { timeout: 1500 });
      return true;
    } catch {
      return false;
    }
  }
  try {
    await execFileAsync('which', [binName], { timeout: 1500 });
    return true;
  } catch {
    return false;
  }
}

function detectIsChromebook(): boolean {
  if (process.platform !== 'linux') return false;
  if (
    process.env.CHROMEOS ||
    process.env.SOMMELIER_VERSION ||
    process.env.CROS_USER_ID_HASH
  ) {
    return true;
  }
  if (fs.existsSync('/dev/.cros_milestone')) return true;
  try {
    const osRelease = fs.existsSync('/etc/os-release')
      ? fs.readFileSync('/etc/os-release', 'utf8').toLowerCase()
      : '';
    if (
      osRelease.includes('chromeos') ||
      osRelease.includes('chromiumos') ||
      osRelease.includes('cros')
    ) {
      return true;
    }
  } catch {
    // Ignore read errors
  }
  return false;
}

let cachedCapabilities: OsCapabilities | null = null;
let cachedAt = 0;

export async function getOsCapabilities(forceRefresh = false): Promise<OsCapabilities> {
  if (cachedCapabilities && !forceRefresh && Date.now() - cachedAt < 30_000) {
    return cachedCapabilities;
  }

  const platform = process.platform;
  const isChromebook = detectIsChromebook();
  const downloadsDir = path.join(os.homedir(), 'Downloads');

  let caps: OsCapabilities;

  if (platform === 'win32') {
    caps = {
      platform: 'win32',
      osLabel: 'Windows',
      isChromebook: false,
      isWebOnly: false,
      shellName: 'PowerShell',
      hardwareControls: {
        volume: true,
        brightness: true,
        powerControl: true,
        windowManagement: true,
        appLaunch: true,
        fileOrganization: true,
        mediaKeys: true,
        browserLaunch: true,
      },
      availableTools: [
        'os_control',
        'volume',
        'brightness',
        'power_control',
        'window_management',
        'app_launch',
        'file_organization',
        'media_control',
        'browser_control',
        'telemetry',
      ],
      downloadsDir,
    };
  } else if (platform === 'darwin') {
    const hasBrightnessCli = await hasBinary('brightness');
    caps = {
      platform: 'darwin',
      osLabel: 'macOS',
      isChromebook: false,
      isWebOnly: false,
      shellName: 'zsh',
      hardwareControls: {
        volume: true,
        brightness: hasBrightnessCli,
        powerControl: true,
        windowManagement: true,
        appLaunch: true,
        fileOrganization: true,
        mediaKeys: true,
        browserLaunch: true,
      },
      availableTools: [
        'os_control',
        'volume',
        ...(hasBrightnessCli ? ['brightness'] : []),
        'power_control',
        'window_management',
        'app_launch',
        'file_organization',
        'media_control',
        'browser_control',
        'telemetry',
      ],
      downloadsDir,
    };
  } else if (isChromebook) {
    const hasXdgOpen = await hasBinary('xdg-open');
    caps = {
      platform: 'linux',
      osLabel: 'Chromebook (ChromeOS)',
      isChromebook: true,
      isWebOnly: false,
      shellName: 'bash',
      hardwareControls: {
        volume: false,
        brightness: false,
        powerControl: false,
        windowManagement: false,
        appLaunch: hasXdgOpen,
        fileOrganization: true,
        mediaKeys: false,
        browserLaunch: true,
      },
      availableTools: [
        'file_organization',
        'browser_control',
        'telemetry',
        ...(hasXdgOpen ? ['app_launch'] : []),
      ],
      downloadsDir,
    };
  } else {
    const [hasPactl, hasAmixer, hasBrightnessctl, hasWmctrl, hasXdotool, hasXdgOpen, hasPlayerctl] =
      await Promise.all([
        hasBinary('pactl'),
        hasBinary('amixer'),
        hasBinary('brightnessctl'),
        hasBinary('wmctrl'),
        hasBinary('xdotool'),
        hasBinary('xdg-open'),
        hasBinary('playerctl'),
      ]);

    const volumeOk = hasPactl || hasAmixer;
    const windowOk = hasWmctrl || hasXdotool;

    caps = {
      platform: 'linux',
      osLabel: 'Linux',
      isChromebook: false,
      isWebOnly: false,
      shellName: 'bash',
      hardwareControls: {
        volume: volumeOk,
        brightness: hasBrightnessctl,
        powerControl: false,
        windowManagement: windowOk,
        appLaunch: hasXdgOpen,
        fileOrganization: true,
        mediaKeys: hasPlayerctl,
        browserLaunch: true,
      },
      availableTools: [
        'file_organization',
        'browser_control',
        'telemetry',
        ...(volumeOk ? ['volume'] : []),
        ...(hasBrightnessctl ? ['brightness'] : []),
        ...(windowOk ? ['window_management'] : []),
        ...(hasXdgOpen ? ['app_launch'] : []),
        ...(hasPlayerctl ? ['media_control'] : []),
      ],
      downloadsDir,
    };
  }

  cachedCapabilities = caps;
  cachedAt = Date.now();
  return caps;
}

// -----------------------------------------------------------------------------
// Path Safety & File Confinement (Desktop / Documents / Downloads)
// -----------------------------------------------------------------------------
function getAllowedUserRoots(): string[] {
  const home = os.homedir();
  const candidates = [
    path.resolve(home, 'Downloads'),
    path.resolve(home, 'Documents'),
    path.resolve(home, 'Desktop'),
  ];
  return candidates;
}

function getAtlasTrashDir(): string {
  const trashDir = path.resolve(os.homedir(), '.atlas_trash');
  if (!fs.existsSync(trashDir)) {
    fs.mkdirSync(trashDir, { recursive: true });
  }
  return trashDir;
}

function resolveConfinedPath(rawInput: string, fallbackSubdir = 'Downloads'): string | null {
  const input = String(rawInput || '').trim();
  const roots = getAllowedUserRoots();
  const defaultRoot = path.resolve(os.homedir(), fallbackSubdir);

  let candidate: string;
  if (!input) {
    return null;
  } else if (/^~[/\\]/.test(input)) {
    candidate = path.resolve(os.homedir(), input.slice(2));
  } else if (path.isAbsolute(input)) {
    candidate = path.resolve(input);
  } else {
    candidate = path.resolve(defaultRoot, input);
  }

  const isInsideRoot = (target: string) =>
    roots.some((root) => target === root || target.startsWith(root + path.sep));

  if (!isInsideRoot(candidate)) return null;

  try {
    if (fs.existsSync(candidate)) {
      const real = fs.realpathSync(candidate);
      if (!isInsideRoot(real)) return null;
      return real;
    }
    const parent = path.dirname(candidate);
    if (fs.existsSync(parent)) {
      const realParent = fs.realpathSync(parent);
      if (!isInsideRoot(realParent)) return null;
    }
  } catch {
    return null;
  }

  return candidate;
}

function sanitizeSafeName(input: string, maxLen = 64): string {
  return String(input || '')
    .replace(/[^a-zA-Z0-9 ._-]/g, '')
    .trim()
    .slice(0, maxLen);
}

function validateHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const FILE_CATEGORIES: Record<string, Set<string>> = {
  Images: new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp', '.heic']),
  Documents: new Set(['.pdf', '.doc', '.docx', '.txt', '.md', '.rtf', '.xlsx', '.csv', '.pptx', '.odt']),
  Archives: new Set(['.zip', '.tar', '.gz', '.7z', '.rar']),
  Audio: new Set(['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.aac']),
  Video: new Set(['.mp4', '.mkv', '.mov', '.avi', '.webm']),
  Installers: new Set(['.exe', '.msi', '.dmg', '.pkg', '.deb', '.appimage']),
  Code: new Set(['.ts', '.tsx', '.js', '.jsx', '.py', '.json', '.html', '.css', '.sh']),
};

function categorizeExtension(ext: string): string {
  const lower = ext.toLowerCase();
  for (const [folder, exts] of Object.entries(FILE_CATEGORIES)) {
    if (exts.has(lower)) return folder;
  }
  return 'Other';
}

// -----------------------------------------------------------------------------
// Platform Specific Helpers (Always execFileAsync, Never shell: true)
// -----------------------------------------------------------------------------
async function runPowerShell(script: string): Promise<string> {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { timeout: 6000 }
  );
  return stdout.trim();
}

async function runAppleScript(script: string): Promise<string> {
  const { stdout } = await execFileAsync('osascript', ['-e', script], { timeout: 6000 });
  return stdout.trim();
}

const WINDOWS_APP_ALLOWLIST: Record<string, string> = {
  calc: 'calc.exe',
  calculator: 'calc.exe',
  notepad: 'notepad.exe',
  explorer: 'explorer.exe',
  files: 'explorer.exe',
  terminal: 'wt.exe',
  powershell: 'powershell.exe',
  cmd: 'cmd.exe',
  code: 'code',
  vscode: 'code',
  'visual studio code': 'code',
  chrome: 'chrome',
  edge: 'msedge',
  spotify: 'spotify',
  settings: 'ms-settings:',
};

const MACOS_APP_ALLOWLIST: Record<string, string> = {
  calculator: 'Calculator',
  calc: 'Calculator',
  notes: 'Notes',
  finder: 'Finder',
  files: 'Finder',
  terminal: 'Terminal',
  code: 'Visual Studio Code',
  vscode: 'Visual Studio Code',
  'visual studio code': 'Visual Studio Code',
  chrome: 'Google Chrome',
  safari: 'Safari',
  spotify: 'Spotify',
  settings: 'System Settings',
};

// -----------------------------------------------------------------------------
// Unified Cross-Platform Actions
// -----------------------------------------------------------------------------
export async function openUrlNative(rawUrl: string): Promise<Record<string, any>> {
  const safeUrl = validateHttpUrl(rawUrl);
  if (!safeUrl) {
    return { status: 'blocked', error: 'Only valid http/https URLs are permitted.' };
  }

  try {
    if (process.platform === 'win32') {
      await execFileAsync('rundll32.exe', ['url.dll,FileProtocolHandler', safeUrl], { timeout: 5000 });
    } else if (process.platform === 'darwin') {
      await execFileAsync('open', [safeUrl], { timeout: 5000 });
    } else {
      const hasXdg = await hasBinary('xdg-open');
      if (!hasXdg) {
        return {
          status: 'unsupported',
          unsupported: true,
          url: safeUrl,
          message: `Open in browser tab: ${safeUrl}`,
        };
      }
      await execFileAsync('xdg-open', [safeUrl], { timeout: 5000 });
    }
    return { status: 'success', url: safeUrl, message: `Opened ${safeUrl}` };
  } catch (err: any) {
    return { status: 'error', url: safeUrl, error: err?.message || 'Unable to open URL natively.' };
  }
}

export async function listActiveWindowsNative(): Promise<{ windows: string[]; supported: boolean }> {
  const caps = await getOsCapabilities();
  if (!caps.hardwareControls.windowManagement) {
    return { windows: ['Atlas Floating HUD'], supported: false };
  }

  try {
    if (process.platform === 'win32') {
      const out = await runPowerShell(
        'Get-Process | Where-Object {$_.MainWindowTitle -ne ""} | Select-Object -ExpandProperty MainWindowTitle'
      );
      const windows = out
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15);
      return { windows: windows.length ? windows : ['Atlas Floating HUD'], supported: true };
    }

    if (process.platform === 'darwin') {
      const out = await runAppleScript(
        'tell application "System Events" to get name of every application process whose background only is false'
      );
      const windows = out
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15);
      return { windows: windows.length ? windows : ['Atlas Floating HUD'], supported: true };
    }

    if (await hasBinary('wmctrl')) {
      const { stdout } = await execFileAsync('wmctrl', ['-l'], { timeout: 4000 });
      const windows = stdout
        .split(/\r?\n/)
        .map((line) => line.split(/\s+/).slice(3).join(' ').trim())
        .filter(Boolean)
        .slice(0, 15);
      return { windows: windows.length ? windows : ['Atlas Floating HUD'], supported: true };
    }
  } catch {
    // Graceful fallback
  }
  return { windows: ['Atlas Floating HUD'], supported: false };
}

export async function focusWindowNative(windowTitle: string): Promise<Record<string, any>> {
  const cleanTitle = sanitizeSafeName(windowTitle, 64);
  if (!cleanTitle) {
    return { status: 'error', error: 'Window title is required.' };
  }

  const caps = await getOsCapabilities();
  if (!caps.hardwareControls.windowManagement) {
    return {
      status: 'unsupported',
      unsupported: true,
      osLabel: caps.osLabel,
      message: `Window focusing is not available on ${caps.osLabel}.`,
    };
  }

  try {
    if (process.platform === 'win32') {
      const escaped = cleanTitle.replace(/'/g, "''");
      const script = `$ws = New-Object -ComObject WScript.Shell; $ok = $ws.AppActivate('${escaped}'); if ($ok) { 'OK' } else { 'NOT_FOUND' }`;
      const res = await runPowerShell(script);
      return {
        status: res.includes('OK') ? 'success' : 'error',
        message: res.includes('OK')
          ? `Focused window '${cleanTitle}'.`
          : `Could not locate window matching '${cleanTitle}'.`,
      };
    }

    if (process.platform === 'darwin') {
      const escaped = cleanTitle.replace(/"/g, '\\"');
      await runAppleScript(`tell application "${escaped}" to activate`);
      return { status: 'success', message: `Focused '${cleanTitle}' on macOS.` };
    }

    if (await hasBinary('wmctrl')) {
      await execFileAsync('wmctrl', ['-a', cleanTitle], { timeout: 4000 });
      return { status: 'success', message: `Focused '${cleanTitle}'.` };
    }
  } catch (err: any) {
    return { status: 'error', error: err?.message || `Unable to focus '${cleanTitle}'.` };
  }

  return { status: 'unsupported', unsupported: true, message: 'Window manager unavailable.' };
}

export async function setVolumeNative(valuePercent: number): Promise<Record<string, any>> {
  const pct = Math.max(0, Math.min(100, Math.round(Number(valuePercent))));
  if (!Number.isFinite(pct)) {
    return { status: 'error', error: 'Volume percentage (0-100) is required.' };
  }

  const caps = await getOsCapabilities();
  if (!caps.hardwareControls.volume) {
    return {
      status: 'unsupported',
      unsupported: true,
      osLabel: caps.osLabel,
      message: `System volume control is unavailable on ${caps.osLabel}.`,
    };
  }

  try {
    if (process.platform === 'win32') {
      // Try nircmd if installed, otherwise use PowerShell audio key/CoreAudio helper
      if (await hasBinary('nircmd.exe')) {
        const level = Math.round((pct / 100) * 65535);
        await execFileAsync('nircmd.exe', ['setsysvolume', String(level)], { timeout: 4000 });
      } else {
        const script = `
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref System.Guid iid, int dwClsCtx, System.IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object iface); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppDevice); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator {}
public class AudioVol {
  public static void SetVol(float level) {
    var enumerator = new MMDeviceEnumerator() as IMMDeviceEnumerator;
    IMMDevice dev; enumerator.GetDefaultAudioEndpoint(0, 1, out dev);
    var iid = typeof(IAudioEndpointVolume).GUID; object epv;
    dev.Activate(ref iid, 23, System.IntPtr.Zero, out epv);
    ((IAudioEndpointVolume)epv).SetMasterVolumeLevelScalar(level, System.Guid.Empty);
  }
}
"@
[AudioVol]::SetVol(${(pct / 100).toFixed(2)})
`;
        await runPowerShell(script);
      }
      return { status: 'success', action: 'set_volume', value: pct, message: `Volume set to ${pct}%.` };
    }

    if (process.platform === 'darwin') {
      await runAppleScript(`set volume output volume ${pct}`);
      return { status: 'success', action: 'set_volume', value: pct, message: `macOS volume set to ${pct}%.` };
    }

    if (await hasBinary('pactl')) {
      await execFileAsync('pactl', ['set-sink-volume', '@DEFAULT_SINK@', `${pct}%`], { timeout: 4000 });
      return { status: 'success', action: 'set_volume', value: pct, message: `Volume set to ${pct}%.` };
    }
    if (await hasBinary('amixer')) {
      await execFileAsync('amixer', ['sset', 'Master', `${pct}%`], { timeout: 4000 });
      return { status: 'success', action: 'set_volume', value: pct, message: `Volume set to ${pct}%.` };
    }
  } catch (err: any) {
    return { status: 'error', error: err?.message || 'Failed to adjust system volume.' };
  }

  return { status: 'unsupported', unsupported: true, message: 'No supported audio mixer found.' };
}

export async function setBrightnessNative(valuePercent: number): Promise<Record<string, any>> {
  const pct = Math.max(5, Math.min(100, Math.round(Number(valuePercent))));
  if (!Number.isFinite(pct)) {
    return { status: 'error', error: 'Brightness percentage (5-100) is required.' };
  }

  const caps = await getOsCapabilities();
  if (!caps.hardwareControls.brightness) {
    return {
      status: 'unsupported',
      unsupported: true,
      osLabel: caps.osLabel,
      message: `Display brightness control is unavailable on ${caps.osLabel}.`,
    };
  }

  try {
    if (process.platform === 'win32') {
      const script = `(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, ${pct})`;
      await runPowerShell(script);
      return { status: 'success', action: 'set_brightness', value: pct, message: `Brightness set to ${pct}%.` };
    }

    if (process.platform === 'darwin' && (await hasBinary('brightness'))) {
      await execFileAsync('brightness', [(pct / 100).toFixed(2)], { timeout: 4000 });
      return { status: 'success', action: 'set_brightness', value: pct, message: `macOS brightness set to ${pct}%.` };
    }

    if (await hasBinary('brightnessctl')) {
      await execFileAsync('brightnessctl', ['set', `${pct}%`], { timeout: 4000 });
      return { status: 'success', action: 'set_brightness', value: pct, message: `Brightness set to ${pct}%.` };
    }
  } catch (err: any) {
    return { status: 'error', error: err?.message || 'Unable to set display brightness.' };
  }

  return { status: 'unsupported', unsupported: true, message: 'Display brightness API not available.' };
}

export async function mediaControlNative(action: string): Promise<Record<string, any>> {
  const act = String(action || 'play_pause').toLowerCase();
  if (act === 'volume_up') return setVolumeNative(75);
  if (act === 'volume_down') return setVolumeNative(35);
  if (act === 'mute') return setVolumeNative(0);

  const caps = await getOsCapabilities();
  if (!caps.hardwareControls.mediaKeys) {
    return {
      status: 'unsupported',
      unsupported: true,
      osLabel: caps.osLabel,
      message: `Hardware media key simulation (${act}) is unavailable on ${caps.osLabel}.`,
    };
  }

  try {
    if (process.platform === 'win32') {
      const vkMap: Record<string, number> = {
        play_pause: 0xb3,
        next: 0xb0,
        previous: 0xb1,
      };
      const vk = vkMap[act] || 0xb3;
      const script = `
Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public class K { [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, int dwExtraInfo); }'
[K]::keybd_event(${vk}, 0, 0, 0)
[K]::keybd_event(${vk}, 0, 2, 0)
`;
      await runPowerShell(script);
      return { status: 'success', action: act, message: `Dispatched Windows media key '${act}'.` };
    }

    if (process.platform === 'darwin') {
      const appleAction =
        act === 'next' ? 'next track' : act === 'previous' ? 'previous track' : 'playpause';
      await runAppleScript(
        `if application "Spotify" is running then tell application "Spotify" to ${appleAction} else tell application "Music" to ${appleAction}`
      );
      return { status: 'success', action: act, message: `Dispatched macOS media control '${act}'.` };
    }

    if (await hasBinary('playerctl')) {
      const cmd = act === 'next' ? 'next' : act === 'previous' ? 'previous' : 'play-pause';
      await execFileAsync('playerctl', [cmd], { timeout: 4000 });
      return { status: 'success', action: act, message: `Dispatched media control '${act}'.` };
    }
  } catch (err: any) {
    return { status: 'error', action: act, error: err?.message || 'Media control failed.' };
  }

  return { status: 'unsupported', unsupported: true, message: 'Media key handler unavailable.' };
}

export async function launchAppNative(rawTarget: string): Promise<Record<string, any>> {
  const target = String(rawTarget || '').trim();
  if (!target) return { status: 'error', error: 'Application or URL target required.' };

  if (/^https?:\/\//i.test(target)) {
    return openUrlNative(target);
  }

  const cleanLower = target.toLowerCase();
  const safeName = sanitizeSafeName(target, 64);
  if (!safeName) {
    return { status: 'blocked', error: 'Invalid application identifier.' };
  }

  try {
    if (process.platform === 'win32') {
      const mapped = WINDOWS_APP_ALLOWLIST[cleanLower];
      if (!mapped) {
        return {
          status: 'blocked',
          error: `Application '${safeName}' is not in the Windows launch allowlist.`,
        };
      }
      await execFileAsync('cmd.exe', ['/c', 'start', '', mapped], { timeout: 5000 });
      return { status: 'success', target: mapped, message: `Launched ${mapped} on Windows.` };
    }

    if (process.platform === 'darwin') {
      const mapped = MACOS_APP_ALLOWLIST[cleanLower] || safeName;
      await execFileAsync('open', ['-a', mapped], { timeout: 5000 });
      return { status: 'success', target: mapped, message: `Launched ${mapped} on macOS.` };
    }

    if (await hasBinary('xdg-open')) {
      // On Linux/ChromeOS, only open known safe desktop executables or fall back cleanly
      const linuxAllow: Record<string, string> = {
        files: os.homedir(),
        downloads: path.join(os.homedir(), 'Downloads'),
        code: 'code',
        terminal: 'x-terminal-emulator',
      };
      const mapped = linuxAllow[cleanLower];
      if (!mapped) {
        return {
          status: 'unsupported',
          unsupported: true,
          message: `Direct desktop launch for '${safeName}' is restricted in Linux/Chromebook mode.`,
        };
      }
      await execFileAsync('xdg-open', [mapped], { timeout: 5000 });
      return { status: 'success', target: mapped, message: `Opened ${mapped}.` };
    }
  } catch (err: any) {
    return { status: 'error', error: err?.message || `Failed to launch ${safeName}.` };
  }

  return {
    status: 'unsupported',
    unsupported: true,
    message: `App launching is unavailable in this environment for '${safeName}'.`,
  };
}

export async function executeOsControl(actionRaw: string, params: Record<string, any> = {}): Promise<Record<string, any>> {
  const action = String(actionRaw || '').toLowerCase();
  const caps = await getOsCapabilities();

  switch (action) {
    case 'get_volume':
      return {
        status: caps.hardwareControls.volume ? 'success' : 'unsupported',
        supported: caps.hardwareControls.volume,
        osLabel: caps.osLabel,
      };

    case 'set_volume':
      return setVolumeNative(Number(params.value ?? 50));

    case 'get_brightness':
      return {
        status: caps.hardwareControls.brightness ? 'success' : 'unsupported',
        supported: caps.hardwareControls.brightness,
        osLabel: caps.osLabel,
      };

    case 'set_brightness':
      return setBrightnessNative(Number(params.value ?? 70));

    case 'launch_app':
    case 'open_app':
      return launchAppNative(String(params.target || params.app_target || ''));

    case 'focus_app':
      return focusWindowNative(String(params.target || ''));

    case 'minimize_app': {
      if (!caps.hardwareControls.windowManagement) {
        return { status: 'unsupported', unsupported: true, message: `Window minimize unavailable on ${caps.osLabel}.` };
      }
      if (process.platform === 'win32') {
        await runPowerShell('(New-Object -ComObject Shell.Application).MinimizeAll()');
        return { status: 'success', action, message: 'Minimized windows on Windows.' };
      }
      if (process.platform === 'darwin') {
        await runAppleScript('tell application "System Events" to set visible of every process whose visible is true to false');
        return { status: 'success', action, message: 'Minimized windows on macOS.' };
      }
      return { status: 'unsupported', unsupported: true, message: `Window minimize unavailable on ${caps.osLabel}.` };
    }

    case 'snap_left':
    case 'snap_right': {
      if (process.platform === 'win32') {
        const keyCode = action === 'snap_left' ? 0x25 : 0x27;
        const script = `
Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public class W { [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, int dwExtraInfo); }'
[W]::keybd_event(0x5B, 0, 0, 0); [W]::keybd_event(${keyCode}, 0, 0, 0)
[W]::keybd_event(${keyCode}, 0, 2, 0); [W]::keybd_event(0x5B, 0, 2, 0)
`;
        await runPowerShell(script);
        return { status: 'success', action, message: `Snapped active window (${action}).` };
      }
      return { status: 'unsupported', unsupported: true, message: `Window snapping unavailable on ${caps.osLabel}.` };
    }

    case 'close_app': {
      const target = sanitizeSafeName(String(params.target || ''), 48);
      if (!target) return { status: 'error', error: 'Target application required.' };
      if (!caps.hardwareControls.windowManagement) {
        return { status: 'unsupported', unsupported: true, message: `Closing apps unavailable on ${caps.osLabel}.` };
      }
      if (process.platform === 'darwin') {
        const escaped = target.replace(/"/g, '\\"');
        await runAppleScript(`tell application "${escaped}" to quit`);
        return { status: 'success', action, target, message: `Quit ${target} on macOS.` };
      }
      if (process.platform === 'win32') {
        await execFileAsync('taskkill.exe', ['/IM', target.endsWith('.exe') ? target : `${target}.exe`], { timeout: 4000 });
        return { status: 'success', action, target, message: `Requested close for ${target}.` };
      }
      return { status: 'unsupported', unsupported: true, message: `App close unavailable on ${caps.osLabel}.` };
    }

    case 'lock_pc':
    case 'lock_screen': {
      if (!caps.hardwareControls.powerControl) {
        return { status: 'unsupported', unsupported: true, message: `Screen lock is handled by ${caps.osLabel} OS shortcuts.` };
      }
      if (process.platform === 'win32') {
        await execFileAsync('rundll32.exe', ['user32.dll,LockWorkStation'], { timeout: 4000 });
        return { status: 'success', action, message: 'Workstation locked.' };
      }
      if (process.platform === 'darwin') {
        await execFileAsync('pmset', ['displaysleepnow'], { timeout: 4000 });
        return { status: 'success', action, message: 'macOS display locked/sleeping.' };
      }
      return { status: 'unsupported', unsupported: true, message: `Lock unavailable on ${caps.osLabel}.` };
    }

    case 'sleep_pc':
    case 'sleep': {
      if (!caps.hardwareControls.powerControl) {
        return { status: 'unsupported', unsupported: true, message: `Sleep is unavailable on ${caps.osLabel}.` };
      }
      if (process.platform === 'win32') {
        await execFileAsync('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0'], { timeout: 4000 });
        return { status: 'success', action, message: 'Workstation entering sleep.' };
      }
      if (process.platform === 'darwin') {
        await execFileAsync('pmset', ['sleepnow'], { timeout: 4000 });
        return { status: 'success', action, message: 'macOS entering sleep.' };
      }
      return { status: 'unsupported', unsupported: true, message: `Sleep unavailable on ${caps.osLabel}.` };
    }

    case 'open_url':
      return openUrlNative(String(params.target || params.url || ''));

    case 'create_folder': {
      const targetPath = resolveConfinedPath(String(params.dest_path || params.target || ''), 'Downloads');
      if (!targetPath) {
        return { status: 'blocked', error: 'Folder creation is confined to Desktop, Documents, or Downloads.' };
      }
      const existed = fs.existsSync(targetPath);
      fs.mkdirSync(targetPath, { recursive: true });
      if (!existed) {
        recordUndo({ kind: 'create_folder', description: `Create folder ${path.basename(targetPath)}`, items: [], folder: targetPath });
      }
      return { status: 'success', action, path: targetPath, message: `Created folder at ${targetPath}. Say undo to remove it while it is empty.` };
    }

    case 'move_file': {
      const src = resolveConfinedPath(String(params.source_path || ''), 'Downloads');
      const dst = resolveConfinedPath(String(params.dest_path || ''), 'Downloads');
      if (!src || !dst) {
        return { status: 'blocked', error: 'File moves are confined to Desktop, Documents, or Downloads.' };
      }
      if (!fs.existsSync(src)) {
        return { status: 'error', error: 'Source file not found.' };
      }
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.renameSync(src, dst);
      pushRollback({ type: 'move', description: `Move ${path.basename(src)}`, items: [{ from: src, to: dst }] });
      return { status: 'success', action, from: src, to: dst, message: `Moved ${path.basename(src)}.` };
    }

    case 'delete_file': {
      const target = resolveConfinedPath(String(params.source_path || params.target || ''), 'Downloads');
      if (!target) {
        return { status: 'blocked', error: 'File deletion is confined to Desktop, Documents, or Downloads.' };
      }
      if (!fs.existsSync(target)) {
        return { status: 'error', error: 'Target file not found.' };
      }
      const trashPath = path.join(getAtlasTrashDir(), `${Date.now()}_${path.basename(target)}`);
      fs.renameSync(target, trashPath);
      pushRollback({ type: 'trash', description: `Delete ${path.basename(target)}`, items: [{ from: target, to: trashPath }] });
      return {
        status: 'success',
        action,
        trashedTo: trashPath,
        message: `Moved ${path.basename(target)} to reversible Atlas Trash.`,
      };
    }

    case 'search_files': {
      const query = String(params.target || '').toLowerCase().trim();
      const baseDir = path.join(os.homedir(), 'Downloads');
      if (!fs.existsSync(baseDir)) {
        return { status: 'success', matches: [], message: 'Downloads directory is empty or not created yet.' };
      }
      const matches = fs
        .readdirSync(baseDir)
        .filter((f) => !f.startsWith('.') && (!query || f.toLowerCase().includes(query)))
        .slice(0, 25);
      return { status: 'success', directory: baseDir, matches };
    }

    case 'organize_downloads': {
      const downloadsDir = path.resolve(os.homedir(), 'Downloads');
      if (!fs.existsSync(downloadsDir)) {
        fs.mkdirSync(downloadsDir, { recursive: true });
        return { status: 'success', movedCount: 0, message: 'Initialized Downloads directory (0 files to sort).' };
      }
      const entries = fs.readdirSync(downloadsDir, { withFileTypes: true });
      const movedItems: Array<{ from: string; to: string }> = [];

      for (const entry of entries) {
        if (!entry.isFile() || entry.name.startsWith('.')) continue;
        const ext = path.extname(entry.name);
        const category = categorizeExtension(ext);
        const catDir = path.join(downloadsDir, category);
        fs.mkdirSync(catDir, { recursive: true });
        const fromPath = path.join(downloadsDir, entry.name);
        let toPath = path.join(catDir, entry.name);
        if (fs.existsSync(toPath)) {
          const base = path.basename(entry.name, ext);
          toPath = path.join(catDir, `${base}_${Date.now()}${ext}`);
        }
        fs.renameSync(fromPath, toPath);
        movedItems.push({ from: fromPath, to: toPath });
      }

      if (movedItems.length > 0) {
        pushRollback({
          type: 'organize',
          description: `Organized ${movedItems.length} file(s) in Downloads`,
          items: movedItems,
        });
      }

      return {
        status: 'success',
        action,
        directory: downloadsDir,
        movedCount: movedItems.length,
        message:
          movedItems.length > 0
            ? `Organized ${movedItems.length} file(s) inside ${downloadsDir} by category.`
            : `Downloads folder (${downloadsDir}) is already clean.`,
      };
    }

    default:
      return {
        status: 'unsupported',
        unsupported: true,
        osLabel: caps.osLabel,
        message: `Action '${action}' is not supported natively on ${caps.osLabel}.`,
      };
  }
}

export function undoLastOsAction(): Record<string, any> {
  const entry = rollbackStack.pop();
  if (!entry) {
    return { status: 'empty', message: 'No reversible OS file actions on rollback stack.' };
  }

  let restored = 0;
  for (const item of [...entry.items].reverse()) {
    try {
      if (fs.existsSync(item.to)) {
        fs.mkdirSync(path.dirname(item.from), { recursive: true });
        fs.renameSync(item.to, item.from);
        restored += 1;
      }
    } catch {
      // Continue restoring remaining items
    }
  }

  return {
    status: 'success',
    reverted: entry.description,
    restoredCount: restored,
    rollbackCount: rollbackStack.length,
    message: `Reverted "${entry.description}" (${restored} item(s) restored).`,
  };
}
