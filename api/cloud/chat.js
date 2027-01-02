import { cloudAuthorized, hostedProviderChat, hostedProviderStatus, send } from '../_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  if (!cloudAuthorized(req)) return send(res, { status: 'error', message: 'Atlas Cloud sign in required. This endpoint is not open to the public.' }, 401);
  const message = String(req.body?.message || '').trim().slice(0, 4000);
  if (!message) return send(res, { status: 'error', message: 'Message required.' }, 400);
  const status = hostedProviderStatus();
  if (status.selected === 'local') return send(res, { status: 'error', message: 'Atlas Cloud has no AI provider configured on the server yet.' }, 503);
  try {
    const title = req.body?.commanderTitle === 'Madam' ? 'Madam' : 'Sir';
    const out = await hostedProviderChat(message, title);
    if (!out) return send(res, { status: 'error', message: 'Atlas Cloud has no AI provider configured on the server yet.' }, 503);
    return send(res, { status: 'success', reply: out.reply, modelUsed: `${out.provider}:${out.model}`, provider: 'cloud' });
  } catch (err) {
    return send(res, { status: 'error', message: String(err?.message || err) }, 502);
  }
}
