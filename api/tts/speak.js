import { cloudProxy, send } from '../_lib.js';
// Provider voice when a key is present, Atlas Cloud voice when signed in.
// Otherwise 503 and the browser speech fallback speaks, with no key needed.
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const text = String(req.body?.text || '').replace(/[*#`_]/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);
  if (!text) return send(res, { error: 'Text required' }, 400);
  const settings = req.body?.providerSettings || {};
  const provider = String(settings.provider || '').toLowerCase();
  const title = req.body?.commanderTitle === 'Madam' ? 'Madam' : 'Sir';
  try {
    if (provider === 'cloud') {
      const out = await cloudProxy('/api/cloud/tts', settings, { text, commanderTitle: title });
      if (out?.audio) {
        res.setHeader('Content-Type', out.contentType || 'audio/mpeg');
        res.setHeader('Cache-Control', 'no-cache');
        return res.status(200).send(out.audio);
      }
    }
    const openAiKey = provider === 'openai'
      ? String(settings.apiKey || '').trim() || String(process.env.OPENAI_API_KEY || '').trim()
      : '';
    if (openAiKey) {
      const speech = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openAiKey}` },
        body: JSON.stringify({ model: process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts', voice: title === 'Madam' ? 'nova' : 'onyx', input: text, response_format: 'mp3' }),
      });
      if (speech.ok) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'no-cache');
        return res.status(200).send(Buffer.from(await speech.arrayBuffer()));
      }
    }
  } catch { /* browser voice fallback */ }
  return send(res, { error: 'Local voice mode. Use browser speech synthesis.' }, 503);
}
