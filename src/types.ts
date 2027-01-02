export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  commanderTitle?: 'Sir' | 'Madam';
  toolCalls?: ToolExecutionResult[];
  modelUsed?: string;
  isAudioPlaying?: boolean;
  visionSnapshot?: string;
  chainedSteps?: number;
  isProactiveAlert?: boolean;
}

export interface ToolExecutionResult {
  name: string;
  args: any;
  result: any;
  step?: number;
}

export interface ProcessInfo {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
}

export interface SystemSpecs {
  os: string;
  processor: string;
  cpu: {
    usage_percent: number;
    cores_logical: number;
    cores_physical: number;
    frequency_mhz: number | string;
    temperature?: number | null;
  };
  memory: {
    total_gb: number;
    used_gb: number;
    usage_percent: number;
  };
  gpu?: {
    model: string;
    vram_mb: number;
    utilization_percent?: number | null;
  };
  disk: {
    mount: string;
    total_gb: number;
    free_gb: number;
    usage_percent: number;
  };
  battery: {
    present: boolean;
    percent: number;
    power_plugged: boolean;
  };
  network?: {
    iface: string;
    rx_kbps: number;
    tx_kbps: number;
    active_connections: number;
  };
  top_processes?: ProcessInfo[];
  uptime_seconds?: number;
  boot_time: string;
}

export interface WeatherData {
  city: string;
  country?: string;
  temp: number;
  feels_like: number;
  condition: string;
  description?: string;
  humidity: number;
  wind_speed: number;
  forecast?: Array<{
    day: string;
    temp: number;
    condition: string;
  }>;
}

export interface ProactiveAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'cpu' | 'memory' | 'battery' | 'disk' | 'downloads' | 'network' | 'vision';
  title: string;
  message: string;
  timestamp: string;
  acknowledged?: boolean;
}

export interface OsHardwareControls {
  volume: boolean;
  brightness: boolean;
  powerControl: boolean;
  windowManagement: boolean;
  appLaunch: boolean;
  fileOrganization: boolean;
  mediaKeys: boolean;
  browserLaunch: boolean;
}

export interface OsCapabilities {
  platform: 'win32' | 'darwin' | 'linux' | string;
  osLabel: string;
  isChromebook: boolean;
  isWebOnly: boolean;
  shellName: 'PowerShell' | 'zsh' | 'bash' | string;
  hardwareControls: OsHardwareControls;
  availableTools: string[];
  downloadsDir: string;
  volumePercent?: number | null;
  brightnessPercent?: number | null;
}

export interface AgentBridgeStatus {
  connected: boolean;
  wsConnected?: boolean;
  url: string;
  platform?: string;
  osLabel?: string;
  isChromebook?: boolean;
  capabilities?: string[];
  osCapabilities?: OsCapabilities;
  rollbackCount?: number;
  lastChecked: string;
}

export interface BridgeHandshakePayload {
  type: 'handshake';
  version: string;
  platform: string;
  osLabel: string;
  isChromebook: boolean;
  capabilities: string[];
  osCapabilities: OsCapabilities;
  rollbackCount: number;
  openWindows: string[];
  timestamp: string;
}

export type AtlasModelId = 'openai' | 'cloud' | 'openrouter' | 'anthropic' | 'ollama' | 'local';

export interface MemoryPreferences {
  commanderTitle: 'Sir' | 'Madam';
  atlasModel?: AtlasModelId;
  autoLearningEnabled?: boolean;
  watchThresholds: {
    cpu: number;
    memory: number;
    battery: number;
  };
}

export type LearningCategory = 'preference' | 'habit' | 'workflow' | 'fact' | 'correction';

export interface LearnedFact {
  id: string;
  category: LearningCategory;
  content: string;
  confidence: number;
  reinforcementCount: number;
  source: 'auto' | 'daily_reflection' | 'user';
  learnedAt: string;
  lastReinforcedAt: string;
}

export interface DailyReflection {
  date: string;
  summary: string;
  keyLearnings: string[];
  topTopics: string[];
  interactionCount: number;
  synthesizedAt: string;
}

export interface LearningStats {
  totalLearnedFacts: number;
  streakDays: number;
  lastLearnedDate: string | null;
  lastConsolidatedAt: string | null;
}

export interface MemoryState {
  preferences: MemoryPreferences;
  projectContext: Array<{
    id: string;
    note: string;
    createdAt: string;
  }>;
  directives: Array<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
    commanderTitle?: 'Sir' | 'Madam';
    tools?: string[];
  }>;
  diagnostics: Array<{
    id: string;
    timestamp: string;
    summary: string;
    cpu: number;
    memory: number;
  }>;
  learnedFacts: LearnedFact[];
  dailyReflections: DailyReflection[];
  learningStats: LearningStats;
}

export interface PredictiveIntent {
  id: string;
  headline: string;
  rationale: string;
  suggestedDirective: string;
  suggestedProtocol?: string;
  confidence: number;
  category: 'briefing' | 'workflow' | 'optimization' | 'communications' | 'focus';
  timeContext: string;
  generatedAt: string;
}

export interface SynthesizedSkill {
  name: string;
  description: string;
  filePath: string;
  createdAt: string;
  astVerified: boolean;
  lastRunAt?: string;
}

export interface SubAgentStatus {
  orchestrator: 'active' | 'standby';
  sentinel: 'active' | 'alert' | 'standby';
  executor: 'active' | 'standby';
  activeLabel?: string;
}

// ---------------------------------------------------------------------------
// Multi-User Authentication (Supabase-Ready)
// ---------------------------------------------------------------------------
export interface AtlasUserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  provider: 'google' | 'local';
  createdAt: string;
  lastSignInAt: string;
}

export interface AuthSession {
  user: AtlasUserProfile;
  accessToken: string;
  expiresAt: number;
}

// ---------------------------------------------------------------------------
// Desktop Bridge, Permissions & Safety Gate
// ---------------------------------------------------------------------------
export type PermissionKey =
  | 'apps'
  | 'files'
  | 'systemSettings'
  | 'terminal'
  | 'screenCapture';

export type AtlasPermissions = Record<PermissionKey, boolean>;

export const DEFAULT_PERMISSIONS: AtlasPermissions = {
  apps: true,
  files: true,
  systemSettings: true,
  terminal: false,
  screenCapture: true,
};

export interface PendingConfirmationAction {
  id: string;
  toolName: string;
  args: Record<string, any>;
  reason: string;
  severity: 'medium' | 'high';
  permissionKey?: PermissionKey;
  commandPreview: string;
  requestedAt: string;
}

export interface ExecutionLogEntry {
  id: string;
  timestamp: string;
  toolName: string;
  args: Record<string, any>;
  status: 'running' | 'success' | 'simulated' | 'blocked' | 'denied' | 'error' | 'awaiting_approval';
  source: 'desktop_bridge' | 'browser_simulation' | 'server_tool' | 'safety_gate';
  durationMs?: number;
  summary: string;
  output?: any;
}
