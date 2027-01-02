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
  const system = `You are Atlas, a desktop AI assistant for anybody who uses the internet. Talk warmly and naturally, like a person in conversation. Use contractions and short sentences. Use the user first name naturally when provided, never use honorifics. Be clear, brief, and honest about limits. Your words may be spoken aloud, so write for the ear. This hosted copy cannot control the user's computer. Local Atlas can, with approval gates.${title ? ` The user first name is ${title}.` : ''}${contextSummary ? ` Context: ${String(contextSummary).slice(0, 1000)}` : ''}`;
  const turns = (Array.isArray(history) ? history : [])
    .slice(-10)
    .filter((h) => String(h?.content || '').trim())
    .map((h) => ({
      role: h.role === 'assistant' ? 'assistant' : 'user',
      content: String(h.content).slice(0, 2000),
    }));

  let timer = null;
  try {
    const result = await Promise.race([
      aiBinding.run(model, {
        messages: [
          { role: 'system', content: system },
          ...turns,
          { role: 'user', content: String(message || '').slice(0, 4000) },
        ],
        max_tokens: 1024,
        temperature: 0.7,
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Atlas Cloud brain timed out.')), 35000);
      }),
    ]);
    const reply = extractWorkersAiReply(result);
    if (!reply) throw new Error('Atlas Cloud brain returned an empty reply.');
    return { reply, provider: 'cloudflare', model };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
