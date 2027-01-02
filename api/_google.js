// Google Gmail and Calendar connection for Atlas.
//
// Real OAuth, server side only. The browser never sees the client
// secret or any token. Flow:
// 1. Signed in user POSTs /api/connections/google/start with their
//    Firebase token. Atlas stores a one time state tied to that user
//    and returns the Google consent address.
// 2. Google redirects to /api/connections/google/callback. Atlas
//    checks the state, exchanges the code with the server secret,
//    confirms the Google account matches the signed in email, and
//    stores tokens encrypted with AES-256-GCM.
// 3. Gmail and Calendar reads, plus Gmail drafts, run server side.
//    There is no send endpoint. Drafts need explicit approval, and
//    sending stays a human action in Gmail.
//
// Storage: ATLAS_KV_REST_URL and ATLAS_KV_REST_TOKEN (Upstash
// compatible) for durable encrypted tokens. Without KV, encrypted
// tokens live in memory on this instance only and status says so
// plainly. Set ATLAS_CONNECTION_ENCRYPTION_KEY on the server for a
// stable encryption key. Without it, Atlas derives one from other
// server secrets, or generates an ephemeral key that does not
// survive a restart. Tokens are never stored in plain text.

import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { accountHashId, verifyProviderToken } from './_accounts.js';

const envOf = (name) => String(process.env[name] || '').trim();

export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/calendar.readonly',
];

export const GOOGLE_CALLBACK_PATH = '/api/connections/google/callback';
export const GOOGLE_PRODUCTION_REDIRECT_URI = 'https://atlas-blue-nine-21.vercel.app/api/connections/google/callback';

const memoryStates = new Map();
const memoryConnections = new Map();
let ephemeralKey = null;

export function googleConfig() {
  const clientId = envOf('GOOGLE_OAUTH_CLIENT_ID');
  const clientSecret = envOf('GOOGLE_OAUTH_CLIENT_SECRET');
  const redirectUri = envOf('GOOGLE_OAUTH_REDIRECT_URI') || GOOGLE_PRODUCTION_REDIRECT_URI;
  return {
    clientIdConfigured: Boolean(clientId),
    clientSecretConfigured: Boolean(clientSecret),
    redirectUri,
    redirectConfigured: Boolean(envOf('GOOGLE_OAUTH_REDIRECT_URI')),
    configured: Boolean(clientId && clientSecret),
  };
}

export function connectionStoreInfo() {
  const durable = Boolean(envOf('ATLAS_KV_REST_URL') && envOf('ATLAS_KV_REST_TOKEN'));
  const keyConfigured = Boolean(envOf('ATLAS_CONNECTION_ENCRYPTION_KEY'));
  return {
    store: durable ? 'kv' : 'memory',
    durable,
    encryptionKeyConfigured: keyConfigured,
    note: durable
      ? 'Google tokens are stored encrypted in the configured KV store.'
      : 'Google tokens are stored encrypted in memory on this instance only. Set ATLAS_KV_REST_URL and ATLAS_KV_REST_TOKEN so the connection survives restarts.',
  };
}

async function kv(command) {
  const url = envOf('ATLAS_KV_REST_URL').replace(/\/$/, '');
  const token = envOf('ATLAS_KV_REST_TOKEN');
  if (!url || !token) return undefined;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw new Error(`Connection store request failed (${res.status}).`);
  const data = await res.json().catch(() => ({}));
  return data.result;
}

function encryptionKey() {
  const material = envOf('ATLAS_CONNECTION_ENCRYPTION_KEY')
    || envOf('ATLAS_ACCOUNT_HASH_SALT')
    || envOf('ATLAS_CLOUD_TOKEN');
  if (material) return createHash('sha256').update(`atlas-google:${material}`).digest();
  if (!ephemeralKey) ephemeralKey = randomBytes(32);
  return ephemeralKey;
}

export function encryptSecret(plain) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const body = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

export function decryptSecret(payload) {
  const [version, iv, tag, body] = String(payload || '').split('.');
  if (version !== 'v1' || !iv || !tag || !body) throw new Error('Stored Google connection is unreadable. Please reconnect Google.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
}

const stateKey = (state) => `atlas:google:state:${createHash('sha256').update(state).digest('hex')}`;
const connKey = (userKey) => `atlas:google:conn:${userKey}`;

async function putRecord(key, value, ttlSeconds = 0, memory = null) {
  const raw = JSON.stringify(value);
  const command = ttlSeconds > 0 ? ['SET', key, raw, 'EX', String(ttlSeconds)] : ['SET', key, raw];
  const result = await kv(command).catch(() => undefined);
  if (result === undefined && memory) memory.set(key, { value, expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : 0 });
}

async function getRecord(key, memory = null) {
  const raw = await kv(['GET', key]).catch(() => undefined);
  if (typeof raw === 'string' && raw) {
    try { return JSON.parse(raw); } catch { return null; }
  }
  const entry = memory?.get(key);
  if (!entry) return null;
  if (entry.expiresAt && entry.expiresAt < Date.now()) { memory.delete(key); return null; }
  return entry.value;
}

async function deleteRecord(key, memory = null) {
  await kv(['DEL', key]).catch(() => {});
  memory?.delete(key);
}

async function requireUser(req) {
  const identity = await verifyProviderToken(req);
  if (!identity.ok) return { error: { status: identity.status, body: { status: 'error', message: identity.message } } };
  if (identity.admin) return { error: { status: 400, body: { status: 'error', message: 'Sign in with your Atlas account to connect Google. The admin token cannot hold a personal connection.' } } };
  return { identity, userKey: accountHashId(identity.provider, identity.subject) };
}

export async function googleStatusFor(req) {
  const config = googleConfig();
  const base = {
    id: 'google',
    label: 'Google Gmail and Calendar',
    services: ['Gmail read and draft', 'Google Calendar read'],
    scopes: GOOGLE_SCOPES,
    configured: config.configured,
    clientIdConfigured: config.clientIdConfigured,
    serverSecretConfigured: config.clientSecretConfigured,
    redirectConfigured: config.redirectConfigured,
    redirectUri: config.redirectUri,
    connected: false,
    state: config.configured ? 'ready_to_connect' : 'setup_needed',
    setupNote: `Create a Google Cloud OAuth web client. Add this exact redirect URI: ${GOOGLE_PRODUCTION_REDIRECT_URI}. Then set GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, and GOOGLE_OAUTH_REDIRECT_URI in the server environment. The secret stays on the server.`,
    envNames: { clientId: 'GOOGLE_OAUTH_CLIENT_ID', clientSecret: 'GOOGLE_OAUTH_CLIENT_SECRET', redirectUri: 'GOOGLE_OAUTH_REDIRECT_URI' },
    ...connectionStoreInfo(),
  };
  const bearer = String(req?.headers?.authorization || '').trim();
  if (!bearer) return base;
  const { identity, userKey, error } = await requireUser(req);
  if (error) return { ...base, state: config.configured ? 'sign_in_needed' : base.state };
  const record = await loadConnection(userKey);
  if (!record) return base;
  return {
    ...base,
    connected: true,
    state: 'connected',
    email: record.email || identity.email || '',
    connectedAt: record.connectedAt,
    scope: record.scope || '',
  };
}

export async function startGoogleConnection(req) {
  const config = googleConfig();
  if (!config.configured) {
    return {
      status: 501,
      body: {
        status: 'setup_needed',
        provider: 'google',
        message: `Google connection is not configured on the server yet. Add the OAuth web client with redirect URI ${GOOGLE_PRODUCTION_REDIRECT_URI}, then set GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, and GOOGLE_OAUTH_REDIRECT_URI in the server environment.`,
        redirectUri: GOOGLE_PRODUCTION_REDIRECT_URI,
      },
    };
  }
  const { identity, userKey, error } = await requireUser(req);
  if (error) return error;
  const state = randomBytes(32).toString('base64url');
  await putRecord(stateKey(state), {
    userKey,
    email: identity.email || '',
    createdAt: new Date().toISOString(),
  }, 600, memoryStates);
  const params = new URLSearchParams({
    client_id: envOf('GOOGLE_OAUTH_CLIENT_ID'),
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    state,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
  });
  if (identity.email) params.set('login_hint', identity.email);
  return {
    status: 200,
    body: {
      status: 'ready',
      provider: 'google',
      authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      message: 'Open the Google sign in page, review the permissions, and approve only if they look right. Atlas can read Gmail and Calendar and create drafts. Atlas cannot send mail.',
    },
  };
}

async function googleFetch(url, init = {}) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function loadConnection(userKey) {
  const record = await getRecord(connKey(userKey), memoryConnections);
  if (!record?.encrypted) return null;
  try {
    return { ...record, tokens: JSON.parse(decryptSecret(record.encrypted)) };
  } catch {
    return null;
  }
}

async function saveConnection(userKey, record) {
  const { tokens, ...meta } = record;
  await putRecord(connKey(userKey), { ...meta, encrypted: encryptSecret(JSON.stringify(tokens)) }, 0, memoryConnections);
}

export async function googleCallback(query = {}) {
  const fail = (message) => ({ ok: false, message });
  if (query.error) return fail('Google connection was cancelled. Atlas still works without it.');
  const code = String(query.code || '').trim();
  const state = String(query.state || '').trim();
  if (!code || !state) return fail('Google callback was missing its code or state. Please start the connection again.');
  const pending = await getRecord(stateKey(state), memoryStates);
  await deleteRecord(stateKey(state), memoryStates);
  if (!pending?.userKey) return fail('That Google connection link expired or was already used. Please start again from Atlas Settings.');
  const config = googleConfig();
  if (!config.configured) return fail('Google connection is not configured on the server yet.');
  const { res, data } = await googleFetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: envOf('GOOGLE_OAUTH_CLIENT_ID'),
      client_secret: envOf('GOOGLE_OAUTH_CLIENT_SECRET'),
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
  });
  if (!res.ok || !data.access_token) return fail('Google would not exchange that sign in code. Please try connecting again.');
  const profile = await googleFetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${data.access_token}` },
  });
  const email = String(profile.data?.email || '').trim();
  if (pending.email && email && pending.email.toLowerCase() !== email.toLowerCase()) {
    return fail('That Google account does not match the account signed in to Atlas, so Atlas did not connect it. Sign in to Atlas with the same Google account, then connect again.');
  }
  const existing = await loadConnection(pending.userKey);
  const refreshToken = String(data.refresh_token || existing?.tokens?.refreshToken || '');
  if (!refreshToken) return fail('Google did not return a refresh token, so Atlas cannot keep the connection. Remove Atlas from your Google account permissions, then connect again and approve offline access.');
  await saveConnection(pending.userKey, {
    email: email || pending.email || '',
    scope: String(data.scope || GOOGLE_SCOPES.join(' ')),
    connectedAt: new Date().toISOString(),
    tokens: {
      accessToken: String(data.access_token),
      refreshToken,
      expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
    },
  });
  return { ok: true, email: email || pending.email || '' };
}

async function accessTokenFor(userKey) {
  const record = await loadConnection(userKey);
  if (!record) return { error: { status: 409, body: { status: 'not_connected', message: 'Google is not connected yet. Open Settings and connect Google first.' } } };
  if (record.tokens.expiresAt > Date.now() + 60_000 && record.tokens.accessToken) {
    return { record, accessToken: record.tokens.accessToken };
  }
  const { res, data } = await googleFetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: envOf('GOOGLE_OAUTH_CLIENT_ID'),
      client_secret: envOf('GOOGLE_OAUTH_CLIENT_SECRET'),
      refresh_token: record.tokens.refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
  });
  if (!res.ok || !data.access_token) {
    return { error: { status: 401, body: { status: 'reconnect_needed', message: 'Google connection expired or was revoked. Please reconnect Google in Settings.' } } };
  }
  record.tokens.accessToken = String(data.access_token);
  record.tokens.expiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
  await saveConnection(userKey, record);
  return { record, accessToken: record.tokens.accessToken };
}

async function googleApi(req, path, init = {}) {
  const { userKey, error } = await requireUser(req);
  if (error) return error;
  const auth = await accessTokenFor(userKey);
  if (auth.error) return auth.error;
  const { res, data } = await googleFetch(`https://www.googleapis.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${auth.accessToken}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  if (!res.ok) {
    return { status: res.status === 401 || res.status === 403 ? 401 : 502, body: { status: 'error', message: res.status === 401 || res.status === 403 ? 'Google refused that request. Please reconnect Google and approve Gmail and Calendar access.' : `Google request failed (${res.status}).` } };
  }
  return { status: 200, data, record: auth.record };
}

function headerValue(headers, name) {
  const found = (headers || []).find((h) => String(h.name || '').toLowerCase() === name.toLowerCase());
  return found ? String(found.value || '') : '';
}

function decodeBody(payload) {
  const chunks = [];
  const walk = (part) => {
    if (!part) return;
    if (part.mimeType === 'text/plain' && part.body?.data) chunks.push(part.body.data);
    (part.parts || []).forEach(walk);
  };
  walk(payload);
  return chunks.map((chunk) => Buffer.from(String(chunk).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')).join('\n').trim().slice(0, 8000);
}

export async function gmailList(req) {
  const url = new URL(req.url || '/', 'http://atlas.local');
  const q = String(url.searchParams.get('q') || '').slice(0, 200);
  const max = Math.min(25, Math.max(1, Number(url.searchParams.get('maxResults') || 10) || 10));
  const params = new URLSearchParams({ maxResults: String(max) });
  if (q) params.set('q', q);
  const list = await googleApi(req, `/gmail/v1/users/me/messages?${params.toString()}`);
  if (!list.data) return list;
  const messages = [];
  for (const item of (list.data.messages || []).slice(0, max)) {
    const detail = await googleApi(req, `/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
    if (!detail.data) continue;
    const headers = detail.data.payload?.headers || [];
    messages.push({
      id: item.id,
      threadId: item.threadId,
      from: headerValue(headers, 'From'),
      subject: headerValue(headers, 'Subject') || '(no subject)',
      date: headerValue(headers, 'Date'),
      snippet: String(detail.data.snippet || ''),
      unread: (detail.data.labelIds || []).includes('UNREAD'),
    });
  }
  return { status: 200, body: { status: 'success', messages, resultSizeEstimate: list.data.resultSizeEstimate || messages.length } };
}

export async function gmailRead(req) {
  const url = new URL(req.url || '/', 'http://atlas.local');
  const id = String(url.searchParams.get('id') || '').trim();
  if (!id) return { status: 400, body: { status: 'error', message: 'Message id required.' } };
  const out = await googleApi(req, `/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`);
  if (!out.data) return out;
  const headers = out.data.payload?.headers || [];
  return {
    status: 200,
    body: {
      status: 'success',
      message: {
        id: out.data.id,
        threadId: out.data.threadId,
        from: headerValue(headers, 'From'),
        to: headerValue(headers, 'To'),
        subject: headerValue(headers, 'Subject') || '(no subject)',
        date: headerValue(headers, 'Date'),
        snippet: String(out.data.snippet || ''),
        body: decodeBody(out.data.payload),
      },
    },
  };
}

export async function gmailDraft(req) {
  if (req.body?.approved !== true) {
    return { status: 400, body: { status: 'approval_needed', message: 'Draft needs your approval first. Review the recipient, subject, and body, then approve creating the draft. Atlas will not send it.' } };
  }
  const to = String(req.body?.to || '').trim().slice(0, 320);
  const subject = String(req.body?.subject || '').trim().slice(0, 300);
  const body = String(req.body?.body || '').trim().slice(0, 20000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !body) {
    return { status: 400, body: { status: 'error', message: 'Draft needs a valid recipient email, a subject, and a body.' } };
  }
  const raw = Buffer.from([`To: ${to}`, `Subject: ${subject}`, 'Content-Type: text/plain; charset="UTF-8"', '', body].join('\r\n'), 'utf8').toString('base64url');
  const out = await googleApi(req, '/gmail/v1/users/me/drafts', {
    method: 'POST',
    body: JSON.stringify({ message: { raw, ...(req.body?.threadId ? { threadId: String(req.body.threadId) } : {}) } }),
  });
  if (!out.data) return out;
  return { status: 200, body: { status: 'success', draftId: out.data.id, message: 'Draft created in Gmail for your review. Atlas did not send it.' } };
}

export async function calendarList(req) {
  const url = new URL(req.url || '/', 'http://atlas.local');
  const calendarId = String(url.searchParams.get('calendarId') || 'primary').slice(0, 200);
  const max = Math.min(50, Math.max(1, Number(url.searchParams.get('maxResults') || 20) || 20));
  const calendars = await googleApi(req, '/calendar/v3/users/me/calendarList?maxResults=50');
  if (!calendars.data) return calendars;
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    maxResults: String(max),
    singleEvents: 'true',
    orderBy: 'startTime',
  });
  const events = await googleApi(req, `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`);
  if (!events.data) return events;
  return {
    status: 200,
    body: {
      status: 'success',
      calendars: (calendars.data.items || []).map((c) => ({ id: c.id, summary: c.summary, primary: Boolean(c.primary), timeZone: c.timeZone })),
      events: (events.data.items || []).map((e) => ({
        id: e.id,
        summary: e.summary || '(no title)',
        start: e.start?.dateTime || e.start?.date || '',
        end: e.end?.dateTime || e.end?.date || '',
        location: e.location || '',
        description: String(e.description || '').slice(0, 1000),
        htmlLink: e.htmlLink || '',
      })),
    },
  };
}

export async function disconnectGoogle(req) {
  const { userKey, error } = await requireUser(req);
  if (error) return error;
  const record = await loadConnection(userKey);
  if (record?.tokens?.refreshToken) {
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: record.tokens.refreshToken }).toString(),
    }).catch(() => {});
  }
  await deleteRecord(connKey(userKey), memoryConnections);
  return { status: 200, body: { status: 'success', message: 'Google disconnected. Atlas deleted its stored tokens and asked Google to revoke access.' } };
}

export function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}
