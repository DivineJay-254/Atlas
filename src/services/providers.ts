// Atlas AI provider choice.
//
// Atlas is not locked to one AI company. Pick a provider in your local
// .env file, add that provider key in the same file, and restart Atlas.
// Keys stay on your machine. Atlas never returns key values from any API,
// never logs them, and never needs them in the browser.
//
//   ATLAS_PROVIDER=gemini | openai | anthropic | openrouter | groq | ollama | local
//   ATLAS_MODEL=<model id for the chosen provider, optional>
//
// With no provider configured, Atlas runs in local mode: voice, planning,
// data tools, files, tasks, memory, and demo all work. Full AI chat
// answers need a configured provider. Ollama runs a model on your own
// computer, so chat can stay fully local too.

export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'groq' | 'ollama' | 'local';

interface ProviderDef {
  id: Exclude<ProviderId, 'local'>;
  label: string;
  keyEnv: string | null;
  modelEnv: string;
  defaultModel: string;
  baseUrlEnv: string | null;
  defaultBaseUrl: string;
  kind: 'gemini' | 'openai-compatible' | 'anthropic';
  note: string;
}

export const PROVIDERS: ProviderDef[] = [
  {
    id: 'gemini', label: 'Google Gemini', keyEnv: 'GEMINI_API_KEY', modelEnv: 'GEMINI_MODEL',
    defaultModel: 'gemini-2.5-flash', baseUrlEnv: null, defaultBaseUrl: '',
    kind: 'gemini',
    note: 'Full Atlas path, including tool chaining, semantic vision, and voice synthesis.',
  },
  {
    id: 'openai', label: 'OpenAI', keyEnv: 'OPENAI_API_KEY', modelEnv: 'OPENAI_MODEL',
    defaultModel: 'gpt-4o-mini', baseUrlEnv: 'OPENAI_BASE_URL', defaultBaseUrl: 'https://api.openai.com/v1',
    kind: 'openai-compatible',
    note: 'Chat answers through the OpenAI API. Local skills, planning, and data tools work as usual.',
  },
  {
    id: 'anthropic', label: 'Anthropic Claude', keyEnv: 'ANTHROPIC_API_KEY', modelEnv: 'ANTHROPIC_MODEL',
    defaultModel: 'claude-3-5-sonnet-latest', baseUrlEnv: 'ANTHROPIC_BASE_URL', defaultBaseUrl: 'https://api.anthropic.com/v1',
    kind: 'anthropic',
    note: 'Chat answers through the Anthropic Messages API. Local skills, planning, and data tools work as usual.',
  },
  {
    id: 'openrouter', label: 'OpenRouter', keyEnv: 'OPENROUTER_API_KEY', modelEnv: 'OPENROUTER_MODEL',
    defaultModel: 'openai/gpt-4o-mini', baseUrlEnv: 'OPENROUTER_BASE_URL', defaultBaseUrl: 'https://openrouter.ai/api/v1',
    kind: 'openai-compatible',
    note: 'One key, many models. Set OPENROUTER_MODEL to any model id OpenRouter offers.',
  },
  {
    id: 'groq', label: 'Groq', keyEnv: 'GROQ_API_KEY', modelEnv: 'GROQ_MODEL',
    defaultModel: 'llama-3.3-70b-versatile', baseUrlEnv: 'GROQ_BASE_URL', defaultBaseUrl: 'https://api.groq.com/openai/v1',
    kind: 'openai-compatible',
    note: 'Fast open model inference. Chat answers through the Groq API.',
  },
  {
    id: 'ollama', label: 'Ollama (local)', keyEnv: null, modelEnv: 'OLLAMA_MODEL',
    defaultModel: 'llama3.1', baseUrlEnv: 'OLLAMA_BASE_URL', defaultBaseUrl: 'http://localhost:11434/v1',
    kind: 'openai-compatible',
    note: 'Runs on your own computer. No key, no cloud. Install Ollama and pull a model first, for example: ollama pull llama3.1',
  },
];

const ALIASES: Record<string, ProviderId> = {
  gemini: 'gemini', google: 'gemini',
  openai: 'openai', gpt: 'openai', chatgpt: 'openai',
  anthropic: 'anthropic', claude: 'anthropic',
  openrouter: 'openrouter',
  groq: 'groq',
  ollama: 'ollama',
  local: 'local', none: 'local', offline: 'local',
};

function env(name: string | null): string {
  return name ? String(process.env[name] || '').trim() : '';
}

export function providerDef(id: ProviderId): ProviderDef | null {
  return PROVIDERS.find((p) => p.id === id) || null;
}

export function isConfigured(id: ProviderId): boolean {
  if (id === 'local') return true;
  const def = providerDef(id);
  if (!def) return false;
  if (id === 'ollama') {
    // Ollama needs no key. It counts as configured when chosen, or when
    // the user set its model or base URL on purpose.
    return selectedProviderId() === 'ollama' || Boolean(env('OLLAMA_MODEL') || env('OLLAMA_BASE_URL'));
  }
  return Boolean(env(def.keyEnv));
}

export function selectedProviderId(): ProviderId {
  const raw = env('ATLAS_PROVIDER').toLowerCase();
  if (raw && ALIASES[raw]) return ALIASES[raw];
  // No explicit choice: use the first provider with a key present.
  for (const def of PROVIDERS) {
    if (def.keyEnv && env(def.keyEnv)) return def.id;
  }
  if (env('OLLAMA_MODEL') || env('OLLAMA_BASE_URL')) return 'ollama';
  return 'local';
}

export function providerModel(id: ProviderId): string {
  const def = providerDef(id);
  if (!def) return 'local-mode';
  // ATLAS_MODEL wins, then the provider specific model, then the default.
  // Exception: legacy ATLAS_MODEL values for Gemini are handled by the
  // Gemini chat path in server.ts.
  return env('ATLAS_MODEL') || env(def.modelEnv) || def.defaultModel;
}

export function providerStatus() {
  const selected = selectedProviderId();
  return {
    selected,
    selectedLabel: selected === 'local' ? 'Local mode (no AI provider)' : providerDef(selected)?.label,
    configured: isConfigured(selected),
    model: selected === 'local' ? 'local-mode' : providerModel(selected),
    localFallback: true,
    note: 'Keys are read from the local .env file only. Atlas never returns or logs key values. With no provider configured, Atlas runs in local mode.',
    providers: PROVIDERS.map((def) => ({
      id: def.id,
      label: def.label,
      selected: def.id === selected,
      configured: isConfigured(def.id),
      keyEnv: def.keyEnv,
      modelEnv: def.modelEnv,
      model: providerModel(def.id),
      baseUrl: def.baseUrlEnv ? env(def.baseUrlEnv) || def.defaultBaseUrl : undefined,
      note: def.note,
    })),
  };
}

export interface ProviderChatInput {
  message: string;
  history?: Array<{ role?: string; content?: string }>;
  system?: string;
}

// Bring your own key override, sent by the user browser for one request.
// The server uses it for that request only. It is never stored or logged.
export interface ProviderOverride {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}

export function normalizeProviderId(raw: unknown): ProviderId | null {
  const value = String(raw || '').trim().toLowerCase();
  return ALIASES[value] || null;
}

function overrideKey(def: ProviderDef, override?: ProviderOverride): string {
  return String(override?.apiKey || '').trim().slice(0, 500) || env(def.keyEnv);
}

function overrideModel(def: ProviderDef, override?: ProviderOverride): string {
  return String(override?.model || '').trim().slice(0, 200) || providerModel(def.id);
}

function overrideBaseUrl(def: ProviderDef, override?: ProviderOverride): string {
  // Custom base URLs are allowed only for Ollama on this computer. Cloud
  // providers always use their official address, so a pasted key can never
  // be redirected somewhere else.
  if (def.id === 'ollama') {
    const raw = String(override?.baseUrl || '').trim();
    if (raw) {
      try {
        const url = new URL(raw);
        if (['localhost', '127.0.0.1', '::1'].includes(url.hostname) && ['http:', 'https:'].includes(url.protocol)) {
          return raw.replace(/\/$/, '');
        }
      } catch { /* fall through to default */ }
      throw new Error('Ollama address must be on this computer, for example http://localhost:11434/v1.');
    }
  }
  return (def.baseUrlEnv ? env(def.baseUrlEnv) : '') || def.defaultBaseUrl;
}

async function fetchJson(url: string, init: RequestInit, timeoutMs = 60000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let data: any = null;
    try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 500) }; }
    if (!res.ok) {
      const detail = String(data?.error?.message || data?.message || data?.raw || res.statusText).slice(0, 300);
      throw new Error(`Provider request failed (${res.status}): ${detail}`);
    }
    return data;
  } catch (err: any) {
    if (err?.name === 'AbortError') throw new Error('Provider request timed out. Check your connection or local model, then try again.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Chat for a chosen provider. Gemini with a server key keeps its existing
// SDK path in server.ts for tool chaining, vision, and voice synthesis.
// Gemini with a bring your own key, and every other provider, run here.
export async function chatWithProvider(id: ProviderId, input: ProviderChatInput, override?: ProviderOverride): Promise<{ reply: string; provider: ProviderId; model: string }> {
  const def = providerDef(id);
  if (!def || id === 'local') throw new Error('No AI provider is selected. Atlas is in local mode.');
  const key = overrideKey(def, override);
  if (def.keyEnv && !key) {
    throw new Error(`${def.label} is selected but no key was provided. Paste your key in Atlas Settings, or add ${def.keyEnv} to your local .env file. Atlas still works in local mode.`);
  }
  const model = overrideModel(def, override);
  const baseUrl = overrideBaseUrl(def, override);
  const historyForGemini = (input.history || []).slice(-8)
    .filter((h) => String(h.content || '').trim())
    .map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(h.content) }] }));

  if (id === 'gemini') {
    const data = await fetchJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: input.system ? { parts: [{ text: input.system }] } : undefined,
          contents: [...historyForGemini, { role: 'user', parts: [{ text: input.message }] }],
          generationConfig: { maxOutputTokens: 1024 },
        }),
      },
    );
    const reply = (data?.candidates?.[0]?.content?.parts || [])
      .map((part: any) => part?.text || '').join('\n').trim();
    if (!reply) throw new Error('Gemini returned an empty reply.');
    return { reply, provider: id, model };
  }
  const history = (input.history || []).slice(-8)
    .filter((h) => String(h.content || '').trim())
    .map((h) => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: String(h.content) }));

  if (def.kind === 'anthropic') {
    const data = await fetchJson(`${baseUrl.replace(/\/$/, '')}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system: input.system || '',
        messages: [...history, { role: 'user', content: input.message }],
      }),
    });
    const reply = Array.isArray(data?.content)
      ? data.content.filter((part: any) => part?.type === 'text').map((part: any) => part.text).join('\n').trim()
      : '';
    if (!reply) throw new Error('Anthropic returned an empty reply.');
    return { reply, provider: id, model };
  }

  // OpenAI, OpenRouter, Groq, and Ollama all speak the OpenAI chat format.
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (id === 'openrouter') {
    headers['HTTP-Referer'] = env('OPENROUTER_SITE_URL') || 'http://localhost:3000';
    headers['X-Title'] = 'Atlas';
  }
  const messages = [
    ...(input.system ? [{ role: 'system', content: input.system }] : []),
    ...history,
    { role: 'user', content: input.message },
  ];
  let data: any;
  try {
    data = await fetchJson(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model, messages, max_tokens: 1024 }),
    });
  } catch (err: any) {
    if (id === 'ollama') {
      throw new Error(`Could not reach Ollama at ${baseUrl}. Is Ollama running, and have you pulled the model? Try: ollama pull ${model}. Detail: ${String(err?.message || err).slice(0, 200)}`);
    }
    throw err;
  }
  const reply = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!reply) throw new Error(`${def.label} returned an empty reply.`);
  return { reply, provider: id, model };
}


// Test a key with one tiny request. The key is used for this request only.
export async function testProvider(id: ProviderId, override?: ProviderOverride): Promise<{ ok: boolean; provider: ProviderId; model: string; message: string }> {
  const def = providerDef(id);
  if (!def || id === 'local') {
    return { ok: true, provider: 'local', model: 'local-mode', message: 'Local mode works with no key. Voice uses your browser speech.' };
  }
  const out = await chatWithProvider(id, {
    message: 'Reply with exactly: OK',
    system: 'You are Atlas. Follow the instruction exactly.',
  }, override);
  return {
    ok: true,
    provider: id,
    model: out.model,
    message: `${def.label} key works, model ${out.model}. Save locally to use it. Your key stays in your browser.`,
  };
}

// Screen vision through any configured provider, not only Gemini.
// Vision capable defaults can be changed with ATLAS_VISION_MODEL or a
// provider specific vision model environment variable. If the chosen
// model cannot see images, Atlas reports that honestly and the caller
// falls back to local capture confirmation.
export interface VisionInput {
  imageBase64: string;
  mimeType: string;
  prompt: string;
}

const VISION_DEFAULTS: Record<string, string> = {
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  openrouter: 'openai/gpt-4o-mini',
  groq: 'meta-llama/llama-4-scout-17b-16e-instruct',
  ollama: 'llava',
};

export function visionModel(id: ProviderId): string {
  const def = providerDef(id);
  if (!def) return 'local-vision';
  return env('ATLAS_VISION_MODEL') || env(`${def.id.toUpperCase()}_VISION_MODEL`) || VISION_DEFAULTS[id] || providerModel(id);
}

export async function analyzeImageWithProvider(
  id: ProviderId,
  input: VisionInput,
  override?: ProviderOverride,
): Promise<{ analysis: string; provider: ProviderId; model: string }> {
  const def = providerDef(id);
  if (!def || id === 'local') throw new Error('No vision provider is configured. Atlas can still confirm capture locally.');
  const key = overrideKey(def, override);
  if (def.keyEnv && !key) throw new Error(`${def.label} vision needs a key in Settings or the server environment.`);
  const model = String(override?.model || '').trim().slice(0, 200) || visionModel(id);
  const baseUrl = overrideBaseUrl(def, override);
  const cleanBase64 = input.imageBase64.replace(/^data:image\/\w+;base64,/, '');

  if (id === 'gemini') {
    const data = await fetchJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [
            { inlineData: { mimeType: input.mimeType, data: cleanBase64 } },
            { text: input.prompt },
          ] }],
          generationConfig: { maxOutputTokens: 700 },
        }),
      },
    );
    const analysis = (data?.candidates?.[0]?.content?.parts || []).map((part: any) => part?.text || '').join('\n').trim();
    if (!analysis) throw new Error('Gemini vision returned an empty analysis.');
    return { analysis, provider: id, model };
  }

  if (def.kind === 'anthropic') {
    const data = await fetchJson(`${baseUrl.replace(/\/$/, '')}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model,
        max_tokens: 700,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: input.mimeType, data: cleanBase64 } },
          { type: 'text', text: input.prompt },
        ] }],
      }),
    });
    const analysis = Array.isArray(data?.content)
      ? data.content.filter((part: any) => part?.type === 'text').map((part: any) => part.text).join('\n').trim()
      : '';
    if (!analysis) throw new Error('Anthropic vision returned an empty analysis.');
    return { analysis, provider: id, model };
  }

  // OpenAI, OpenRouter, Groq, and Ollama use the OpenAI image format.
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (id === 'openrouter') {
    headers['HTTP-Referer'] = env('OPENROUTER_SITE_URL') || 'http://localhost:3000';
    headers['X-Title'] = 'Atlas';
  }
  const data = await fetchJson(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      max_tokens: 700,
      messages: [{ role: 'user', content: [
        { type: 'text', text: input.prompt },
        { type: 'image_url', image_url: { url: `data:${input.mimeType};base64,${cleanBase64}` } },
      ] }],
    }),
  });
  const analysis = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!analysis) throw new Error(`${def.label} vision returned an empty analysis. Check that model ${model} can see images.`);
  return { analysis, provider: id, model };
}
