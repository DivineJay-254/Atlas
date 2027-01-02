import { briefing, cloudProxy, demoResult, focusFrom, hostedNote, hostedProviderChat, hostedProviderStatus, hostedSkills, send } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const text = String(req.body?.message || '');
  const lower = text.toLowerCase();
  const title = req.body?.commanderTitle || 'Sir';
  if (/(which (ai )?provider|ai providers|provider status|what model|which model)/.test(lower)) { const s = hostedProviderStatus(); return send(res, { reply: s.selected === 'local' ? `Atlas hosted copy is in local mode, ${title}. Choose Gemini, OpenAI, Anthropic Claude, OpenRouter, or Groq in the server environment for full AI answers. Ollama needs local Atlas.` : `Atlas is using ${s.selectedLabel}, model ${s.model}, ${title}.`, providers: s, toolCalls: [], modelUsed: 'vercel-local' }); }
  if (/(run (the )?demo|demo mode|show me a demo)/.test(lower)) { const demo = demoResult(); return send(res, { reply: demo.summary, demo, toolCalls: [], modelUsed: 'vercel-local' }); }
  if (/(what can you do|your skills|list (your )?skills)/.test(lower)) return send(res, { reply: `Here is what I can do, ${title}: ${hostedSkills.join(', ')}. Say run demo to watch a full data task.`, skills: hostedSkills, toolCalls: [], modelUsed: 'vercel-local' });
  if (/(make a plan|plan to|run the plan)/.test(lower)) return send(res, { reply: `Planning with approval gates runs in local Atlas, ${title}. This hosted copy cannot see your screen or control your computer. Run Atlas locally, then say make a plan and give me the goal.`, mode: 'vercel', localComputer: false, toolCalls: [], modelUsed: 'vercel-local' });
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
  try {
    const settings = req.body?.providerSettings;
    if (String(settings?.provider || '').toLowerCase() === 'cloud') {
      const out = await cloudProxy('/api/cloud/chat', settings, { message: text, history: [], commanderTitle: title });
      return send(res, { reply: out.reply, toolCalls: [], modelUsed: out.modelUsed || 'atlas-cloud', provider: 'cloud' });
    }
    const out = await hostedProviderChat(text, title, settings);
    if (out) return send(res, { reply: out.reply, toolCalls: [], modelUsed: `${out.provider}:${out.model}`, provider: out.provider });
  } catch (err) {
    return send(res, { reply: `${String(err?.message || err)} I can still help with demo, briefing, focus timer, and vision capture here, ${title}.`, toolCalls: [], modelUsed: 'vercel-local' });
  }
  return send(res, { reply: `I can help with demo, system check, morning briefing, focus timer, and vision capture in this hosted copy, ${title}. For full AI answers, configure a provider in the server environment: Gemini, OpenAI, Anthropic Claude, OpenRouter, or Groq. Computer control needs Atlas running locally.`, toolCalls: [], modelUsed: 'vercel-local' });
}
