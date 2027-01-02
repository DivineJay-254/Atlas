// Single hosted API router for Vercel and Cloudflare Pages.
//
// Vercel Hobby allows at most 12 serverless functions per deployment.
// Atlas previously shipped one file per endpoint (25 functions), which
// fails that limit. Every hosted endpoint now lives here as a plain
// handler. On Vercel, api/[...path].js is the only function file.
// On Cloudflare Pages, functions/api/[[path]].js adapts the same
// router. Both pass
// each request to routeApiRequest below, so public paths such as
// /api/chat and /api/cloud/health keep working unchanged.
//
// Files starting with an underscore are not deployed as functions,
// so this module and _lib.js do not count toward the limit.

import {
  betaInfo, briefing, cloudAuthorized, cloudProxy, connectionStatus,
  demoResult, focusFrom, hostedMode, hostedNote, hostedProviderChat, hostedProviderChatStream,
  hostedProviderStatus, hostedProviderVision, hostedSkills, hostedSystem,
  normalizeSpeech, send,
} from './_lib.js';
import { accountHashId, adminStats, recordAccountLogin, verifyProviderToken } from './_accounts.js';
import { hasCloudflareAiBinding } from './_cloudflare_ai.js';
import { applySecurityHeaders, cleanString, isPlainObject, isValidEmail, rateLimit, recordAuditEvent } from './_security.js';
import { betaStoreInfo, saveBetaFeedback, saveBetaInterest } from './_beta.js';
import { calendarList, disconnectGoogle, gmailDraft, gmailList, gmailRead, googleCallback, googleStatusFor, startGoogleConnection } from './_google.js';
import { disconnectMicrosoft, microsoftCalendarList, microsoftCallback, microsoftStatusFor, outlookDraft, outlookList, outlookRead, startMicrosoftConnection } from './_microsoft.js';

export const ATLAS_BUILD_VERSION = '2027.01.02.17';
export const ATLAS_VOICE_VERSION = 3;


// /api/alerts
function alerts(req, res) { send(res, { alerts: [] }); }


// /api/atlas/skills
function atlasSkills(req, res) {
  send(res, { status: 'success', mode: hostedMode(), skills: hostedSkills.map((name) => ({ name })), note: 'Skills marked local Atlas need Atlas running on your computer. This hosted copy cannot control your desktop.' });
}


// /api/beta
function beta(req, res) { send(res, betaInfo()); }


// /api/beta/interest
async function betaInterest(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const email = cleanString(req.body?.email, 254);
  if (email && !isValidEmail(email)) return send(res, { status: 'error', message: 'That email address does not look valid.' }, 400);
  if (cleanString(req.body?.name, 200).length > 120) return send(res, { status: 'error', message: 'That name is too long.' }, 400);
  const out = await saveBetaInterest({
    name: req.body?.name, email, platform: req.body?.platform, useCase: req.body?.useCase,
  });
  send(res, {
    status: 'success', hosted: true, stored: out.stored, store: betaStoreInfo(),
    message: out.stored
      ? 'Beta interest saved. Thank you for testing Atlas.'
      : 'Beta interest received, but this hosted copy has no durable store yet, so it was not saved. Run Atlas locally to keep your beta record on your computer.',
  });
}


// /api/briefing/morning
function morningBriefing(req, res) {
  const message = briefing();
  send(res, { status: 'success', mode: hostedMode(), hosted: true, localComputer: false, briefing: message, message, specs: null, note: hostedNote, focus: { active: false, remainingSeconds: 0 } });
}


// Signed in Atlas Cloud brain. Cloudflare Workers AI first, then a
// server provider such as OpenRouter if configured, then the caller
// falls back to local mode. Guests never reach the free brain.
async function signedInCloudChat(req, settings, message, title, history, contextSummary) {
  const token = String(settings?.authToken || req.body?.authToken || '').trim();
  const authReq = {
    headers: { ...(req.headers || {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: req.body || {},
  };
  const identity = await verifyProviderToken(authReq);
  if (!identity.ok || identity.admin) {
    const error = new Error('Sign in to use Atlas Cloud. Local mode still works without sign in.');
    error.status = 401;
    throw error;
  }
  const userKey = accountHashId(identity.provider, identity.subject);
  const limitReq = { headers: { 'cf-connecting-ip': userKey } };
  const minute = rateLimit(limitReq, 'cloud-user-minute', 20, 60_000);
  const day = rateLimit(limitReq, 'cloud-user-day', 300, 24 * 60 * 60_000);
  if (!minute.allowed || !day.allowed) {
    const error = new Error('Atlas Cloud is taking a short break for your account. Please wait a moment, or use local mode.');
    error.status = 429;
    error.retryAfterSeconds = Math.max(minute.retryAfterSeconds, day.retryAfterSeconds);
    throw error;
  }
  let cloudflareError = null;
  if (hasCloudflareAiBinding()) {
    try {
      const out = await hostedProviderChat(message, title, { provider: 'cloudflare' }, history, contextSummary, { allowServerKey: true });
      if (out) return out;
    } catch (err) {
      cloudflareError = err;
    }
  }
  const fallbackId = ['openrouter', 'openai', 'anthropic'].find((id) => {
    const envName = id === 'openrouter' ? 'OPENROUTER_API_KEY' : id === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY';
    return Boolean(String(process.env[envName] || '').trim());
  });
  if (fallbackId) {
    const out = await hostedProviderChat(message, title, { provider: fallbackId }, history, contextSummary, { allowServerKey: true });
    if (out) return { ...out, fallbackFrom: cloudflareError ? 'cloudflare' : undefined };
  }
  if (cloudflareError) throw cloudflareError;
  const error = new Error('Atlas Cloud brain is not set up on this deployment yet. Add the Workers AI binding named AI in Cloudflare Pages, then redeploy. Local mode still works.');
  error.status = 503;
  throw error;
}

// Streaming version of signedInCloudChat. Auth and rate limits are
// checked before the first delta, and provider fallback only happens
// before any text has been yielded, so a reply never restarts midway.
async function* signedInCloudChatStream(req, settings, message, title, history, contextSummary) {
  const token = String(settings?.authToken || req.body?.authToken || '').trim();
  const authReq = {
    headers: { ...(req.headers || {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: req.body || {},
  };
  const identity = await verifyProviderToken(authReq);
  if (!identity.ok || identity.admin) {
    const error = new Error('Sign in to use Atlas Cloud. Local mode still works without sign in.');
    error.status = 401;
    throw error;
  }
  const userKey = accountHashId(identity.provider, identity.subject);
  const limitReq = { headers: { 'cf-connecting-ip': userKey } };
  const minute = rateLimit(limitReq, 'cloud-user-minute', 20, 60_000);
  const day = rateLimit(limitReq, 'cloud-user-day', 300, 24 * 60 * 60_000);
  if (!minute.allowed || !day.allowed) {
    const error = new Error('Atlas Cloud is taking a short break for your account. Please wait a moment, or use local mode.');
    error.status = 429;
    error.retryAfterSeconds = Math.max(minute.retryAfterSeconds, day.retryAfterSeconds);
    throw error;
  }
  let cloudflareError = null;
  if (hasCloudflareAiBinding()) {
    let yielded = false;
    try {
      for await (const part of hostedProviderChatStream(message, title, { provider: 'cloudflare' }, history, contextSummary, { allowServerKey: true })) {
        yielded = true;
        yield part;
      }
      if (yielded) return;
    } catch (err) {
      if (yielded) throw err;
      cloudflareError = err;
    }
  }
  const fallbackId = ['openrouter', 'openai', 'anthropic'].find((id) => {
    const envName = id === 'openrouter' ? 'OPENROUTER_API_KEY' : id === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY';
    return Boolean(String(process.env[envName] || '').trim());
  });
  if (fallbackId) {
    let yielded = false;
    for await (const part of hostedProviderChatStream(message, title, { provider: fallbackId }, history, contextSummary, { allowServerKey: true })) {
      yielded = true;
      yield { ...part, fallbackFrom: cloudflareError ? 'cloudflare' : undefined };
    }
    if (yielded) return;
  }
  if (cloudflareError) throw cloudflareError;
  const error = new Error('Atlas Cloud brain is not set up on this deployment yet. Add the Workers AI binding named AI in Cloudflare Pages, then redeploy. Local mode still works.');
  error.status = 503;
  throw error;
}

// /api/chat
async function chat(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const startedAt = Date.now();
  if (typeof req.body?.message !== 'string' || !req.body.message.trim()) return send(res, { status: 'error', message: 'Message required.' }, 400);
  if (req.body.message.length > 4000) return send(res, { status: 'error', message: 'That message is too long. Please shorten it and try again.' }, 413);
  const original = String(req.body?.originalMessage || req.body?.message || '').slice(0, 4000);
  const text = normalizeSpeech(String(req.body?.message || ''));
  const lower = text.toLowerCase();
  const title = String(req.body?.userFirstName || '').trim().slice(0, 40);
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
  const contextSummary = String(req.body?.context?.summary || '').slice(0, 1000);
  const wantsStream = req.body?.stream === true;
  let streamOpen = false;
  const emitStream = (event, data) => {
    if (!streamOpen) {
      streamOpen = true;
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Accel-Buffering', 'no');
    }
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const done = (payload) => {
    const full = {
      ...payload,
      understoodAs: text,
      context: { summary: contextSummary },
      workingStatus: { label: 'Done', elapsedMs: Date.now() - startedAt },
    };
    if (wantsStream) {
      emitStream('done', full);
      return res.end();
    }
    return send(res, full);
  };

  if (/^(hi|hello|hey|good morning|good afternoon|good evening)[.! ]*$/.test(lower)) { const greetings = [`Hey${title ? ` ${title}` : ''}, good to see you. What are we doing today?`, `Hey${title ? ` ${title}` : ''}, I'm glad you're here. What can I help with?`, `Hi${title ? ` ${title}` : ''}, good to see you again. What's on your mind?`]; return done({ reply: greetings[new Date().getDate() % greetings.length], toolCalls: [], modelUsed: 'local-mode' }); }
  if (/^(thank you|thanks|thanks a lot|thank you so much)[.! ]*$/.test(lower)) return done({ reply: `You're welcome. What's next? I'm happy to keep going.`, toolCalls: [], modelUsed: 'local-mode' });
  if (/\bwhat time\b|\btime is it\b/.test(lower)) return done({ reply: `It is ${new Date().toLocaleTimeString('en-CA', { timeZone: 'America/Halifax' })} in Halifax.`, toolCalls: [], modelUsed: 'local-mode' });
  if (/\bwhere were we\b|\bwhat were we doing\b/.test(lower)) return done({ reply: contextSummary ? `Here is where we are. ${contextSummary}` : `We are starting fresh. Tell me your goal in normal words.`, toolCalls: [], modelUsed: 'local-mode' });
  if (/(which (ai )?provider|ai providers|provider status|what model|which model)/.test(lower)) {
    const s = hostedProviderStatus();
    return done({ reply: s.selected === 'local' ? `Atlas hosted copy is in local mode. Providers are OpenAI, Atlas Cloud, OpenRouter, Claude, Ollama, and local. Atlas Cloud is recommended: sign in, no key.` : `Atlas is using ${s.selectedLabel}, model ${s.model}.`, providers: s, toolCalls: [], modelUsed: 'local-mode' });
  }
  if (/(run (the )?demo|demo mode)/.test(lower)) { const demo = demoResult(); return done({ reply: demo.summary, demo, toolCalls: [], modelUsed: 'local-mode' }); }
  if (/(what can you do|your skills|list (your )?skills)/.test(lower)) return done({ reply: `Here is what I can do: ${hostedSkills.join(', ')}. Talk in normal words. Say run demo to watch a full task.`, skills: hostedSkills, toolCalls: [], modelUsed: 'local-mode' });
  if (/^(make a plan|create a plan|run the plan|start the plan)\b/.test(lower)) return done({ reply: `Planning with approval gates runs in local Atlas. This hosted copy cannot see your screen or control your computer. Run Atlas locally, then tell me your goal in normal words.`, mode: hostedMode(), localComputer: false, toolCalls: [], modelUsed: 'local-mode' });
  if (/(system check|check my (system|computer|laptop)|cpu|ram|how much memory)/.test(lower)) return done({ reply: `System check. ${hostedNote} Your browser can still show core count, device memory estimate, battery if available, and online status in the header.`, mode: hostedMode(), localComputer: false, specs: null, toolCalls: [], modelUsed: 'local-mode' });
  if (/\b(morning briefing|daily briefing|brief me|activate morning briefing)\b/.test(lower)) return done({ reply: briefing(), mode: hostedMode(), specs: null, toolCalls: [], modelUsed: 'local-mode' });
  if (/\b(start|stop|activate)? ?(focus|work protocol|deep work)( timer| session)?\b/.test(lower) && lower.split(/\s+/).length <= 8) {
    const stop = lower.includes('stop');
    const minutes = Number(lower.match(/(\d{1,3})\s*(min|minute)/)?.[1] || 25);
    const focus = focusFrom(stop ? { action: 'stop' } : { durationMinutes: minutes });
    return done({ reply: stop ? `Okay, focus timer stopped.` : `Okay, focus time. I've set ${focus.durationMinutes} minutes for you.`, focus, toolCalls: [], modelUsed: 'local-mode' });
  }
  if (/(computer control|control status|emergency stop|organize (my )?(downloads|files)|preview.*downloads|open data tools)/.test(lower)) return done({ reply: `For that part, Atlas needs to be running right on your computer. From this hosted copy I can't see your screen or move your mouse. Run Atlas locally on Windows, macOS, or full Linux, and I can help hands on, with your okay at each step.`, mode: hostedMode(), localComputer: false, toolCalls: [], modelUsed: 'local-mode' });
  if (/(computer vision|analyze (the )?(screen|camera|image)|what do you see|look at (my )?screen|open (the )?camera)/.test(lower)) return done({ reply: `I'm ready to look. Tap Computer Vision, allow your camera or screen, then tap Analyze and I'll tell you what I see.`, toolCalls: [], modelUsed: 'local-mode' });

  if (/^(connect|check|read|open|show|draft|reply to).*(email|gmail|inbox|calendar)|^(email|calendar) (check|status)$/.test(lower)) return done({ reply: `I can help with that once Google is connected. Open Settings, then Email and calendar, and tap Connect Google. I can read your Gmail and Calendar and create drafts for your review. I never send mail or change events without your approval.`, toolCalls: [], modelUsed: 'local-mode' });
  let providerNote = '';
  let streamedReply = '';
  let streamedMeta = null;
  try {
    const settings = req.body?.providerSettings;
    const wantsCloud = String(settings?.provider || '').toLowerCase() === 'cloud'
      || (!settings && Boolean(req.body?.authToken) && hasCloudflareAiBinding());
    if (wantsCloud) {
      if (String(settings?.cloudUrl || '').trim()) {
        const out = await cloudProxy('/api/cloud/chat', settings, { message: text, history, context: { summary: contextSummary }, userFirstName: title });
        return done({ reply: out.reply, toolCalls: [], modelUsed: out.modelUsed || 'atlas-cloud', provider: 'cloud' });
      }
      if (wantsStream) {
        for await (const part of signedInCloudChatStream(req, settings, text, title, history, contextSummary)) {
          streamedReply += part.delta;
          streamedMeta = part;
          emitStream('delta', { delta: part.delta, reply: streamedReply });
        }
        return done({ reply: streamedReply, toolCalls: [], modelUsed: streamedMeta ? `${streamedMeta.provider}:${streamedMeta.model}` : 'atlas-cloud', provider: 'cloud', streamed: true });
      }
      const out = await signedInCloudChat(req, settings, text, title, history, contextSummary);
      return done({ reply: out.reply, toolCalls: [], modelUsed: `${out.provider}:${out.model}`, provider: 'cloud' });
    }
    if (wantsStream) {
      for await (const part of hostedProviderChatStream(text, title, settings, history, contextSummary)) {
        streamedReply += part.delta;
        streamedMeta = part;
        emitStream('delta', { delta: part.delta, reply: streamedReply });
      }
      if (streamedMeta) return done({ reply: streamedReply, toolCalls: [], modelUsed: `${streamedMeta.provider}:${streamedMeta.model}`, provider: streamedMeta.provider, streamed: true });
    } else {
      const out = await hostedProviderChat(text, title, settings, history, contextSummary);
      if (out) return done({ reply: out.reply, toolCalls: [], modelUsed: `${out.provider}:${out.model}`, provider: out.provider });
    }
  } catch (err) {
    if (streamedReply) {
      return done({ reply: streamedReply, toolCalls: [], modelUsed: streamedMeta ? `${streamedMeta.provider}:${streamedMeta.model}` : 'atlas-cloud', provider: 'cloud', streamed: true, recovered: true });
    }
    providerNote = ` ${String(err?.message || err)} I recovered in local mode instead of stopping.`;
  }
  return done({
    reply: `I heard you. I need you signed in before I can think that through properly here, because the free Atlas Cloud brain is for signed in users. Sign in and ask me again, and I will pick it up from there.${providerNote}`,
    toolCalls: [], modelUsed: 'local-mode', recovered: Boolean(providerNote),
    originalMessage: original,
  });
}


// /api/cloud/chat
async function cloudChat(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const message = String(req.body?.message || '').trim().slice(0, 4000);
  if (!message) return send(res, { status: 'error', message: 'Message required.' }, 400);
  const title = String(req.body?.userFirstName || '').trim().slice(0, 40);
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
  const contextSummary = String(req.body?.context?.summary || '').slice(0, 1000);
  try {
    if (cloudAuthorized(req)) {
      // Operator gateway path. Workers AI first, server provider fallback.
      let out = null;
      if (hasCloudflareAiBinding()) {
        out = await hostedProviderChat(message, title, { provider: 'cloudflare' }, history, contextSummary, { allowServerKey: true }).catch(() => null);
      }
      if (!out) out = await hostedProviderChat(message, title, null, history, contextSummary, { allowServerKey: true });
      if (!out) return send(res, { status: 'error', message: 'Atlas Cloud has no AI provider configured on the server yet.' }, 503);
      return send(res, { status: 'success', reply: out.reply, modelUsed: `${out.provider}:${out.model}`, provider: 'cloud' });
    }
    const out = await signedInCloudChat(req, req.body?.providerSettings || {}, message, title, history, contextSummary);
    return send(res, { status: 'success', reply: out.reply, modelUsed: `${out.provider}:${out.model}`, provider: 'cloud' });
  } catch (err) {
    const status = Number(err?.status) || 502;
    if (status === 429 && err?.retryAfterSeconds) res.setHeader('Retry-After', String(err.retryAfterSeconds));
    return send(res, { status: 'error', message: String(err?.message || err) }, status);
  }
}

// /api/cloud/health
function cloudHealth(req, res) {
  const provider = hostedProviderStatus();
  const cloudTokenConfigured = Boolean(String(process.env.ATLAS_CLOUD_TOKEN || '').trim());
  send(res, {
    status: 'ok', service: 'atlas-cloud', mode: hostedMode(),
    provider: provider.selected, providerLabel: provider.selectedLabel,
    providerConfigured: provider.configured, model: provider.model,
    cloudTokenConfigured,
    readyForUsers: hasCloudflareAiBinding() || (provider.selected !== 'local' && provider.configured && cloudTokenConfigured),
    note: hasCloudflareAiBinding() ? 'Free Cloudflare Workers AI brain is bound for signed in users, with per user rate limits and local fallback.' : 'Users sign in and never handle a key. Add the Workers AI binding named AI, or a server provider with a billing cap.',
    timestamp: new Date().toISOString(),
  });
}


// /api/cloud/tts
async function cloudTts(req, res) {
  if (!cloudAuthorized(req)) return send(res, { status: 'error', message: 'Atlas Cloud sign in required.' }, 401);
  // Server environment keys only. Strip any client provider settings.
  const provider = String(process.env.ATLAS_PROVIDER || '').toLowerCase();
  req.body = {
    text: req.body?.text,
    userFirstName: req.body?.userFirstName,
    providerSettings: provider === 'openai' ? { provider: 'openai' } : undefined,
  };
  req._allowServerKey = true;
  return ttsSpeak(req, res);
}


// /api/connections
async function connections(req, res) {
  const status = connectionStatus();
  const google = await googleStatusFor(req);
  const microsoft = await microsoftStatusFor(req);
  send(res, {
    ...status,
    note: 'Google and Microsoft can connect with your approval when configured. Atlas reads and drafts only. Sending mail and changing calendar events always need your approval, and Atlas has no send endpoint.',
    providers: status.providers.map((p) => (p.id === 'google' ? google : p.id === 'microsoft' ? microsoft : p)),
  });
}

async function googleStart(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const out = await startGoogleConnection(req);
  return send(res, out.body, out.status);
}

async function googleCallbackRoute(req, res) {
  const url = new URL(req.url || '/', 'http://atlas.local');
  const out = await googleCallback(Object.fromEntries(url.searchParams.entries()));
  const target = out.ok ? '/?connection=google_connected' : `/?connection=google_error&message=${encodeURIComponent(out.message || 'Google connection failed.')}`;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', target);
  if (typeof res.redirect === 'function') return res.redirect(302, target);
  res.status(302);
  return res.end();
}

async function googleDisconnect(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const out = await disconnectGoogle(req);
  return send(res, out.body, out.status);
}

async function googleGmail(req, res) {
  const out = await gmailList(req);
  return send(res, out.body, out.status);
}

async function googleGmailMessage(req, res) {
  const out = await gmailRead(req);
  return send(res, out.body, out.status);
}

async function googleGmailDraft(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const out = await gmailDraft(req);
  return send(res, out.body, out.status);
}

async function googleCalendar(req, res) {
  const out = await calendarList(req);
  return send(res, out.body, out.status);
}

async function microsoftStart(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const out = await startMicrosoftConnection(req);
  return send(res, out.body, out.status);
}

async function microsoftCallbackRoute(req, res) {
  const url = new URL(req.url || '/', 'http://atlas.local');
  const out = await microsoftCallback(Object.fromEntries(url.searchParams.entries()));
  const target = out.ok ? '/?connection=microsoft_connected' : `/?connection=microsoft_error&message=${encodeURIComponent(out.message || 'Microsoft connection failed.')}`;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', target);
  if (typeof res.redirect === 'function') return res.redirect(302, target);
  res.status(302);
  return res.end();
}

async function microsoftDisconnect(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const out = await disconnectMicrosoft(req);
  return send(res, out.body, out.status);
}

async function microsoftMail(req, res) {
  const out = await outlookList(req);
  return send(res, out.body, out.status);
}

async function microsoftMailMessage(req, res) {
  const out = await outlookRead(req);
  return send(res, out.body, out.status);
}

async function microsoftMailDraft(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const out = await outlookDraft(req);
  return send(res, out.body, out.status);
}

async function microsoftCalendar(req, res) {
  const out = await microsoftCalendarList(req);
  return send(res, out.body, out.status);
}

function version(req, res) {
  send(res, { status: 'ok', version: ATLAS_BUILD_VERSION, voiceVersion: ATLAS_VOICE_VERSION, timestamp: new Date().toISOString() });
}


// /api/demo/run
function demoRun(req, res) { send(res, demoResult()); }


// /api/focus
function focus(req, res) {
  if (req.method === 'POST') {
    const action = String(req.body?.action || 'start').toLowerCase();
    if (!['start', 'stop', 'status'].includes(action)) return send(res, { status: 'error', message: 'Focus action must be start, stop, or status.' }, 400);
    const minutes = Number(req.body?.durationMinutes ?? req.body?.minutes ?? 25);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 180) return send(res, { status: 'error', message: 'Focus time must be between 1 and 180 minutes.' }, 400);
  }
  const focus = req.method === 'POST' ? focusFrom(req.body || {}) : focusFrom({ action: 'status' });
  send(res, { status: 'success', mode: hostedMode(), focus, message: focus.active ? `Focus timer started for ${focus.durationMinutes} minutes.` : 'Focus timer stopped.' });
}


// /api/health
function health(req, res) {
  const provider = hostedProviderStatus();
  send(res, {
    status: 'ok', mode: hostedMode(), hosted: true, localComputer: false,
    provider: provider.selected,
    cloudReady: hasCloudflareAiBinding() || (provider.selected !== 'local' && provider.configured && Boolean(String(process.env.ATLAS_CLOUD_TOKEN || '').trim())),
    version: ATLAS_BUILD_VERSION, voiceVersion: ATLAS_VOICE_VERSION,
    connections: connectionStatus().providers.map((p) => ({ id: p.id, state: p.state })),
    betaStore: betaStoreInfo().store,
    timestamp: new Date().toISOString(),
  });
}


// /api/learning/feedback
// Hosted copy has no durable local disk. Feedback is accepted for the
// session response and the person is told to use local Atlas for a
// persistent learning loop, rather than pretending it was stored.
async function learningFeedback(req, res) {
  if (req.method === 'GET') return send(res, { status: 'success', feedback: [], hosted: true, note: 'Persistent feedback lessons live in local Atlas.' });
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  if (!text) return send(res, { status: 'error', message: 'Tell Atlas what worked, what failed, or what to remember.' }, 400);
  const kind = ['idea', 'worked', 'failed', 'remember', 'rating'].includes(String(req.body?.kind || 'idea')) ? String(req.body?.kind || 'idea') : 'idea';
  const out = await saveBetaFeedback({ kind, text, context: req.body?.context, version: ATLAS_BUILD_VERSION });
  send(res, {
    status: 'success', hosted: true, stored: out.stored, store: betaStoreInfo(),
    entry: { kind, createdAt: out.record.createdAt },
    message: out.stored
      ? 'Feedback saved for the Atlas team. Thank you.'
      : 'Feedback received, but this hosted copy has no durable store yet, so it was not saved. Run Atlas locally for persistent lessons.',
  });
}


// /api/learning/summary
function learningSummary(req, res) {
  send(res, { status: 'success', hosted: true, totalFeedback: 0, counts: {}, averageRating: null, lessons: [], ideas: [], recent: [], note: 'Persistent feedback lessons live in local Atlas on your computer.' });
}


// /api/memory
// Hosted memory is honest about having no durable disk. The shape
// matches local Atlas so the app never hits a 404 or 405 for memory
// actions, and every write says plainly that it was not stored here.
function hostedMemoryState() {
  return {
    preferences: { userFirstName: '', watchThresholds: { cpu: 85, memory: 85, battery: 20 }, autoLearningEnabled: true },
    learnedFacts: [], projectContext: [], directives: [], diagnostics: [],
    dailyReflections: [], learningStats: { streakDays: 0 },
  };
}
function memory(req, res) {
  const state = hostedMemoryState();
  send(res, { status: 'success', mode: hostedMode(), hosted: true, stored: false, ...state, memory: state, note: 'Persistent memory lives in local Atlas on your computer.' });
}
function hostedMemoryWrite(req, res) {
  const state = hostedMemoryState();
  send(res, {
    status: 'success', hosted: true, stored: false, memory: state,
    message: 'This hosted copy has no durable memory store, so that change was not saved here. Local Atlas keeps memory on your computer.',
  });
}


// Local only routes on the hosted copy. Answer honestly with a
// clear message instead of a 404, so the app can explain that
// desktop control, undo, and the bridge need local Atlas.
function hostedLocalOnly(req, res) {
  send(res, {
    status: 'success', hosted: true, localComputer: false, connected: false,
    token: null, ollama: null, undo: null, entries: [],
    platform: 'hosted', osLabel: 'Hosted Atlas', isChromebook: false,
    availableTools: [], capabilities: [], rollbackCount: 0,
    message: 'That needs local Atlas running on your computer. This hosted copy cannot control your desktop, undo file actions, or see Ollama on your machine.',
    result: { status: 'error', error: 'Desktop tools need local Atlas running on your computer.' },
  });
}


// /api/predictive/intent
function predictiveIntent(req, res) { send(res, { status: 'success', intent: null }); }


// /api/providers
function providers(req, res) { send(res, { status: 'success', mode: hostedMode(), ...hostedProviderStatus() }); }


// /api/providers/test
async function providersTest(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const provider = String(req.body?.provider || '').toLowerCase();
  if (!['local', 'cloud', 'openai', 'anthropic', 'claude', 'openrouter', 'ollama'].includes(provider)) return send(res, { status: 'error', ok: false, message: 'Choose a provider first.' }, 400);
  try {
    if (provider === 'local') return send(res, { status: 'success', ok: true, provider: 'local', message: 'Local mode works with no key. Voice uses your browser speech.' });
    if (provider === 'cloud') {
      if (String(req.body?.cloudUrl || '').trim()) {
        const out = await cloudProxy('/api/cloud/chat', req.body, { message: 'Reply with exactly: OK', history: [], userFirstName: '' });
        return send(res, { status: 'success', ok: true, provider: 'cloud', message: `Atlas Cloud works. You are signed in and no key was needed. Model: ${out.modelUsed || 'atlas-cloud'}.` });
      }
      const out = await signedInCloudChat(req, req.body, 'Reply with exactly: OK', '', [], '');
      return send(res, { status: 'success', ok: true, provider: 'cloud', message: `Atlas Cloud works. You are signed in and no key was needed. Model: ${out.provider}:${out.model}.` });
    }
    const out = await hostedProviderChat('Reply with exactly: OK', '', req.body);
    if (!out) return send(res, { status: 'error', ok: false, message: 'Choose a provider first.' }, 400);
    return send(res, { status: 'success', ok: true, provider: out.provider, model: out.model, message: `${out.provider} key works, model ${out.model}. Save locally to use it. Your key stays in your browser.` });
  } catch (err) {
    return send(res, { status: 'error', ok: false, message: String(err?.message || err) }, 400);
  }
}


// /api/skills
function skills(req, res) { send(res, { status: 'success', skills: [] }); }


// /api/system-check
function systemCheck(req, res) { send(res, hostedSystem()); }


// /api/telemetry/live
function telemetryLive(req, res) { send(res, { ...hostedSystem(), alerts: [] }); }


// /api/tts/speak
// Provider voice when a key is present, Atlas Cloud voice when signed in.
// Otherwise 503 and the browser speech fallback speaks, with no key needed.
async function ttsSpeak(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const text = String(req.body?.text || '').replace(/[*#`_]/g, '').replace(/\b(Sir|Madam)\b[,.]?/g, '').replace(/\s+([,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 900);
  if (!text) return send(res, { error: 'Text required' }, 400);
  const settings = req.body?.providerSettings || {};
  const provider = String(settings.provider || '').toLowerCase();
  const title = String(req.body?.userFirstName || '').trim().slice(0, 40);
  try {
    if (provider === 'cloud') {
      const out = await cloudProxy('/api/cloud/tts', settings, { text, userFirstName: title });
      if (out?.audio) {
        res.setHeader('Content-Type', out.contentType || 'audio/mpeg');
        res.setHeader('Cache-Control', 'no-cache');
        return res.status(200).send(out.audio);
      }
    }
    const openAiKey = provider === 'openai'
      ? String(settings.apiKey || '').trim().slice(0, 500) || (req._allowServerKey === true ? String(process.env.OPENAI_API_KEY || '').trim() : '')
      : '';
    if (openAiKey) {
      const speech = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openAiKey}` },
        body: JSON.stringify({ model: process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts', voice: process.env.OPENAI_TTS_VOICE || 'marin', instructions: 'Speak like a warm, friendly person in a real conversation. Natural pace, gentle pauses between thoughts, clear and relaxed. Never sound robotic or formal.', speed: 0.98, input: text, response_format: 'mp3' }),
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


// /api/vision/analyze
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
async function visionAnalyze(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const raw = String(req.body?.imageBase64 || '');
  if (raw.length > 12 * 1024 * 1024) return send(res, { error: 'That image is too large. Please capture a smaller frame.' }, 413);
  const mime = String(req.body?.mimeType || (raw.match(/^data:([^;]+)/)?.[1]) || 'image/jpeg').toLowerCase();
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(mime)) return send(res, { error: 'That image type is not supported. Use PNG, JPEG, WebP, or GIF.' }, 415);
  const base64 = raw.includes(',') ? raw.split(',').pop() : raw;
  if (!base64) return send(res, { error: 'No image received. Capture or upload a frame first.' }, 400);
  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64)) return send(res, { error: 'That image data could not be read. Please capture it again.' }, 400);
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
    if (out) return send(res, { status: 'success', mode: hostedMode(), analysis: out.analysis, modelUsed: `${out.provider}:${out.model}`, provider: out.provider, isNominal: false, isAlert: false, image: { width: dim?.width || null, height: dim?.height || null, sizeKb, mimeType: mime } });
  } catch { /* honest local fallback below */ }
  const analysis = `Vision capture received. ${dim ? `Image is ${dim.width} by ${dim.height} pixels. ` : ''}File size is about ${sizeKb} KB, format ${mime}. This hosted local fallback confirms capture and preview only. Naming objects or reading text needs a vision capable provider configured on the server, a bring your own key in Settings, or Atlas running locally.`;
  send(res, { status: 'success', mode: hostedMode(), analysis, modelUsed: 'local-vision', isNominal: true, isAlert: false, image: { width: dim?.width || null, height: dim?.height || null, sizeKb, mimeType: mime } });
}


// /api/weather
function weather(req, res) { send(res, { error: 'Weather is not connected in hosted copy.' }); }


// /api/auth/session
// Counts one login after provider sign in and clear consent.
async function authSession(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const out = await recordAccountLogin(req);
  return send(res, out.body, out.status);
}

// /api/auth/heartbeat
// Light active signal from a signed in, consenting user.
async function authHeartbeat(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const out = await recordAccountLogin(req, { heartbeatOnly: true });
  return send(res, out.body, out.status);
}

// /api/admin/stats
// Total users, total logins, and active users. Admin only.
async function adminStatsRoute(req, res) {
  const out = await adminStats(req);
  return send(res, out.body, out.status);
}

// /api/templates
function templates(req, res) {
  send(res, {
    status: 'success',
    templates: [
      { id: 'email-reply', category: 'Email', title: 'Draft an email reply' },
      { id: 'job-application', category: 'Jobs', title: 'Tailor a job application' },
      { id: 'study-plan', category: 'Study', title: 'Make a study plan' },
      { id: 'business-post', category: 'Business', title: 'Write a business post' },
      { id: 'clean-data', category: 'Data', title: 'Clean and check my data' },
      { id: 'meeting-notes', category: 'Work', title: 'Turn notes into actions' },
      { id: 'research-brief', category: 'Research', title: 'Research a topic for me' },
      { id: 'organize-files', category: 'Computer', title: 'Organize my files' },
    ],
    note: 'Full template text lives in the app in English and Swahili.',
  });
}

// /api/plugins
function plugins(req, res) {
  send(res, {
    status: 'success',
    plugins: [
      { id: 'builtin.email-draft', name: 'Email draft', category: 'Email', version: '1.0.0', author: 'Atlas' },
      { id: 'builtin.data-clean', name: 'Data cleaning', category: 'Data', version: '1.0.0', author: 'Atlas' },
      { id: 'builtin.study-coach', name: 'Study coach', category: 'Study', version: '1.0.0', author: 'Atlas' },
      { id: 'builtin.job-helper', name: 'Job helper', category: 'Jobs', version: '1.0.0', author: 'Atlas' },
      { id: 'builtin.market-brief', name: 'Market brief', category: 'Trading', version: '1.0.0', author: 'Atlas' },
    ],
    note: 'Plugin skills are declarative prompt manifests. Atlas never runs arbitrary plugin code.',
  });
}

const routes = {
  'alerts': alerts,
  'atlas/skills': atlasSkills,
  'beta': beta,
  'beta/interest': betaInterest,
  'briefing/morning': morningBriefing,
  'chat': chat,
  'cloud/chat': cloudChat,
  'cloud/health': cloudHealth,
  'cloud/tts': cloudTts,
  'connections': connections,
  'connections/google/start': googleStart,
  'connections/google/callback': googleCallbackRoute,
  'connections/google/disconnect': googleDisconnect,
  'connections/google/gmail': googleGmail,
  'connections/google/gmail/message': googleGmailMessage,
  'connections/google/gmail/draft': googleGmailDraft,
  'connections/google/calendar': googleCalendar,
  'connections/microsoft/start': microsoftStart,
  'connections/microsoft/callback': microsoftCallbackRoute,
  'connections/microsoft/disconnect': microsoftDisconnect,
  'connections/microsoft/mail': microsoftMail,
  'connections/microsoft/mail/message': microsoftMailMessage,
  'connections/microsoft/mail/draft': microsoftMailDraft,
  'connections/microsoft/calendar': microsoftCalendar,
  'version': version,
  'demo/run': demoRun,
  'focus': focus,
  'health': health,
  'learning/feedback': learningFeedback,
  'learning/summary': learningSummary,
  'memory': memory,
  'memory/preference': hostedMemoryWrite,
  'memory/context': hostedMemoryWrite,
  'learning/consolidate': hostedMemoryWrite,
  'learning/fact': hostedMemoryWrite,
  'predictive/dismiss': hostedMemoryWrite,
  'predictive/intent': predictiveIntent,
  'ollama/status': hostedLocalOnly,
  'undo': hostedLocalOnly,
  'undo/list': hostedLocalOnly,
  'capabilities': hostedLocalOnly,
  'bridge/session': hostedLocalOnly,
  'tools/execute': hostedLocalOnly,
  'providers': providers,
  'providers/test': providersTest,
  'skills': skills,
  'system-check': systemCheck,
  'telemetry/live': telemetryLive,
  'tts/speak': ttsSpeak,
  'vision/analyze': visionAnalyze,
  'weather': weather,
  'auth/session': authSession,
  'auth/heartbeat': authHeartbeat,
  'admin/stats': adminStatsRoute,
  'templates': templates,
  'plugins': plugins,
};

export const hostedRoutePaths = Object.keys(routes).map((route) => `/api/${route}`);

function requestRoute(req) {
  // Prefer the original URL. It keeps the public path and query string
  // exactly as the browser sent them.
  try {
    const pathname = new URL(req.url || '/', 'http://atlas.local').pathname;
    const route = pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
    if (route) return decodeURIComponent(route);
  } catch { /* fall through to the catch all parameter */ }
  const param = req.query?.path;
  if (Array.isArray(param)) return param.join('/');
  return String(param || '').replace(/^\/+|\/+$/g, '');
}

const RATE_RULES = [
  [/^(auth\/|admin\/|connections\/(google|microsoft)\/(start|disconnect)|cloud\/|providers\/test)/, 'strict', 30, 60_000],
  [/^(chat|tts\/speak|vision\/analyze|beta\/interest|learning\/feedback)/, 'work', 60, 60_000],
  [/.*/, 'general', 240, 60_000],
];

export async function routeApiRequest(req, res) {
  const startedAt = Date.now();
  const route = requestRoute(req);
  const method = String(req.method || 'GET').toUpperCase();
  applySecurityHeaders(res);
  const finish = (status, outcome) => recordAuditEvent({ route, method, status, durationMs: Date.now() - startedAt, outcome });
  try {
    if (!['GET', 'POST', 'HEAD', 'DELETE'].includes(method)) {
      finish(405, 'method_not_allowed');
      return send(res, { status: 'error', message: 'That method is not allowed here.' }, 405);
    }
    if (method === 'POST' && req.body !== undefined && req.body !== null && !isPlainObject(req.body)) {
      finish(400, 'invalid_body');
      return send(res, { status: 'error', message: 'Request body must be a JSON object.' }, 400);
    }
    const [, bucket, limit, windowMs] = RATE_RULES.find(([pattern]) => pattern.test(route));
    const gate = rateLimit(req, bucket, limit, windowMs);
    if (!gate.allowed) {
      res.setHeader('Retry-After', String(gate.retryAfterSeconds));
      finish(429, 'rate_limited');
      return send(res, { status: 'error', message: 'Too many requests. Please wait a moment and try again.' }, 429);
    }
    const handler = routes[route] || (/^memory\/context\/[^/]+$/.test(route) || /^learning\/fact\/[^/]+$/.test(route) ? hostedMemoryWrite : null);
    if (!handler) {
      finish(404, 'unknown_route');
      return send(res, { status: 'error', error: 'Unknown Atlas API endpoint.', path: `/api/${route}` }, 404);
    }
    const out = await handler(req, res);
    finish(Number(res.statusCode) || 200, 'handled');
    return out;
  } catch (err) {
    // Crash recovery at the edge. Log only the route and error name,
    // never the body or any secret. The person gets a calm retry
    // message instead of a stack trace or a dead page.
    console.error('Atlas API error', { route, method, error: String(err?.name || 'Error') });
    finish(500, 'recovered_error');
    if (res.headersSent || res.ended) return undefined;
    return send(res, { status: 'error', message: 'Atlas hit a problem and recovered. Please try that again.' }, 500);
  }
}
