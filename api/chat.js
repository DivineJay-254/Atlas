import { briefing, focusFrom, hostedNote, send } from './_lib.js';
export default function handler(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const text = String(req.body?.message || '');
  const lower = text.toLowerCase();
  const title = req.body?.commanderTitle || 'Sir';
  if (/(system| cpu| ram|memory)/.test(lower)) {
    return send(res, { reply: `System check, ${title}. ${hostedNote} Your browser can still show core count, device memory estimate, battery if available, and online status in the header.`, mode: 'vercel', localComputer: false, specs: null, toolCalls: [], modelUsed: 'vercel-local' });
  }
  if (lower.includes('briefing')) return send(res, { reply: briefing(), mode: 'vercel', specs: null, toolCalls: [], modelUsed: 'vercel-local' });
  if (lower.includes('focus') || lower.includes('work protocol')) {
    const stop = lower.includes('stop');
    const minutes = Number(lower.match(/(\d{1,3})\s*(min|minute)/)?.[1] || 25);
    const focus = focusFrom(stop ? { action: 'stop' } : { durationMinutes: minutes });
    return send(res, { reply: stop ? `Focus stopped, ${title}.` : `Work focus started, ${title}. ${focus.durationMinutes} minute timer is running in your browser.`, focus, toolCalls: [], modelUsed: 'vercel-local' });
  }
  if (/(computer control|control status|emergency stop|organize preview|preview organize|data tools)/.test(lower)) return send(res, { reply: `Computer control needs Atlas running locally on your computer, ${title}. This hosted copy cannot see your screen, move your mouse, type, or organize your files. Run Atlas locally on Windows, macOS, or full Linux for full control. Data tools and email drafts work in the local server API.`, mode: 'vercel', localComputer: false, toolCalls: [], modelUsed: 'vercel-local' });
  if (/(vision|camera|screen)/.test(lower)) return send(res, { reply: `Computer vision is ready, ${title}. Tap Computer Vision, allow camera or screen share, then tap Analyze. Hosted fallback confirms capture. Object naming needs a configured Gemini key.`, toolCalls: [], modelUsed: 'vercel-local' });
  if (/(hello|hi|hey)/.test(lower)) return send(res, { reply: `Hello, ${title}. Atlas hosted copy is ready. System check, briefing, focus, and vision capture work here. Full computer control needs Atlas running locally.`, toolCalls: [], modelUsed: 'vercel-local' });
  if (lower.includes('time')) return send(res, { reply: `It is ${new Date().toLocaleTimeString('en-CA', { timeZone: 'America/Halifax' })} in Halifax, ${title}.`, toolCalls: [], modelUsed: 'vercel-local' });
  return send(res, { reply: `I can help with system check, morning briefing, focus timer, and vision capture in this hosted copy, ${title}. Full AI answers and computer control need a Gemini key configured on Vercel or Atlas running locally.`, toolCalls: [], modelUsed: 'vercel-local' });
}
