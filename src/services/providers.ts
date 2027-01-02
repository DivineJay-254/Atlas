// Atlas AI provider choice.
//
// Providers are only OpenAI, Atlas Cloud, OpenRouter, Claude, Ollama,
// and local mode. Atlas Cloud is handled by the server proxy and is
// the recommended path for non technical users: sign in, no key.
// OpenAI is the default server provider when a key is present.
//
// Keys stay in the server environment or, for advanced bring your own
// key use, in the user browser for one request. Atlas never returns
// or logs key values.

export type ProviderId = 'openai' | 'anthropic' | 'openrouter' | 'ollama' | 'local';

interface ProviderDef {
  id: Exclude<ProviderId, 'local'>;
  label: string;
  keyEnv: string | null;
  modelEnv: string;
  defaultModel: string;
  baseUrlEnv: string | null;
  defaultBaseUrl: string;
  kind: 'openai-compatible' | 'anthropic';
  note: string;
}

export const PROVIDERS: ProviderDef[] = [
  {
    id: 'openai', label: 'OpenAI', keyEnv: 'OPENAI_API_KEY', modelEnv: 'OPENAI_MODEL',
    defaultModel: 'gpt-4o-mini', baseUrlEnv: 'OPENAI_BASE_URL', defaultBaseUrl: 'https://api.openai.com/v1',
    kind: 'openai-compatible',
    note: 'Default full Atlas path: chat, tool calling, vision, and provider voice.',
  },
  {
    id: 'anthropic', label: 'Claude', keyEnv: 'ANTHROPIC_API_KEY', modelEnv: 'ANTHROPIC_MODEL',
    defaultModel: 'claude-3-5-sonnet-latest', baseUrlEnv: 'ANTHROPIC_BASE_URL', defaultBaseUrl: 'https://api.anthropic.com/v1',
    kind: 'anthropic',
    note: 'Chat, tool calling, and vision through Claude. Voice uses Atlas Cloud, OpenAI, or browser speech.',
  },
  {
    id: 'openrouter', label: 'OpenRouter', keyEnv: 'OPENROUTER_API_KEY', modelEnv: 'OPENROUTER_MODEL',
    defaultModel: 'openai/gpt-4o-mini', baseUrlEnv: 'OPENROUTER_BASE_URL', defaultBaseUrl: 'https://openrouter.ai/api/v1',
    kind: 'openai-compatible',
    note: 'One key, many models. Tool calling and vision depend on the model you choose.',
  },
  {
    id: 'ollama', label: 'Ollama (local)', keyEnv: null, modelEnv: 'OLLAMA_MODEL',
    defaultModel: 'llama3.1', baseUrlEnv: 'OLLAMA_BASE_URL', defaultBaseUrl: 'http://localhost:11434/v1',
    kind: 'openai-compatible',
    note: 'Runs on your own computer. No key, no cloud. Pull a model first, for example: ollama pull llama3.1',
  },
];

const ALIASES: Record<string, ProviderId> = {
  openai: 'openai', gpt: 'openai', chatgpt: 'openai',
  anthropic: 'anthropic', claude: 'anthropic',
  openrouter: 'openrouter',
  ollama: 'ollama',
  local: 'local', none: 'local', offline: 'local',
};

function env(name: string | null): string {
  return name ? String(process.env[name] || '').trim() : '';
}

export function providerDef(id: ProviderId): ProviderDef | null {
  return PROVIDERS.find((p) => p.id === id) || null;
}

export function selectedProviderId(): ProviderId {
  const raw = env('ATLAS_PROVIDER').toLowerCase();
  if (raw && ALIASES[raw]) return ALIASES[raw];
  for (const def of PROVIDERS) {
    if (def.keyEnv && env(def.keyEnv)) return def.id;
  }
  if (env('OLLAMA_MODEL') || env('OLLAMA_BASE_URL')) return 'ollama';
  return 'local';
}

export function isConfigured(id: ProviderId): boolean {
  if (id === 'local') return true;
  const def = providerDef(id);
  if (!def) return false;
  if (id === 'ollama') return selectedProviderId() === 'ollama' || Boolean(env('OLLAMA_MODEL') || env('OLLAMA_BASE_URL'));
  return Boolean(env(def.keyEnv));
}

export function providerModel(id: ProviderId): string {
  const def = providerDef(id);
  if (!def) return 'local-mode';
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
    providersAvailable: ['OpenAI', 'Atlas Cloud', 'OpenRouter', 'Claude', 'Ollama', 'Local'],
    note: 'Providers are OpenAI, Atlas Cloud, OpenRouter, Claude, Ollama, and local mode. Atlas Cloud is recommended for non technical users: sign in, no key. Keys are read from the server environment only.',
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
export interface ProviderOverride { apiKey?: string; model?: string; baseUrl?: string }
export interface AtlasToolDeclaration {
  name: string;
  description: string;
  parameters: Record<string, any>;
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
  if (def.id === 'ollama') {
    const raw = String(override?.baseUrl || '').trim();
    if (raw) {
      try {
        const url = new URL(raw);
        if (['localhost', '127.0.0.1', '::1'].includes(url.hostname) && ['http:', 'https:'].includes(url.protocol)) {
          return raw.replace(/\/$/, '');
        }
      } catch { /* fall through */ }
      throw new Error('Ollama address must be on this computer, for example http://localhost:11434/v1.');
    }
  }
  return (def.baseUrlEnv ? env(def.baseUrlEnv) : '') || def.defaultBaseUrl;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJson(url: string, init: RequestInit, timeoutMs = 25000): Promise<any> {
  let lastError: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      const text = await res.text();
      let data: any = null;
      try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 500) }; }
      if (!res.ok) {
        const detail = String(data?.error?.message || data?.message || data?.raw || res.statusText).slice(0, 300);
        const err: any = new Error(`Provider request failed (${res.status}): ${detail}`);
        err.status = res.status;
        throw err;
      }
      return data;
    } catch (err: any) {
      lastError = err?.name === 'AbortError'
        ? new Error('Provider request timed out. Atlas will fall back and can try again.')
        : err;
      const status = Number(lastError?.status || 0);
      const retryable = status === 0 || [408, 429, 500, 502, 503, 504].includes(status);
      if (!retryable || attempt === 1) throw lastError;
      await sleep(450 + Math.floor(Math.random() * 250));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

function requireProvider(id: ProviderId, override?: ProviderOverride) {
  const def = providerDef(id);
  if (!def || id === 'local') throw new Error('No AI provider is selected. Atlas is in local mode.');
  const key = overrideKey(def, override);
  if (def.keyEnv && !key) {
    throw new Error(`${def.label} is selected but no key was provided. Use Atlas Cloud, paste your key in Settings, or add ${def.keyEnv} to the server environment. Atlas still works in local mode.`);
  }
  return { def, key, model: overrideModel(def, override), baseUrl: overrideBaseUrl(def, override).replace(/\/$/, '') };
}

function generationFor(message: string) {
  const long = /\b(detail|detailed|explain|teach|lesson|code|write|draft|essay|plan|steps|list|compare|analy[sz]e|research|story|poem|script|debug|how do i|how does|why does|why is)\b/i.test(message);
  return { maxTokens: long ? 900 : 360, temperature: long ? 0.72 : 0.82, topP: 0.94 };
}

function historyMessages(input: ProviderChatInput) {
  return (input.history || []).slice(-8)
    .filter((h) => String(h.content || '').trim())
    .map((h) => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: String(h.content).slice(0, 900) }));
}

function openAiHeaders(def: ProviderDef, key: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (def.id === 'openrouter') {
    headers['HTTP-Referer'] = env('OPENROUTER_SITE_URL') || 'http://localhost:3000';
    headers['X-Title'] = 'Atlas';
  }
  return headers;
}

export async function chatWithProvider(
  id: ProviderId,
  input: ProviderChatInput,
  override?: ProviderOverride,
): Promise<{ reply: string; provider: ProviderId; model: string }> {
  const { def, key, model, baseUrl } = requireProvider(id, override);
  const history = historyMessages(input);
  if (def.kind === 'anthropic') {
    const data = await fetchJson(`${baseUrl}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: generationFor(input.message).maxTokens, temperature: generationFor(input.message).temperature, top_p: generationFor(input.message).topP, system: input.system || '', messages: [...history, { role: 'user', content: input.message }] }),
    });
    const reply = Array.isArray(data?.content)
      ? data.content.filter((part: any) => part?.type === 'text').map((part: any) => part.text).join('\n').trim()
      : '';
    if (!reply) throw new Error('Claude returned an empty reply.');
    return { reply, provider: id, model };
  }
  let data: any;
  try {
    data = await fetchJson(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: openAiHeaders(def, key),
      body: JSON.stringify({
        model, max_tokens: generationFor(input.message).maxTokens, temperature: generationFor(input.message).temperature, top_p: generationFor(input.message).topP,
        messages: [
          ...(input.system ? [{ role: 'system', content: input.system }] : []),
          ...history,
          { role: 'user', content: input.message },
        ],
      }),
    });
  } catch (err: any) {
    if (id === 'ollama') throw new Error(`Could not reach Ollama at ${baseUrl}. Is Ollama running, and have you pulled the model? Try: ollama pull ${model}. Detail: ${String(err?.message || err).slice(0, 200)}`);
    throw err;
  }
  const reply = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!reply) throw new Error(`${def.label} returned an empty reply.`);
  return { reply, provider: id, model };
}

// Tool calling for OpenAI, OpenRouter, Ollama, and Claude. The execute
// callback owns permissions and approval gates. If it returns a result
// with status awaiting_approval, the loop stops and returns at once.
export async function chatWithTools(
  id: ProviderId,
  input: ProviderChatInput,
  tools: AtlasToolDeclaration[],
  execute: (name: string, args: Record<string, any>) => Promise<any>,
  override?: ProviderOverride,
): Promise<{ reply: string; provider: ProviderId; model: string; toolCalls: any[]; pendingConfirmations: any[]; chainedSteps: number }> {
  const { def, key, model, baseUrl } = requireProvider(id, override);
  const history = historyMessages(input);
  const toolCalls: any[] = [];
  const pendingConfirmations: any[] = [];
  let chainedSteps = 0;

  const runTool = async (name: string, args: Record<string, any>) => {
    chainedSteps += 1;
    const result = await execute(name, args || {});
    toolCalls.push({ name, args: args || {}, result, step: chainedSteps });
    if (result?.status === 'awaiting_approval' && result.confirmation) pendingConfirmations.push(result.confirmation);
    return result;
  };

  if (def.kind === 'anthropic') {
    const messages: any[] = [...history, { role: 'user', content: input.message }];
    for (let turn = 0; turn < 5; turn++) {
      const data = await fetchJson(`${baseUrl}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model, max_tokens: 1024, system: input.system || '', messages,
          tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
        }),
      });
      const blocks = Array.isArray(data?.content) ? data.content : [];
      const calls = blocks.filter((b: any) => b.type === 'tool_use');
      if (!calls.length) {
        const reply = blocks.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n').trim();
        return { reply: reply || 'Done.', provider: id, model, toolCalls, pendingConfirmations, chainedSteps };
      }
      messages.push({ role: 'assistant', content: blocks });
      const results: any[] = [];
      for (const call of calls) {
        const result = await runTool(call.name, call.input || {});
        results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(result).slice(0, 6000) });
        if (pendingConfirmations.length) {
          return { reply: 'Holding that action for your approval. Please review and approve or deny.', provider: id, model, toolCalls, pendingConfirmations, chainedSteps };
        }
      }
      messages.push({ role: 'user', content: results });
    }
    return { reply: 'I ran the tools and reached the step limit. Ask me to continue and I will pick up from there.', provider: id, model, toolCalls, pendingConfirmations, chainedSteps };
  }

  const messages: any[] = [
    ...(input.system ? [{ role: 'system', content: input.system }] : []),
    ...history,
    { role: 'user', content: input.message },
  ];
  for (let turn = 0; turn < 5; turn++) {
    const data = await fetchJson(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: openAiHeaders(def, key),
      body: JSON.stringify({
        model, max_tokens: 1024, messages,
        tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })),
        tool_choice: 'auto',
      }),
    });
    const message = data?.choices?.[0]?.message || {};
    const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
    if (!calls.length) {
      return { reply: String(message.content || '').trim() || 'Done.', provider: id, model, toolCalls, pendingConfirmations, chainedSteps };
    }
    messages.push(message);
    for (const call of calls) {
      let args: Record<string, any> = {};
      try { args = JSON.parse(call.function?.arguments || '{}'); } catch { args = {}; }
      const result = await runTool(String(call.function?.name || ''), args);
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result).slice(0, 6000) });
      if (pendingConfirmations.length) {
        return { reply: 'Holding that action for your approval. Please review and approve or deny.', provider: id, model, toolCalls, pendingConfirmations, chainedSteps };
      }
    }
  }
  return { reply: 'I ran the tools and reached the step limit. Ask me to continue and I will pick up from there.', provider: id, model, toolCalls, pendingConfirmations, chainedSteps };
}

export async function testProvider(id: ProviderId, override?: ProviderOverride) {
  const def = providerDef(id);
  if (!def || id === 'local') {
    return { ok: true, provider: 'local' as ProviderId, model: 'local-mode', message: 'Local mode works with no key. Voice uses your browser speech.' };
  }
  const out = await chatWithProvider(id, { message: 'Reply with exactly: OK', system: 'You are Atlas. Follow the instruction exactly.' }, override);
  return { ok: true, provider: id, model: out.model, message: `${def.label} key works, model ${out.model}. Save locally to use it. Your key stays in your browser.` };
}

export interface VisionInput { imageBase64: string; mimeType: string; prompt: string }
const VISION_DEFAULTS: Record<string, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  openrouter: 'openai/gpt-4o-mini',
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
  const { def, key, baseUrl } = requireProvider(id, override);
  const model = String(override?.model || '').trim().slice(0, 200) || visionModel(id);
  const cleanBase64 = input.imageBase64.replace(/^data:image\/\w+;base64,/, '');
  if (def.kind === 'anthropic') {
    const data = await fetchJson(`${baseUrl}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model, max_tokens: 700,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: input.mimeType, data: cleanBase64 } },
          { type: 'text', text: input.prompt },
        ] }],
      }),
    });
    const analysis = Array.isArray(data?.content)
      ? data.content.filter((part: any) => part?.type === 'text').map((part: any) => part.text).join('\n').trim()
      : '';
    if (!analysis) throw new Error('Claude vision returned an empty analysis.');
    return { analysis, provider: id, model };
  }
  const data = await fetchJson(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: openAiHeaders(def, key),
    body: JSON.stringify({
      model, max_tokens: 700,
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
