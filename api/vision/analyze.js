import { hostedProviderVision, send } from '../_lib.js';
function dimensions(buf, mime) {
  try {
    if (mime.includes('png') && buf.length > 24) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (mime.includes('jpeg') || mime.includes('jpg')) {
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if ([0xc0,0xc1,0xc2].includes(marker)) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        i += 2 + len;
      }
    }
  } catch {}
  return null;
}
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const raw = String(req.body?.imageBase64 || '');
  const mime = String(req.body?.mimeType || (raw.match(/^data:([^;]+)/)?.[1]) || 'image/jpeg');
  const base64 = raw.includes(',') ? raw.split(',').pop() : raw;
  if (!base64) return send(res, { error: 'No image received. Capture or upload a frame first.' }, 400);
  const buf = Buffer.from(base64, 'base64');
  const dim = dimensions(buf, mime);
  const sizeKb = Math.max(1, Math.round(buf.length / 1024));
  try {
    const out = await hostedProviderVision({
      imageBase64: base64,
      mimeType: mime,
      prompt: String(req.body?.prompt || 'Analyze this image or screen capture. Identify what is visible, any errors or warnings, readable text that matters, and concise recommended actions in 1-3 crisp sentences.'),
      override: req.body?.providerSettings || null,
    });
    if (out) return send(res, { status: 'success', mode: 'vercel', analysis: out.analysis, modelUsed: `${out.provider}:${out.model}`, provider: out.provider, isNominal: false, isAlert: false, image: { width: dim?.width || null, height: dim?.height || null, sizeKb, mimeType: mime } });
  } catch { /* honest local fallback below */ }
  const analysis = `Vision capture received. ${dim ? `Image is ${dim.width} by ${dim.height} pixels. ` : ''}File size is about ${sizeKb} KB, format ${mime}. This hosted local fallback confirms capture and preview only. Naming objects or reading text needs a vision capable provider configured on the server, a bring your own key in Settings, or Atlas running locally.`;
  send(res, { status: 'success', mode: 'vercel', analysis, modelUsed: 'local-vision', isNominal: true, isAlert: false, image: { width: dim?.width || null, height: dim?.height || null, sizeKb, mimeType: mime } });
}
