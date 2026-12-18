import type {
  AtlasPermissions,
  PermissionKey,
  SystemSpecs,
} from '../types';

export interface AtlasDesktopAPI {
  isDesktop?: boolean;
  platform?: string;
  openApp?: (appName: string) => Promise<any>;
  manageFiles?: (action: string, targetPath: string, destination?: string) => Promise<any>;
  setSystemSetting?: (setting: string, value: string | number | boolean) => Promise<any>;
  runShellCommand?: (command: string) => Promise<any>;
  getSystemStats?: () => Promise<any>;
  executeTool?: (toolName: string, args: Record<string, any>) => Promise<any>;
}

declare global {
  interface Window {
    atlasDesktop?: AtlasDesktopAPI;
  }
}

export interface BridgeExecutionResponse {
  status: 'success' | 'simulated' | 'blocked' | 'denied' | 'error';
  source: 'desktop_bridge' | 'browser_simulation';
  message: string;
  data?: any;
  stdout?: string;
  stderr?: string;
  exit_code?: number;
  simulated?: boolean;
}

export interface SafetyEvaluation {
  requiresConfirmation: boolean;
  severity: 'medium' | 'high';
  reason: string;
  permissionKey?: PermissionKey;
  commandPreview: string;
}

export function hasNativeDesktopBridge(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.atlasDesktop);
}

export function getBridgeModeLabel(): 'Desktop Native Bridge' | 'Browser Preview (Simulated)' {
  return hasNativeDesktopBridge() ? 'Desktop Native Bridge' : 'Browser Preview (Simulated)';
}

export function getPermissionForTool(
  toolName: string,
  args: Record<string, any> = {}
): PermissionKey | undefined {
  switch (toolName) {
    case 'open_app':
    case 'open_application':
    case 'focus_window':
    case 'get_active_windows':
      return 'apps';
    case 'manage_files':
    case 'undo_last_action':
      return 'files';
    case 'set_system_setting':
    case 'media_control':
      return 'systemSettings';
    case 'run_shell_command':
    case 'run_terminal_command':
    case 'kill_process':
      return 'terminal';
    case 'take_screenshot':
    case 'analyze_screen_content':
      return 'screenCapture';
    case 'os_control': {
      const act = String(args.action || '').toLowerCase();
      if (/launch|focus|minimize|snap|close/.test(act)) return 'apps';
      if (/file|folder|download|delete|move|search/.test(act)) return 'files';
      if (/volume|brightness|wifi|bluetooth|lock|sleep/.test(act)) return 'systemSettings';
      return undefined;
    }
    default:
      return undefined;
  }
}

export function isToolAllowedByPermissions(
  toolName: string,
  args: Record<string, any>,
  permissions: AtlasPermissions
): { allowed: boolean; missingKey?: PermissionKey } {
  const key = getPermissionForTool(toolName, args);
  if (!key) return { allowed: true };
  return {
    allowed: Boolean(permissions[key]),
    missingKey: permissions[key] ? undefined : key,
  };
}

export function evaluateActionSafety(
  toolName: string,
  args: Record<string, any> = {},
  safeMode = true
): SafetyEvaluation {
  const permissionKey = getPermissionForTool(toolName, args);

  if (toolName === 'run_shell_command' || toolName === 'run_terminal_command') {
    const cmd = String(args.command || '').trim();
    const isHigh = /\b(rm|rmdir|del|erase|format|diskpart|mkfs|shutdown|reboot|kill|taskkill|sudo|chmod|chown|reg\s+delete|powershell)\b/i.test(
      cmd
    );
    return {
      requiresConfirmation: safeMode || isHigh,
      severity: isHigh ? 'high' : 'medium',
      reason: isHigh
        ? 'This shell command can modify or delete system data and requires your approval.'
        : 'Safe Mode is enabled: confirm before executing shell commands.',
      permissionKey: 'terminal',
      commandPreview: cmd || `${toolName}()`,
    };
  }

  if (toolName === 'manage_files') {
    const action = String(args.action || '').toLowerCase();
    const targetPath = String(args.path || args.source_path || '');
    const dest = args.destination || args.dest_path ? ` -> ${args.destination || args.dest_path}` : '';
    const isDestructive = ['delete', 'remove', 'rm', 'trash', 'overwrite'].includes(action);
    return {
      requiresConfirmation: isDestructive,
      severity: isDestructive ? 'high' : 'medium',
      reason: isDestructive
        ? `Atlas wants to ${action} a file or folder. Approve only if you recognize the path.`
        : `File operation: ${action}`,
      permissionKey: 'files',
      commandPreview: `manage_files(${action}, "${targetPath}"${dest})`,
    };
  }

  if (toolName === 'kill_process') {
    return {
      requiresConfirmation: true,
      severity: 'high',
      reason: `Atlas wants to terminate process PID ${args.pid ?? 'unknown'}.`,
      permissionKey: 'terminal',
      commandPreview: `kill_process(pid=${args.pid ?? '?'})`,
    };
  }

  if (toolName === 'os_control') {
    const action = String(args.action || '').toLowerCase();
    if (['delete_file', 'close_app', 'lock_pc', 'sleep_pc'].includes(action)) {
      return {
        requiresConfirmation: true,
        severity: action === 'delete_file' ? 'high' : 'medium',
        reason: `Safe Mode requires approval before performing '${action}'.`,
        permissionKey,
        commandPreview: `os_control(${action}, ${JSON.stringify(args.target || args.source_path || '')})`,
      };
    }
  }

  return {
    requiresConfirmation: false,
    severity: 'medium',
    reason: '',
    permissionKey,
    commandPreview: `${toolName}(${JSON.stringify(args)})`,
  };
}

function buildSimulatedStats(): SystemSpecs {
  const cpu = Math.round(14 + Math.random() * 18);
  const ramUsed = Number((6.4 + Math.random() * 2.2).toFixed(1));
  const ramTotal = 16;
  return {
    os: 'Browser Preview Sandbox',
    processor: 'Simulated Multi-Core CPU (8 Logical)',
    cpu: {
      usage_percent: cpu,
      cores_logical: 8,
      cores_physical: 4,
      frequency_mhz: 3200,
    },
    memory: {
      total_gb: ramTotal,
      used_gb: ramUsed,
      usage_percent: Math.round((ramUsed / ramTotal) * 100),
    },
    disk: {
      mount: '/',
      total_gb: 512,
      free_gb: 318.4,
      usage_percent: 37.8,
    },
    battery: {
      present: true,
      percent: 84,
      power_plugged: true,
    },
    network: {
      iface: 'wlan0',
      rx_kbps: Number((124 + Math.random() * 80).toFixed(1)),
      tx_kbps: Number((38 + Math.random() * 24).toFixed(1)),
      active_connections: 18,
    },
    boot_time: new Date(Date.now() - 1000 * 60 * 142).toISOString().replace('T', ' ').slice(0, 19),
  };
}

function simulateShellCommand(command: string): BridgeExecutionResponse {
  const cmd = command.trim();
  const lower = cmd.toLowerCase();
  if (/^whoami/.test(lower)) {
    return {
      status: 'simulated',
      source: 'browser_simulation',
      simulated: true,
      stdout: 'atlas-preview\\operator',
      exit_code: 0,
      message: 'Simulated shell output (connect Electron/Tauri desktop bridge for live execution).',
    };
  }
  if (/^(ls|dir)/.test(lower)) {
    return {
      status: 'simulated',
      source: 'browser_simulation',
      simulated: true,
      stdout: 'Desktop/   Documents/   Downloads/   Projects/   notes.md',
      exit_code: 0,
      message: 'Simulated directory listing.',
    };
  }
  if (/^(pwd|cd)$/.test(lower)) {
    return {
      status: 'simulated',
      source: 'browser_simulation',
      simulated: true,
      stdout: '/Users/operator/Atlas',
      exit_code: 0,
      message: 'Simulated working directory.',
    };
  }
  if (/^uptime/.test(lower)) {
    return {
      status: 'simulated',
      source: 'browser_simulation',
      simulated: true,
      stdout: 'up 2 hours, 22 minutes, load average: 0.42, 0.51, 0.48',
      exit_code: 0,
      message: 'Simulated uptime check.',
    };
  }
  return {
    status: 'simulated',
    source: 'browser_simulation',
    simulated: true,
    stdout: `[Preview Simulation] Would execute: ${cmd}\nConnect the Atlas Desktop app (window.atlasDesktop) to run real commands on your laptop.`,
    exit_code: 0,
    message: `Simulated execution for "${cmd}".`,
  };
}

export const desktopBridge = {
  isNative: hasNativeDesktopBridge,

  async openApp(appName: string): Promise<BridgeExecutionResponse> {
    const cleanName = String(appName || '').trim();
    if (!cleanName) {
      return { status: 'error', source: 'browser_simulation', message: 'Application name is required.' };
    }
    if (hasNativeDesktopBridge() && window.atlasDesktop?.openApp) {
      try {
        const res = await window.atlasDesktop.openApp(cleanName);
        return {
          status: res?.status === 'error' ? 'error' : 'success',
          source: 'desktop_bridge',
          message: res?.message || `Launched ${cleanName}.`,
          data: res,
        };
      } catch (err: any) {
        return {
          status: 'error',
          source: 'desktop_bridge',
          message: err?.message || `Failed to launch ${cleanName}.`,
        };
      }
    }
    return {
      status: 'simulated',
      source: 'browser_simulation',
      simulated: true,
      message: `[Preview Simulation] Launched "${cleanName}" on desktop bridge.`,
      data: { app_name: cleanName, simulated: true },
    };
  },

  async manageFiles(
    action: string,
    targetPath: string,
    destination?: string
  ): Promise<BridgeExecutionResponse> {
    if (hasNativeDesktopBridge() && window.atlasDesktop?.manageFiles) {
      try {
        const res = await window.atlasDesktop.manageFiles(action, targetPath, destination);
        return {
          status: res?.status === 'error' ? 'error' : 'success',
          source: 'desktop_bridge',
          message: res?.message || `File action '${action}' completed.`,
          data: res,
        };
      } catch (err: any) {
        return {
          status: 'error',
          source: 'desktop_bridge',
          message: err?.message || `File action '${action}' failed.`,
        };
      }
    }
    return {
      status: 'simulated',
      source: 'browser_simulation',
      simulated: true,
      message: `[Preview Simulation] ${action} "${targetPath}"${destination ? ` → "${destination}"` : ''} completed safely.`,
      data: { action, path: targetPath, destination: destination || null, simulated: true },
    };
  },

  async setSystemSetting(
    setting: string,
    value: string | number | boolean
  ): Promise<BridgeExecutionResponse> {
    if (hasNativeDesktopBridge() && window.atlasDesktop?.setSystemSetting) {
      try {
        const res = await window.atlasDesktop.setSystemSetting(setting, value);
        return {
          status: res?.status === 'error' ? 'error' : 'success',
          source: 'desktop_bridge',
          message: res?.message || `Updated ${setting} to ${String(value)}.`,
          data: res,
        };
      } catch (err: any) {
        return {
          status: 'error',
          source: 'desktop_bridge',
          message: err?.message || `Failed to update ${setting}.`,
        };
      }
    }
    return {
      status: 'simulated',
      source: 'browser_simulation',
      simulated: true,
      message: `[Preview Simulation] Set ${setting} to ${String(value)}.`,
      data: { setting, value, simulated: true },
    };
  },

  async runShellCommand(command: string): Promise<BridgeExecutionResponse> {
    if (hasNativeDesktopBridge() && window.atlasDesktop?.runShellCommand) {
      try {
        const res = await window.atlasDesktop.runShellCommand(command);
        return {
          status: res?.status === 'blocked' ? 'blocked' : res?.status === 'error' ? 'error' : 'success',
          source: 'desktop_bridge',
          message: res?.message || `Command finished with exit code ${res?.exit_code ?? 0}.`,
          stdout: res?.stdout,
          stderr: res?.stderr,
          exit_code: res?.exit_code ?? 0,
          data: res,
        };
      } catch (err: any) {
        return {
          status: 'error',
          source: 'desktop_bridge',
          message: err?.message || 'Desktop shell command failed.',
        };
      }
    }
    return simulateShellCommand(command);
  },

  async getSystemStats(): Promise<BridgeExecutionResponse> {
    if (hasNativeDesktopBridge() && window.atlasDesktop?.getSystemStats) {
      try {
        const res = await window.atlasDesktop.getSystemStats();
        return {
          status: 'success',
          source: 'desktop_bridge',
          message: 'Collected live desktop telemetry.',
          data: res,
        };
      } catch (err: any) {
        return {
          status: 'error',
          source: 'desktop_bridge',
          message: err?.message || 'Unable to read native system stats.',
        };
      }
    }
    const stats = buildSimulatedStats();
    return {
      status: 'simulated',
      source: 'browser_simulation',
      simulated: true,
      message: `Preview telemetry: CPU ${stats.cpu.usage_percent}%, RAM ${stats.memory.usage_percent}%.`,
      data: stats,
    };
  },

  async executeTool(
    toolName: string,
    args: Record<string, any> = {}
  ): Promise<BridgeExecutionResponse> {
    switch (toolName) {
      case 'open_app':
      case 'open_application':
        return this.openApp(args.app_name || args.app_target || args.target || '');
      case 'manage_files':
        return this.manageFiles(
          args.action || 'list',
          args.path || args.source_path || '~/Downloads',
          args.destination || args.dest_path
        );
      case 'set_system_setting':
        return this.setSystemSetting(args.setting || 'volume', args.value ?? 50);
      case 'run_shell_command':
      case 'run_terminal_command':
        return this.runShellCommand(args.command || '');
      case 'get_system_stats':
      case 'get_system_specs':
        return this.getSystemStats();
      default:
        if (hasNativeDesktopBridge() && window.atlasDesktop?.executeTool) {
          const res = await window.atlasDesktop.executeTool(toolName, args);
          return {
            status: res?.status === 'error' ? 'error' : 'success',
            source: 'desktop_bridge',
            message: res?.message || `Executed ${toolName}.`,
            data: res,
          };
        }
        return {
          status: 'simulated',
          source: 'browser_simulation',
          simulated: true,
          message: `[Preview Simulation] Executed ${toolName}.`,
          data: { toolName, args, simulated: true },
        };
    }
  },
};
