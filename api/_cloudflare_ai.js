// Cloudflare Workers AI as the free Atlas Cloud brain.
//
// On Cloudflare Pages the AI binding arrives as env.AI in the Pages
// Function. The adapter hands it here. No API key is needed and no
// key is stored in the repo. The binding only runs behind signed in
// Atlas Cloud routes in the router, with rate limits, so guests and
// the public cannot spend the free allowance.
//
// Setup is in docs/CLOUDFLARE.md and docs/ATLAS_CLOUD.md. In short:
// add a Workers AI binding named AI to the Pages project for
// Production and Preview, then redeploy. wrangler.toml carries the
// same binding for Wrangler and local Pages development.

import { atlasSystemPrompt, compactHistory, generationSettings } from './_conversation.js';
import { parseSseDeltas } from './_stream.js';

export const DEFAULT_CLOUDFLARE_AI_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';

let aiBinding = null;

export function setCloudflareAiBinding(binding) {
  aiBinding = binding && typeof binding.run === 'function' ? binding : null;
  return Boolean(aiBinding);
}

export function hasCloudflareAiBinding() {
  return Boolean(aiBinding);
}

export function cloudflareAiModel() {
  return String(process.env.CLOUDFLARE_AI_MODEL || '').trim() || DEFAULT_CLOUDFLARE_AI_MODEL;
}

export function cloudflareAiStatus() {
  return {
    id: 'cloudflare',
    label: 'Atlas Cloud, Cloudflare Workers AI',
    configured: hasCloudflareAiBinding(),
    model: cloudflareAiModel(),
    keyEnv: null,
    modelEnv: 'CLOUDFLARE_AI_MODEL',
    note: hasCloudflareAiBinding()
      ? 'Free Workers AI brain is bound. Signed in users only, no key to paste.'
      : 'Workers AI binding AI is not present yet. Add it in Cloudflare Pages settings, then redeploy.',
  };
}

export function extractWorkersAiReply(result) {
  if (!result) return '';
  if (typeof result === 'string') return result.trim();
  const direct = result.response || result.result?.response || result.output_text;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const choice = result.choices?.[0]?.message?.content || result.choices?.[0]?.text;
  return typeof choice === 'string' ? choice.trim() : '';
}

export async function cloudflareAiChat(message, title = '', history = [], contextSummary = '') {
  if (!aiBinding) return null;
  const model = cloudflareAiModel();
  const system = atlasSystemPrompt({ title, contextSummary, hosted: true });
  const turns = compactHistory(history);
  const settings = generationSettings(message);

  let timer = null;
  try {
    const result = await Promise.race([
      aiBinding.run(model, {
        messages: [
          { role: 'system', content: system },
          ...turns,
          { role: 'user', content: String(message || '').slice(0, 4000) },
        ],
        max_tokens: settings.maxTokens,
        temperature: settings.temperature,
        top_p: settings.topP,
        repetition_penalty: settings.repetitionPenalty,
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Atlas Cloud brain timed out.')), settings.timeoutMs);
      }),
    ]);
    const reply = extractWorkersAiReply(result);
    if (!reply) throw new Error('Atlas Cloud brain returned an empty reply.');
    return { reply, provider: 'cloudflare', model };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Streaming Workers AI. Yields text deltas as the model produces
// them so Atlas can show and speak the first sentence without waiting
// for the whole reply. Falls back to one delta if a binding returns
// a plain object instead of a stream.
export async function* cloudflareAiChatStream(message, title = '', history = [], contextSummary = '') {
  if (!aiBinding) return;
  const model = cloudflareAiModel();
  const system = atlasSystemPrompt({ title, contextSummary, hosted: true });
  const settings = generationSettings(message);
  const result = await aiBinding.run(model, {
    messages: [
      { role: 'system', content: system },
      ...compactHistory(history),
      { role: 'user', content: String(message || '').slice(0, 4000) },
    ],
    max_tokens: settings.maxTokens,
    temperature: settings.temperature,
    top_p: settings.topP,
    repetition_penalty: settings.repetitionPenalty,
    stream: true,
  });
  if (result && (typeof result.getReader === 'function' || Symbol.asyncIterator in Object(result))) {
    let any = false;
    for await (const delta of parseSseDeltas(result)) {
      any = true;
      yield { delta, provider: 'cloudflare', model };
    }
    if (!any) throw new Error('Atlas Cloud brain returned an empty reply.');
    return;
  }
  const reply = extractWorkersAiReply(result);
  if (!reply) throw new Error('Atlas Cloud brain returned an empty reply.');
  yield { delta: reply, provider: 'cloudflare', model };
}
