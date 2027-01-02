import { briefing, cloudProxy, demoResult, focusFrom, hostedNote, hostedProviderChat, hostedProviderStatus, hostedSkills, normalizeSpeech, send } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const startedAt = Date.now();
  const original = String(req.body?.originalMessage || req.body?.message || '');
  const text = normalizeSpeech(String(req.body?.message || ''));
  const lower = text.toLowerCase();
  const title = req.body?.commanderTitle || 'Sir';
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
  const contextSummary = String(req.body?.context?.summary || '').slice(0, 1000);
  const done = (payload) => send(res, {
    ...payload,
    understoodAs: text,
    context: { summary: contextSummary },
    workingStatus: { label: 'Done', elapsedMs: Date.now() - startedAt },
  });

  if (/^(hi|hello|hey)\b/.test(lower)) return done({ reply: `Hello, ${title}. Talk to me in normal words. I can brief you, time focus, run the demo, and help online. Local Atlas can also control your computer with approval.`, toolCalls: [], modelUsed: 'local-mode' });
  if (/^(thank you|thanks)\b/.test(lower)) return done({ reply: `You are welcome, ${title}. Tell me the next thing and I will keep going.`, toolCalls: [], modelUsed: 'local-mode' });
  if (/\bwhat time\b|\btime is it\b/.test(lower)) return done({ reply: `It is ${new Date().toLocaleTimeString('en-CA', { timeZone: 'America/Halifax' })} in Halifax, ${title}.`, toolCalls: [], modelUsed: 'local-mode' });
  if (/\bwhere were we\b|\bwhat were we doing\b/.test(lower)) return done({ reply: contextSummary ? `Here is where we are, ${title}. ${contextSummary}` : `We are starting fresh, ${title}. Tell me your goal in normal words.`, toolCalls: [], modelUsed: 'local-mode' });
  if (/(which (ai )?provider|ai providers|provider status|what model|which model)/.test(lower)) {
    const s = hostedProviderStatus();
    return done({ reply: s.selected === 'local' ? `Atlas hosted copy is in local mode, ${title}. Providers are OpenAI, Atlas Cloud, OpenRouter, Claude, Ollama, and local. Atlas Cloud is recommended: sign in, no key.` : `Atlas is using ${s.selectedLabel}, model ${s.model}, ${title}.`, providers: s, toolCalls: [], modelUsed: 'local-mode' });
  }
  if (/(run (the )?demo|demo mode)/.test(lower)) { const demo = demoResult(); return done({ reply: demo.summary, demo, toolCalls: [], modelUsed: 'local-mode' }); }
  if (/(what can you do|your skills|list (your )?skills)/.test(lower)) return done({ reply: `Here is what I can do, ${title}: ${hostedSkills.join(', ')}. Talk in normal words. Say run demo to watch a full task.`, skills: hostedSkills, toolCalls: [], modelUsed: 'local-mode' });
  if (/(make a plan|plan to|run the plan)/.test(lower)) return done({ reply: `Planning with approval gates runs in local Atlas, ${title}. This hosted copy cannot see your screen or control your computer. Run Atlas locally, then tell me your goal in normal words.`, mode: 'vercel', localComputer: false, toolCalls: [], modelUsed: 'local-mode' });
  if (/(system| cpu| ram|memory)/.test(lower)) return done({ reply: `System check, ${title}. ${hostedNote} Your browser can still show core count, device memory estimate, battery if available, and online status in the header.`, mode: 'vercel', localComputer: false, specs: null, toolCalls: [], modelUsed: 'local-mode' });
  if (lower.includes('briefing')) return done({ reply: briefing(), mode: 'vercel', specs: null, toolCalls: [], modelUsed: 'local-mode' });
  if (lower.includes('focus') || lower.includes('work protocol')) {
    const stop = lower.includes('stop');
    const minutes = Number(lower.match(/(\d{1,3})\s*(min|minute)/)?.[1] || 25);
    const focus = focusFrom(stop ? { action: 'stop' } : { durationMinutes: minutes });
    return done({ reply: stop ? `Focus stopped, ${title}.` : `Work focus started, ${title}. ${focus.durationMinutes} minute timer is running in your browser.`, focus, toolCalls: [], modelUsed: 'local-mode' });
  }
  if (/(computer control|control status|emergency stop|organize|preview.*downloads|data tools)/.test(lower)) return done({ reply: `Computer control needs Atlas running locally on your computer, ${title}. This hosted copy cannot see your screen, move your mouse, type, or organize your files. Run Atlas locally on Windows, macOS, or full Linux for full control.`, mode: 'vercel', localComputer: false, toolCalls: [], modelUsed: 'local-mode' });
  if (/(vision|camera|screen)/.test(lower)) return done({ reply: `Computer vision is ready, ${title}. Tap Computer Vision, allow camera or screen share, then tap Analyze. Hosted fallback confirms capture. Object naming needs OpenAI, Atlas Cloud, Claude, or OpenRouter configured.`, toolCalls: [], modelUsed: 'local-mode' });

  let providerNote = '';
  try {
    const settings = req.body?.providerSettings;
    if (String(settings?.provider || '').toLowerCase() === 'cloud') {
      const out = await cloudProxy('/api/cloud/chat', settings, { message: text, history, context: { summary: contextSummary }, commanderTitle: title });
      return done({ reply: out.reply, toolCalls: [], modelUsed: out.modelUsed || 'atlas-cloud', provider: 'cloud' });
    }
    const out = await hostedProviderChat(text, title, settings, history, contextSummary);
    if (out) return done({ reply: out.reply, toolCalls: [], modelUsed: `${out.provider}:${out.model}`, provider: out.provider });
  } catch (err) {
    providerNote = ` ${String(err?.message || err)} I recovered in local mode instead of stopping.`;
  }
  return done({
    reply: `I understand, ${title}. In this hosted copy I can run the demo, briefing, focus timer, and vision capture now. For full AI answers, use Atlas Cloud by signing in, or configure OpenAI, Claude, or OpenRouter. Computer control needs Atlas running locally.${providerNote}`,
    toolCalls: [], modelUsed: 'local-mode', recovered: Boolean(providerNote),
    originalMessage: original,
  });
}
