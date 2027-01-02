// Bring your own key settings.
//
// Atlas works instantly with no key. If a user wants full AI answers, they
// paste their own provider key in Settings. It is stored only in this
// browser, in local storage on their own device. It is sent only with
// their own chat, test, and voice requests so Atlas can call the provider
// they chose. It is never committed, never synced to cloud settings, and
// Atlas servers do not store or log it. Remove it any time in Settings.

export type ProviderChoice = 'local' | 'cloud' | 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'groq' | 'ollama';

export interface ProviderSettings {
  provider: ProviderChoice;
  apiKey: string;
  model: string;
  baseUrl: string;
  cloudUrl: string;
  accessCode: string;
}

export interface ProviderRequestSettings extends ProviderSettings {
  authToken?: string;
}

export const PROVIDER_OPTIONS: Array<{
  id: ProviderChoice;
  label: string;
  defaultModel: string;
  needsKey: boolean;
  keyHint: string;
  voiceNote: string;
}> = [
  { id: 'local', label: 'Local mode, no key, works now', defaultModel: '', needsKey: false, keyHint: '', voiceNote: 'Voice uses your browser speech. Everything local works now.' },
  { id: 'cloud', label: 'Atlas Cloud, sign in, no key (recommended)', defaultModel: '', needsKey: false, keyHint: '', voiceNote: 'Sign in and Atlas Cloud handles the AI. No key to paste, nothing to set up.' },
  { id: 'ollama', label: 'Ollama, on this computer, no key', defaultModel: 'llama3.1', needsKey: false, keyHint: '', voiceNote: 'Voice uses your browser speech. Answers stay on your computer.' },
  { id: 'gemini', label: 'Advanced: your own Google Gemini key', defaultModel: 'gemini-2.5-flash', needsKey: true, keyHint: 'Paste your Gemini API key', voiceNote: 'Provider voice when your key is present. Browser voice otherwise.' },
  { id: 'openai', label: 'Advanced: your own OpenAI key', defaultModel: 'gpt-4o-mini', needsKey: true, keyHint: 'Paste your OpenAI API key', voiceNote: 'Provider voice when your key is present. Browser voice otherwise.' },
  { id: 'anthropic', label: 'Advanced: your own Anthropic Claude key', defaultModel: 'claude-3-5-sonnet-latest', needsKey: true, keyHint: 'Paste your Anthropic API key', voiceNote: 'Voice uses your browser speech. Claude powers the answers.' },
  { id: 'openrouter', label: 'Advanced: your own OpenRouter key', defaultModel: 'openai/gpt-4o-mini', needsKey: true, keyHint: 'Paste your OpenRouter API key', voiceNote: 'Voice uses your browser speech. Your chosen model powers the answers.' },
  { id: 'groq', label: 'Advanced: your own Groq key', defaultModel: 'llama-3.3-70b-versatile', needsKey: true, keyHint: 'Paste your Groq API key', voiceNote: 'Voice uses your browser speech. Groq powers the answers.' },
];

const STORAGE_KEY = 'atlas.providerSettings.v1';

// The Atlas Cloud address is public information, set at build time by
// whoever publishes Atlas. It is not a key. The real provider key lives
// only in the Atlas Cloud server environment.
export const DEFAULT_CLOUD_URL = String((import.meta as any).env?.VITE_ATLAS_CLOUD_URL || '').trim();

export const DEFAULT_PROVIDER_SETTINGS: ProviderSettings = {
  provider: 'local',
  apiKey: '',
  model: '',
  baseUrl: '',
  cloudUrl: DEFAULT_CLOUD_URL,
  accessCode: '',
};

export function loadProviderSettings(): ProviderSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROVIDER_SETTINGS };
    const parsed = JSON.parse(raw);
    const provider = PROVIDER_OPTIONS.some((p) => p.id === parsed.provider) ? parsed.provider : 'local';
    return {
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : '',
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
      cloudUrl: typeof parsed.cloudUrl === 'string' && parsed.cloudUrl ? parsed.cloudUrl : DEFAULT_CLOUD_URL,
      accessCode: typeof parsed.accessCode === 'string' ? parsed.accessCode : '',
    };
  } catch {
    return { ...DEFAULT_PROVIDER_SETTINGS };
  }
}

export function saveProviderSettings(settings: ProviderSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable in private windows. Atlas still works.
  }
}

export function clearProviderSettings(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}

// What to send with a request. Local mode sends nothing, so first run and
// local use are completely unaffected by keys.
export function providerRequestSettings(settings: ProviderSettings): ProviderSettings | undefined {
  if (settings.provider === 'local') return undefined;
  if (settings.provider === 'cloud') {
    if (!settings.cloudUrl.trim()) return undefined;
    return { ...settings, apiKey: '', model: '', baseUrl: '', cloudUrl: settings.cloudUrl.trim(), accessCode: settings.accessCode.trim() };
  }
  const option = PROVIDER_OPTIONS.find((p) => p.id === settings.provider);
  if (option?.needsKey && !settings.apiKey.trim()) return undefined;
  return {
    provider: settings.provider,
    apiKey: settings.apiKey.trim(),
    model: settings.model.trim(),
    baseUrl: settings.provider === 'ollama' ? settings.baseUrl.trim() : '',
    cloudUrl: '',
    accessCode: '',
  };
}
