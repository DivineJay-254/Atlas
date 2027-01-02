import { cloudProxy, hostedProviderChat, send } from '../_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const provider = String(req.body?.provider || '').toLowerCase();
  try {
    if (provider === 'local') return send(res, { status: 'success', ok: true, provider: 'local', message: 'Local mode works with no key. Voice uses your browser speech.' });
    if (provider === 'cloud') {
      const out = await cloudProxy('/api/cloud/chat', req.body, { message: 'Reply with exactly: OK', history: [], commanderTitle: 'Sir' });
      return send(res, { status: 'success', ok: true, provider: 'cloud', message: `Atlas Cloud works. You are signed in and no key was needed. Model: ${out.modelUsed || 'atlas-cloud'}.` });
    }
    const out = await hostedProviderChat('Reply with exactly: OK', 'Sir', req.body);
    if (!out) return send(res, { status: 'error', ok: false, message: 'Choose a provider first.' }, 400);
    return send(res, { status: 'success', ok: true, provider: out.provider, model: out.model, message: `${out.provider} key works, model ${out.model}. Save locally to use it. Your key stays in your browser.` });
  } catch (err) {
    return send(res, { status: 'error', ok: false, message: String(err?.message || err) }, 400);
  }
}
