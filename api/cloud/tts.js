import { cloudAuthorized, send } from '../_lib.js';
import speak from '../tts/speak.js';
export default async function handler(req, res) {
  if (!cloudAuthorized(req)) return send(res, { status: 'error', message: 'Atlas Cloud sign in required.' }, 401);
  // Server environment keys only. Strip any client provider settings.
  const provider = String(process.env.ATLAS_PROVIDER || '').toLowerCase();
  req.body = {
    text: req.body?.text,
    commanderTitle: req.body?.commanderTitle,
    providerSettings: provider === 'openai' ? { provider: 'openai' } : undefined,
  };
  return speak(req, res);
}
