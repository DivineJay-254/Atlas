// Microsoft Outlook and Calendar connection for Atlas.
//
// Real OAuth, server side only, mirroring the Google connection.
// The browser never sees the client secret or any token. Without
// MICROSOFT_OAUTH_CLIENT_ID and MICROSOFT_OAUTH_CLIENT_SECRET on the
// server, Atlas reports coming_soon and every route refuses safely.
// There is no send endpoint. Drafts need explicit approval, and
// sending stays a human action in Outlook.

import { createHash, randomBytes } from 'node:crypto';
import { accountHashId, verifyProviderToken } from './_accounts.js';
import { decryptSecret, encryptSecret } from './_google.js';
import { kvCommand, kvStoreInfo } from './_kv.js';

const envOf = (name) => String(process.env[name] || '').trim();

export const MICROSOFT_SCOPES = [
  'openid',
  'email',
  'profile',
  'offline_access',
  'User.Read',
  'Mail.Read',
  'Mail.ReadWrite',
  'Calendars.Read',
];

export const MICROSOFT_CALLBACK_PATH = '/api/connections/microsoft/callback';
export const MICROSOFT_PRODUCTION_REDIRECT_URI = 'https://atlas-divinejay.pages.dev/api/connections/microsoft/callback';

const memoryStates = new Map();
const memoryConnections = new Map();

function tenant() {
  const value = envOf('MICROSOFT_OAUTH_TENANT') || 'common';
  return /^[A-Za-z0-9.-]+$/.test(value) ? value : 'common';
}

export function microsoftConfig() {
  const clientId = envOf('MICROSOFT_OAUTH_CLIENT_ID');
  const clientSecret = envOf('MICROSOFT_OAUTH_CLIENT_SECRET');
  const redirectUri = envOf('MICROSOFT_OAUTH_REDIRECT_URI') || MICROSOFT_PRODUCTION_REDIRECT_URI;
  return {
    clientIdConfigured: Boolean(clientId),
    clientSecretConfigured: Boolean(clientSecret),
    redirectUri,
    redirectConfigured: Boolean(envOf('MICROSOFT_OAUTH_REDIRECT_URI')),
    tenant: tenant(),
    configured: Boolean(clientId && clientSecret),
  };
}

const stateKey = (state) => `atlas:microsoft:state:${createHash('sha256').update(state).digest('hex')}`;
const connKey = (userKey) => `atlas:microsoft:conn:${userKey}`;

async function putRecord(key, value, ttlSeconds = 0, memory = null) {
  const raw = JSON.stringify(value);
  const command = ttlSeconds > 0 ? ['SET', key, raw, 'EX', String(ttlSeconds)] : ['SET', key, raw];
  const result = await kvCommand(command).catch(() => undefined);
  if (result === undefined && memory) memory.set(key, { value, expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : 0 });
}

async function getRecord(key, memory = null) {
  const raw = await kvCommand(['GET', key]).catch(() => undefined);
  if (typeof raw === 'string' && raw) {
    try { return JSON.parse(raw); } catch { return null; }
  }
  const entry = memory?.get(key);
  if (!entry) return null;
  if (entry.expiresAt && entry.expiresAt < Date.now()) { memory.delete(key); return null; }
  return entry.value;
}

async function deleteRecord(key, memory = null) {
  await kvCommand(['DEL', key]).catch(() => {});
  memory?.delete(key);
}

async function requireUser(req) {
  const identity = await verifyProviderToken(req);
  if (!identity.ok) return { error: { status: identity.status, body: { status: 'error', message: identity.message } } };
  if (identity.admin) return { error: { status: 400, body: { status: 'error', message: 'Sign in with your Atlas account to connect Microsoft. The admin token cannot hold a personal connection.' } } };
  return { identity, userKey: accountHashId(identity.provider, identity.subject) };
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

export async function microsoftStatusFor(req) {
  const config = microsoftConfig();
  const info = kvStoreInfo();
  const base = {
    id: 'microsoft',
    label: 'Microsoft Outlook and Calendar',
    services: ['Outlook mail read and draft', 'Microsoft calendar read'],
    scopes: MICROSOFT_SCOPES,
    configured: config.configured,
    clientIdConfigured: config.clientIdConfigured,
    serverSecretConfigured: config.clientSecretConfigured,
    redirectConfigured: config.redirectConfigured,
    redirectUri: config.redirectUri,
    connected: false,
    state: config.configured ? 'ready_to_connect' : 'coming_soon',
    setupNote: config.configured
      ? 'Microsoft is ready to connect.'
      : `Microsoft Outlook and Calendar are coming soon. Owner setup: register a Microsoft Entra app, add redirect ${config.redirectUri}, request the listed delegated scopes, then set MICROSOFT_OAUTH_CLIENT_ID, MICROSOFT_OAUTH_CLIENT_SECRET, and MICROSOFT_OAUTH_REDIRECT_URI on the server. The secret stays on the server.`,
    envNames: { clientId: 'MICROSOFT_OAUTH_CLIENT_ID', clientSecret: 'MICROSOFT_OAUTH_CLIENT_SECRET', redirectUri: 'MICROSOFT_OAUTH_REDIRECT_URI' },
    store: info.durable ? info.store : 'memory',
    durable: info.durable,
    note: info.durable ? `Microsoft tokens are stored encrypted. ${info.note}` : 'Microsoft tokens are stored encrypted in memory on this instance only. Add a Cloudflare KV binding named ATLAS_KV so the connection survives restarts.',
  };
  const bearer = String(req?.headers?.authorization || '').trim();
  if (!bearer || !config.configured) return base;
  const { identity, userKey, error } = await requireUser(req);
  if (error) return { ...base, state: 'sign_in_needed' };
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

export async function startMicrosoftConnection(req) {
  const config = microsoftConfig();
  if (!config.configured) {
    return {
      status: 501,
      body: {
        status: 'coming_soon',
        provider: 'microsoft',
        message: `Microsoft Outlook and Calendar are coming soon. Owner setup needs a Microsoft Entra app with redirect URI ${config.redirectUri} and the MICROSOFT_OAUTH server values. Google is the supported connection for now.`,
        redirectUri: config.redirectUri,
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
    client_id: envOf('MICROSOFT_OAUTH_CLIENT_ID'),
    response_type: 'code',
    redirect_uri: config.redirectUri,
    response_mode: 'query',
    scope: MICROSOFT_SCOPES.join(' '),
    state,
    prompt: 'consent',
  });
  if (identity.email) params.set('login_hint', identity.email);
  return {
    status: 200,
    body: {
      status: 'ready',
      provider: 'microsoft',
      authUrl: `https://login.microsoftonline.com/${config.tenant}/oauth2/v2.0/authorize?${params.toString()}`,
      message: 'Open the Microsoft sign in page, review the permissions, and approve only if they look right. Atlas can read Outlook mail and Calendar and create drafts. Atlas cannot send mail.',
    },
  };
}

async function microsoftFetch(url, init = {}) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

export async function microsoftCallback(query = {}) {
  const fail = (message) => ({ ok: false, message });
  if (query.error) return fail('Microsoft connection was cancelled. Atlas still works without it.');
  const code = String(query.code || '').trim();
  const state = String(query.state || '').trim();
  if (!code || !state) return fail('Microsoft callback was missing its code or state. Please start the connection again.');
  const pending = await getRecord(stateKey(state), memoryStates);
  await deleteRecord(stateKey(state), memoryStates);
  if (!pending?.userKey) return fail('That Microsoft connection link expired or was already used. Please start again from Atlas Settings.');
  const config = microsoftConfig();
  if (!config.configured) return fail('Microsoft connection is not configured on the server yet.');
  const { res, data } = await microsoftFetch(`https://login.microsoftonline.com/${config.tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: envOf('MICROSOFT_OAUTH_CLIENT_ID'),
      client_secret: envOf('MICROSOFT_OAUTH_CLIENT_SECRET'),
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
      scope: MICROSOFT_SCOPES.join(' '),
    }).toString(),
  });
  if (!res.ok || !data.access_token) return fail('Microsoft would not exchange that sign in code. Please try connecting again.');
  const profile = await microsoftFetch('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,displayName', {
    headers: { Authorization: `Bearer ${data.access_token}` },
  });
  const email = String(profile.data?.mail || profile.data?.userPrincipalName || '').trim();
  const existing = await loadConnection(pending.userKey);
  const refreshToken = String(data.refresh_token || existing?.tokens?.refreshToken || '');
  if (!refreshToken) return fail('Microsoft did not return a refresh token, so Atlas cannot keep the connection. Please connect again and approve offline access.');
  await saveConnection(pending.userKey, {
    email,
    scope: String(data.scope || MICROSOFT_SCOPES.join(' ')),
    connectedAt: new Date().toISOString(),
    tokens: {
      accessToken: String(data.access_token),
      refreshToken,
      expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
    },
  });
  return { ok: true, email };
}

async function accessTokenFor(userKey) {
  const record = await loadConnection(userKey);
  if (!record) return { error: { status: 409, body: { status: 'not_connected', message: 'Microsoft is not connected yet. Open Settings and connect Microsoft first.' } } };
  if (record.tokens.expiresAt > Date.now() + 60_000 && record.tokens.accessToken) {
    return { record, accessToken: record.tokens.accessToken };
  }
  const config = microsoftConfig();
  const { res, data } = await microsoftFetch(`https://login.microsoftonline.com/${config.tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: envOf('MICROSOFT_OAUTH_CLIENT_ID'),
      client_secret: envOf('MICROSOFT_OAUTH_CLIENT_SECRET'),
      refresh_token: record.tokens.refreshToken,
      grant_type: 'refresh_token',
      scope: MICROSOFT_SCOPES.join(' '),
    }).toString(),
  });
  if (!res.ok || !data.access_token) {
    return { error: { status: 401, body: { status: 'reconnect_needed', message: 'Microsoft connection expired or was revoked. Please reconnect Microsoft in Settings.' } } };
  }
  record.tokens.accessToken = String(data.access_token);
  if (data.refresh_token) record.tokens.refreshToken = String(data.refresh_token);
  record.tokens.expiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
  await saveConnection(userKey, record);
  return { record, accessToken: record.tokens.accessToken };
}

async function graphApi(req, path, init = {}) {
  if (!microsoftConfig().configured) {
    return { status: 501, body: { status: 'coming_soon', message: 'Microsoft Outlook and Calendar are coming soon. Owner setup is still needed on the server.' } };
  }
  const { userKey, error } = await requireUser(req);
  if (error) return error;
  const auth = await accessTokenFor(userKey);
  if (auth.error) return auth.error;
  const { res, data } = await microsoftFetch(`https://graph.microsoft.com/v1.0${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${auth.accessToken}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  if (!res.ok) {
    return { status: res.status === 401 || res.status === 403 ? 401 : 502, body: { status: 'error', message: res.status === 401 || res.status === 403 ? 'Microsoft refused that request. Please reconnect Microsoft and approve Outlook and Calendar access.' : `Microsoft request failed (${res.status}).` } };
  }
  return { status: 200, data, record: auth.record };
}

const addressOf = (entry) => {
  const a = entry?.emailAddress || {};
  return a.name && a.address ? `${a.name} <${a.address}>` : String(a.address || a.name || '');
};

export async function outlookList(req) {
  const url = new URL(req.url || '/', 'http://atlas.local');
  const max = Math.min(25, Math.max(1, Number(url.searchParams.get('maxResults') || 10) || 10));
  const params = new URLSearchParams({
    $top: String(max),
    $orderby: 'receivedDateTime desc',
    $select: 'id,subject,from,receivedDateTime,bodyPreview,isRead,conversationId',
  });
  const out = await graphApi(req, `/me/messages?${params.toString()}`);
  if (!out.data) return out;
  const messages = (out.data.value || []).map((m) => ({
    id: m.id,
    threadId: m.conversationId || '',
    from: addressOf(m.from),
    subject: m.subject || '(no subject)',
    date: m.receivedDateTime || '',
    snippet: String(m.bodyPreview || ''),
    unread: m.isRead === false,
  }));
  return { status: 200, body: { status: 'success', messages, resultSizeEstimate: messages.length } };
}

export async function outlookRead(req) {
  const url = new URL(req.url || '/', 'http://atlas.local');
  const id = String(url.searchParams.get('id') || '').trim();
  if (!id) return { status: 400, body: { status: 'error', message: 'Message id required.' } };
  const out = await graphApi(req, `/me/messages/${encodeURIComponent(id)}?$select=id,subject,from,toRecipients,receivedDateTime,bodyPreview,body,conversationId`);
  if (!out.data) return out;
  const m = out.data;
  const rawBody = String(m.body?.content || '');
  const body = (m.body?.contentType === 'html'
    ? rawBody.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    : rawBody).trim().slice(0, 8000);
  return {
    status: 200,
    body: {
      status: 'success',
      message: {
        id: m.id,
        threadId: m.conversationId || '',
        from: addressOf(m.from),
        to: (m.toRecipients || []).map(addressOf).join(', '),
        subject: m.subject || '(no subject)',
        date: m.receivedDateTime || '',
        snippet: String(m.bodyPreview || ''),
        body,
      },
    },
  };
}

export async function outlookDraft(req) {
  if (req.body?.approved !== true) {
    return { status: 400, body: { status: 'approval_needed', message: 'Draft needs your approval first. Review the recipient, subject, and body, then approve creating the draft. Atlas will not send it.' } };
  }
  const to = String(req.body?.to || '').trim().slice(0, 320);
  const subject = String(req.body?.subject || '').trim().slice(0, 300);
  const body = String(req.body?.body || '').trim().slice(0, 20000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !body) {
    return { status: 400, body: { status: 'error', message: 'Draft needs a valid recipient email, a subject, and a body.' } };
  }
  const out = await graphApi(req, '/me/messages', {
    method: 'POST',
    body: JSON.stringify({
      subject,
      body: { contentType: 'Text', content: body },
      toRecipients: [{ emailAddress: { address: to } }],
    }),
  });
  if (!out.data) return out;
  return { status: 200, body: { status: 'success', draftId: out.data.id, message: 'Draft created in Outlook for your review. Atlas did not send it.' } };
}

export async function microsoftCalendarList(req) {
  const url = new URL(req.url || '/', 'http://atlas.local');
  const max = Math.min(50, Math.max(1, Number(url.searchParams.get('maxResults') || 20) || 20));
  const calendars = await graphApi(req, '/me/calendars?$select=id,name,isDefaultCalendar&$top=50');
  if (!calendars.data) return calendars;
  const start = new Date();
  const end = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    startDateTime: start.toISOString(),
    endDateTime: end.toISOString(),
    $top: String(max),
    $orderby: 'start/dateTime',
    $select: 'id,subject,start,end,location,bodyPreview,webLink',
  });
  const events = await graphApi(req, `/me/calendarView?${params.toString()}`, {
    headers: { Prefer: 'outlook.timezone="UTC"' },
  });
  if (!events.data) return events;
  return {
    status: 200,
    body: {
      status: 'success',
      calendars: (calendars.data.value || []).map((c) => ({ id: c.id, summary: c.name, primary: Boolean(c.isDefaultCalendar) })),
      events: (events.data.value || []).map((e) => ({
        id: e.id,
        summary: e.subject || '(no title)',
        start: e.start?.dateTime || '',
        end: e.end?.dateTime || '',
        location: e.location?.displayName || '',
        description: String(e.bodyPreview || '').slice(0, 1000),
        htmlLink: e.webLink || '',
      })),
    },
  };
}

export async function disconnectMicrosoft(req) {
  const { userKey, error } = await requireUser(req);
  if (error) return error;
  await deleteRecord(connKey(userKey), memoryConnections);
  return { status: 200, body: { status: 'success', message: 'Microsoft disconnected. Atlas deleted its stored tokens. You can also remove Atlas consent in your Microsoft account privacy settings.' } };
}
