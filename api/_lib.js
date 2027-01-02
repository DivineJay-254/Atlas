import { applySecurityHeaders, constantTimeEqual } from './_security.js';
import { atlasSystemPrompt, compactHistory, generationSettings } from './_conversation.js';
import { cloudflareAiChat, cloudflareAiChatStream, cloudflareAiStatus, hasCloudflareAiBinding } from './_cloudflare_ai.js';
import { parseSseDeltas } from './_stream.js';

export function hostedMode() {
  return String(process.env.ATLAS_HOSTING_PLATFORM || '').trim().toLowerCase() === 'cloudflare' ? 'cloudflare' : 'vercel';
}

export function send(res, body, status = 200) {
  applySecurityHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}

// Small retry for transient provider failures. Validation and auth
// errors are not retried.
export async function fetchWithRetry(url, init = {}, timeoutMs = 35000) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (res.ok || ![408, 429, 500, 502, 503, 504].includes(res.status) || attempt === 1) return res;
      lastError = new Error(`Provider request failed (${res.status}).`);
    } catch (err) {
      lastError = err?.name === 'AbortError' ? new Error('Provider request timed out.') : err;
      if (attempt === 1) throw lastError;
    } finally { clearTimeout(timer); }
    await new Promise((resolve) => setTimeout(resolve, 450 + Math.floor(Math.random() * 250)));
  }
  throw lastError;
}
export function normalizeSpeech(input) {
  let text = String(input || '').trim().replace(/\s+/g, ' ');
  text = text.replace(/^(hey|hi|hello|okay|ok)\s+atlas[\s,]+/i, '');
  text = text.replace(/^(um+|uh+|well|so)[\s,]+/i, '');
  text = text.replace(/^(please\s+)?(can|could|would|will)\s+you\s+(please\s+)?/i, '');
  text = text.replace(/^help\s+me\s+(to\s+)?/i, '');
  text = text.replace(/\b(tidy up|clean up|sort out)\b/gi, 'organize');
  text = text.replace(/\bshow me (a |the )?demo\b/gi, 'run demo');
  text = text.replace(/\bgive me (a |the )?(morning |daily )?briefing\b/gi, 'activate morning briefing');
  return text.trim();
}

export const hostedNote = "I can't see your computer's CPU or memory from this hosted copy, so for that part you'd run Atlas right on your computer.";
export function hostedSystem() {
  return {
    status: 'success',
    mode: hostedMode(),
    hosted: true,
    localComputer: false,
    specs: null,
    message: hostedNote,
  };
}
export function focusFrom(body = {}) {
  const action = String(body.action || 'start').toLowerCase();
  if (action === 'stop' || action === 'status') {
    return { active: false, task: 'Deep work', durationMinutes: 0, remainingSeconds: 0, endsAt: null };
  }
  const durationMinutes = Math.min(180, Math.max(1, Number(body.durationMinutes || body.minutes || 25) || 25));
  const endsAt = new Date(Date.now() + durationMinutes * 60_000);
  return {
    active: true,
    task: String(body.task || 'Deep work'),
    durationMinutes,
    remainingSeconds: durationMinutes * 60,
    startedAt: new Date().toISOString(),
    endsAt: endsAt.toISOString(),
  };
}
export function briefing() {
  const now = new Date();
  return `Here's your briefing. It is ${now.toLocaleString('en-CA', { timeZone: 'America/Halifax' })} in Halifax. ${hostedNote} Email, calendar, and weather are not connected in this hosted copy. Focus timer and computer vision capture work in your browser.`;
}
export const hostedSkills = [
  'Voice conversation', 'Morning briefing', 'Focus timer', 'Computer vision',
  'Email drafts', 'Demo mode', 'System check (local Atlas)', 'Computer control (local Atlas)',
  'File organizer (local Atlas)', 'Data cleaning (local Atlas)', 'Data validation (local Atlas)',
  'Annotation queue (local Atlas)', 'Task planner (local Atlas)', 'Task queue (local Atlas)', 'Memory notes (local Atlas)',
];
export function demoResult() {
  const sampleCsv = [
    'name,email,city,signup_date',
    'Amara Osei,amara@example.com,Halifax,2027-01-02',
    '  Ben Carter , ben@example.com ,Dartmouth,2027-01-02',
    'Amara Osei,amara@example.com,Halifax,2027-01-02',
    'Chidi Nwosu,chidi-at-example.com,,2027-01-03',
    'Dana Lee,dana@example.com,Halifax,2027-01-03',
  ].join('\n');
  const cleanedCsv = [
    'name,email,city,signup_date',
    'Amara Osei,amara@example.com,Halifax,2027-01-02',
    'Ben Carter,ben@example.com,Dartmouth,2027-01-02',
    'Chidi Nwosu,chidi-at-example.com,,2027-01-03',
    'Dana Lee,dana@example.com,Halifax,2027-01-03',
  ].join('\n');
  const annotationCsv = cleanedCsv.split('\n').map((line, i) => i === 0 ? `${line},atlas_label,atlas_status` : `${line},,pending`).join('\n');
  const summary = 'Demo complete. Atlas cleaned 5 sample rows down to 4, removed 1 duplicate, found 2 data issues to review, and built a labelling queue with 4 rows. That is the same pipeline Atlas runs on real client data.';
  return {
    status: 'success', demo: true, mode: hostedMode(), sampleCsv,
    rowsIn: 5, rowsOut: 4, duplicatesRemoved: 1, cleanedCsv,
    validation: { valid: false, issueCount: 2, issues: [
      { row: 4, column: 'email', issue: 'Invalid email format' },
      { row: 4, column: 'city', issue: 'Required value missing' },
    ] },
    annotationQueue: { rows: 4, labels: ['new', 'returning', 'needs_review'], csv: annotationCsv },
    summary,
    nextSteps: ['Run Atlas locally to clean, validate, and queue your real CSV data.', 'Say what can you do for the full skills list.'],
  };
}

// Provider choice for the hosted copy. Keys live in server environment
// variables only, for example in the hosting project settings. Status responses
// never include key values. With nothing configured, hosted Atlas answers
// in local mode.
const HOSTED_PROVIDERS = {
  openai: { label: 'OpenAI', keyEnv: 'OPENAI_API_KEY', modelEnv: 'OPENAI_MODEL', def: 'gpt-4o-mini', base: 'https://api.openai.com/v1' },
  anthropic: { label: 'Claude', keyEnv: 'ANTHROPIC_API_KEY', modelEnv: 'ANTHROPIC_MODEL', def: 'claude-3-5-sonnet-latest', base: 'https://api.anthropic.com/v1' },
  openrouter: { label: 'OpenRouter', keyEnv: 'OPENROUTER_API_KEY', modelEnv: 'OPENROUTER_MODEL', def: 'openai/gpt-4o-mini', base: 'https://openrouter.ai/api/v1' },
  ollama: { label: 'Ollama (local)', keyEnv: null, modelEnv: 'OLLAMA_MODEL', def: 'llama3.1', base: 'http://localhost:11434/v1' },
};
const envOf = (name) => String(process.env[name] || '').trim();
export function hostedProviderStatus() {
  const aliases = { claude: 'anthropic', none: 'local', offline: 'local', 'atlas-cloud': 'cloudflare', cloud: 'cloudflare', 'workers-ai': 'cloudflare' };
  let selected = envOf('ATLAS_PROVIDER').toLowerCase();
  selected = aliases[selected] || selected;
  if (!selected || (!HOSTED_PROVIDERS[selected] && !['local', 'cloudflare'].includes(selected))) {
    // Free brain first on Cloudflare when the AI binding is present.
    // A server provider key, for example OpenRouter, stays as fallback.
    selected = hasCloudflareAiBinding()
      ? 'cloudflare'
      : Object.keys(HOSTED_PROVIDERS).find((id) => HOSTED_PROVIDERS[id].keyEnv && envOf(HOSTED_PROVIDERS[id].keyEnv)) || 'local';
  }
  const def = HOSTED_PROVIDERS[selected];
  const cloudflare = cloudflareAiStatus();
  return {
    selected,
    selectedLabel: selected === 'cloudflare' ? cloudflare.label : def ? def.label : 'Local mode (no AI provider)',
    configured: selected === 'local' ? true : selected === 'cloudflare' ? cloudflare.configured : selected === 'ollama' ? true : Boolean(envOf(def.keyEnv)),
    model: selected === 'cloudflare' ? cloudflare.model : def ? envOf('ATLAS_MODEL') || envOf(def.modelEnv) || def.def : 'local-mode',
    localFallback: true,
    cloudflareAi: cloudflare,
    providersAvailable: ['Atlas Cloud', 'OpenAI', 'OpenRouter', 'Claude', 'Ollama', 'Local'],
    note: 'Atlas Cloud uses free Cloudflare Workers AI for signed in users when the AI binding is present, with OpenRouter or local mode as fallback. Other provider keys are read from server environment variables only. Ollama needs Atlas running on the same computer as Ollama.',
    providers: [
      { ...cloudflare, selected: selected === 'cloudflare' },
      ...Object.entries(HOSTED_PROVIDERS).map(([id, d]) => ({
        id, label: d.label, selected: id === selected,
        configured: id === 'ollama' ? selected === 'ollama' : Boolean(envOf(d.keyEnv)),
        keyEnv: d.keyEnv, modelEnv: d.modelEnv,
        model: envOf('ATLAS_MODEL') || envOf(d.modelEnv) || d.def,
      })),
    ],
  };
}
export async function hostedProviderChat(message, title, override = null, history = [], contextSummary = '', options = {}) {
  const aliases = { claude: 'anthropic' };
  const requested = override?.provider ? (aliases[String(override.provider).toLowerCase()] || String(override.provider).toLowerCase()) : null;
  const status = hostedProviderStatus();
  const id = requested && (HOSTED_PROVIDERS[requested] || requested === 'cloudflare') ? requested : status.selected;
  if (id === 'local') return null;
  if (id === 'cloudflare') {
    // The free brain is for signed in Atlas Cloud users only. The
    // router verifies sign in and rate limits before passing this flag.
    if (options.allowServerKey !== true) return null;
    return cloudflareAiChat(message, title, history, contextSummary);
  }
  const def = HOSTED_PROVIDERS[id];
  // A public request must never spend the publisher server key.
  // Server keys are used only when an already authorized Atlas
  // Cloud route passes allowServerKey. A bring your own key request
  // uses that key only, with no silent fallback to the server key.
  const ownKey = String(override?.apiKey || '').trim().slice(0, 500);
  const key = ownKey || (options.allowServerKey === true && def.keyEnv ? envOf(def.keyEnv) : '');
  const model = String(override?.model || '').trim().slice(0, 200) || envOf('ATLAS_MODEL') || envOf(def.modelEnv) || def.def;
  if (def.keyEnv && !key) {
    if (!override) return null;
    throw new Error(`${def.label} needs your own key in Atlas Settings on this hosted copy. Falling back to local mode.`);
  }
  if (id === 'ollama') throw new Error('Ollama runs on your own computer, so a hosted Atlas copy cannot reach it. Run Atlas locally with Ollama, or choose a cloud provider here. Falling back to local mode.');
  const system = atlasSystemPrompt({ title, contextSummary, hosted: true });
  const turns = compactHistory(history);
  const settings = generationSettings(message);
  if (id === 'anthropic') {
    const res = await fetchWithRetry(`${def.base}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: settings.maxTokens, temperature: settings.temperature, top_p: settings.topP, system, messages: [...turns, { role: 'user', content: message }] }),
    }, settings.timeoutMs);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Provider request failed (${res.status}). Falling back to local mode.`);
    const reply = (data.content || []).filter((part) => part.type === 'text').map((part) => part.text).join('\n').trim();
    if (!reply) throw new Error('Provider returned an empty reply. Falling back to local mode.');
    return { reply, provider: id, model };
  }
  const res = await fetchWithRetry(`${def.base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, max_tokens: settings.maxTokens, temperature: settings.temperature, top_p: settings.topP, messages: [{ role: 'system', content: system }, ...turns, { role: 'user', content: message }] }),
  }, settings.timeoutMs);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Provider request failed (${res.status}). Falling back to local mode.`);
  const reply = String(data.choices?.[0]?.message?.content || '').trim();
  if (!reply) throw new Error('Provider returned an empty reply. Falling back to local mode.');
  return { reply, provider: id, model };
}


// Streaming hosted provider chat. Yields deltas as they arrive.
// Server key rules match hostedProviderChat exactly: public requests
// never spend a publisher key, and a bring your own key request uses
// that key only.
export async function* hostedProviderChatStream(message, title, override = null, history = [], contextSummary = '', options = {}) {
  const aliases = { claude: 'anthropic' };
  const requested = override?.provider ? (aliases[String(override.provider).toLowerCase()] || String(override.provider).toLowerCase()) : null;
  const status = hostedProviderStatus();
  const id = requested && (HOSTED_PROVIDERS[requested] || requested === 'cloudflare') ? requested : status.selected;
  if (id === 'local') return;
  if (id === 'cloudflare') {
    if (options.allowServerKey !== true) return;
    yield* cloudflareAiChatStream(message, title, history, contextSummary);
    return;
  }
  const def = HOSTED_PROVIDERS[id];
  const ownKey = String(override?.apiKey || '').trim().slice(0, 500);
  const key = ownKey || (options.allowServerKey === true && def.keyEnv ? envOf(def.keyEnv) : '');
  const model = String(override?.model || '').trim().slice(0, 200) || envOf('ATLAS_MODEL') || envOf(def.modelEnv) || def.def;
  if (def.keyEnv && !key) {
    if (!override) return;
    throw new Error(`${def.label} needs your own key in Atlas Settings on this hosted copy. Falling back to local mode.`);
  }
  if (id === 'ollama') throw new Error('Ollama runs on your own computer, so a hosted Atlas copy cannot reach it. Run Atlas locally with Ollama, or choose a cloud provider here. Falling back to local mode.');
  const system = atlasSystemPrompt({ title, contextSummary, hosted: true });
  const turns = compactHistory(history);
  const settings = generationSettings(message);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), settings.timeoutMs + 15000);
  try {
    const res = id === 'anthropic'
      ? await fetch(`${def.base}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model, max_tokens: settings.maxTokens, temperature: settings.temperature, top_p: settings.topP, stream: true, system, messages: [...turns, { role: 'user', content: message }] }),
          signal: controller.signal,
        })
      : await fetch(`${def.base}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, max_tokens: settings.maxTokens, temperature: settings.temperature, top_p: settings.topP, stream: true, messages: [{ role: 'system', content: system }, ...turns, { role: 'user', content: message }] }),
          signal: controller.signal,
        });
    if (!res.ok || !res.body) throw new Error(`Provider request failed (${res.status}). Falling back to local mode.`);
    let any = false;
    for await (const delta of parseSseDeltas(res.body)) {
      any = true;
      yield { delta, provider: id, model };
    }
    if (!any) throw new Error('Provider returned an empty reply. Falling back to local mode.');
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('Provider request timed out. Falling back to local mode.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}


// Atlas Cloud: key lives in server environment only. Fails closed without
// ATLAS_CLOUD_TOKEN, so an open endpoint cannot spend the publisher bill.
export function cloudAuthorized(req) {
  const expected = envOf('ATLAS_CLOUD_TOKEN');
  if (!expected) return false;
  const bearer = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const header = String(req.headers?.['x-atlas-cloud-token'] || '').trim();
  return constantTimeEqual(bearer, expected) || constantTimeEqual(header, expected);
}
export async function cloudProxy(pathname, settings, body) {
  const raw = String(settings?.cloudUrl || envOf('ATLAS_CLOUD_URL') || '').trim().replace(/\/$/, '');
  if (!raw) throw new Error('Atlas Cloud address is not set. Add it in Settings, or use local mode.');
  let url;
  try { url = new URL(raw); } catch { throw new Error('Atlas Cloud address is not a valid URL.'); }
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('Atlas Cloud address must use https, so sign in details stay private.');
  }
  const token = String(settings?.authToken || settings?.accessCode || '').trim();
  const res = await fetchWithRetry(`${raw}${pathname}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const contentType = String(res.headers.get('content-type') || '');
  if (contentType.includes('audio')) {
    if (!res.ok) throw new Error(`Atlas Cloud voice failed (${res.status}). Browser voice will be used.`);
    return { audio: Buffer.from(await res.arrayBuffer()), contentType };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(String(data.message || data.error || `Atlas Cloud request failed (${res.status}).`));
  return data;
}

// Email and calendar OAuth scaffolding for the hosted copy. No secrets
// in the app. Client secrets and refresh tokens belong on a server.
export function connectionStatus() {
  const defs = [
    { id: 'google', label: 'Google Gmail and Calendar', services: ['Gmail read and draft', 'Google Calendar read'], clientIdEnv: 'GOOGLE_OAUTH_CLIENT_ID', redirectEnv: 'GOOGLE_OAUTH_REDIRECT_URI', secretEnv: 'GOOGLE_OAUTH_CLIENT_SECRET', scopes: ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/gmail.compose', 'https://www.googleapis.com/auth/calendar.readonly'] },
    { id: 'microsoft', label: 'Microsoft Outlook and Calendar', services: ['Outlook mail read and draft', 'Microsoft calendar read'], clientIdEnv: 'MICROSOFT_OAUTH_CLIENT_ID', redirectEnv: 'MICROSOFT_OAUTH_REDIRECT_URI', secretEnv: 'MICROSOFT_OAUTH_CLIENT_SECRET', scopes: ['openid', 'email', 'profile', 'offline_access', 'Mail.Read', 'Mail.ReadWrite', 'Calendars.Read'] },
  ];
  return {
    status: 'success',
    note: 'Google Gmail and Calendar connect with your approval. Atlas reads and drafts only, with no send endpoint.',
    providers: defs.map((d) => {
      const configured = Boolean(envOf(d.clientIdEnv) && envOf(d.secretEnv));
      const microsoft = d.id === 'microsoft'; return { ...d, configured: microsoft ? false : configured, connected: false, state: microsoft ? 'coming_soon' : configured ? 'ready_to_connect' : 'setup_needed', serverSecretConfigured: Boolean(envOf(d.secretEnv)), setupNote: microsoft ? 'Microsoft Outlook and Calendar are not live yet. Google is the supported connection. Owner setup later: register a Microsoft Entra app, add redirect https://atlas-divinejay.pages.dev/api/connections/microsoft/callback, set MICROSOFT_OAUTH_CLIENT_ID, MICROSOFT_OAUTH_CLIENT_SECRET, and MICROSOFT_OAUTH_REDIRECT_URI on the server, then build the callback, token storage, Outlook read and draft, and Calendar read routes.' : undefined };
    }),
  };
}

export function betaInfo() {
  return {
    status: 'success',
    title: 'Test Atlas early',
    summary: 'Atlas is for anybody who uses the internet and needs a helper that can think, plan, and do work with approval. Students, creators, small business owners, freelancers, newcomers, data workers, and busy people at home are all welcome.',
    tryFirst: ['Say run demo.', 'Give Atlas one real goal.', 'Try voice, briefing, focus, and vision.', 'Send feedback so Atlas learns.'],
    privacy: 'Beta feedback stays local in the desktop app unless you choose to send it to the Atlas team.',
  };
}

// Vision through any hosted provider with a server key or a bring your
// own key sent for this request only.
export async function hostedProviderVision({ imageBase64, mimeType, prompt, override = null, allowServerKey = false }) {
  const aliases = { claude: 'anthropic' };
  const requested = override?.provider ? (aliases[String(override.provider).toLowerCase()] || String(override.provider).toLowerCase()) : null;
  const status = hostedProviderStatus();
  const id = requested && HOSTED_PROVIDERS[requested] ? requested : status.selected;
  if (id === 'local') return null;
  if (id === 'ollama') throw new Error('Ollama vision runs on your own computer. Run Atlas locally with a vision model such as llava.');
  const def = HOSTED_PROVIDERS[id];
  const ownKey = String(override?.apiKey || '').trim().slice(0, 500);
  const key = ownKey || (allowServerKey === true && def.keyEnv ? envOf(def.keyEnv) : '');
  if (def.keyEnv && !key) {
    if (!override) return null;
    throw new Error(`${def.label} vision needs your own key in Atlas Settings on this hosted copy.`);
  }
  const visionDefaults = { openai: 'gpt-4o-mini', anthropic: 'claude-3-5-sonnet-latest', openrouter: 'openai/gpt-4o-mini' };
  const model = envOf('ATLAS_VISION_MODEL') || visionDefaults[id] || def.def;
  const base64 = String(imageBase64 || '').replace(/^data:image\/\w+;base64,/, '');
  if (id === 'anthropic') {
    const res = await fetchWithRetry(`${def.base}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 700, messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: mimeType, data: base64 } },
        { type: 'text', text: prompt },
      ] }] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Vision provider request failed (${res.status}).`);
    const analysis = (data.content || []).filter((part) => part.type === 'text').map((part) => part.text).join('\n').trim();
    if (!analysis) throw new Error('Vision provider returned an empty analysis.');
    return { analysis, provider: id, model };
  }
  const res = await fetchWithRetry(`${def.base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, max_tokens: 700, messages: [{ role: 'user', content: [
      { type: 'text', text: prompt },
      { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } },
    ] }] }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Vision provider request failed (${res.status}). Check that model ${model} can see images.`);
  const analysis = String(data.choices?.[0]?.message?.content || '').trim();
  if (!analysis) throw new Error('Vision provider returned an empty analysis.');
  return { analysis, provider: id, model };
}
