// Accounts and login counting for the hosted copy.
//
// Privacy first: a login is counted only after the person agreed to
// the consent text at sign in, and only after the server verifies
// the provider token. Stored fields are account id, email, provider,
// first seen, last login, last active, and login count. No chat
// content, no files, no keys.
//
// Storage: set ATLAS_KV_REST_URL and ATLAS_KV_REST_TOKEN (Upstash
// compatible REST) for durable counting across serverless
// instances. Without them, counting is in memory per instance and
// admin stats say so plainly instead of pretending.

import { createHash, timingSafeEqual } from 'node:crypto';

const envOf = (name) => String(process.env[name] || '').trim();
const memoryStore = { users: {}, logins: [] };

export function accountHashId(provider, subject) {
  const salt = envOf('ATLAS_ACCOUNT_HASH_SALT') || 'atlas';
  return createHash('sha256').update(`${salt}:${provider}:${subject}`).digest('hex').slice(0, 32);
}

async function kv(command) {
  const url = envOf('ATLAS_KV_REST_URL').replace(/\/$/, '');
  const token = envOf('ATLAS_KV_REST_TOKEN');
  if (!url || !token) return null;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw new Error(`Account store request failed (${res.status}).`);
  const data = await res.json().catch(() => ({}));
  return data.result;
}

export function accountStoreInfo() {
  const durable = Boolean(envOf('ATLAS_KV_REST_URL') && envOf('ATLAS_KV_REST_TOKEN'));
  return {
    store: durable ? 'kv' : 'memory',
    durable,
    note: durable
      ? 'Login counting is durable in the configured KV store.'
      : 'Login counting is in memory on this server instance. Set ATLAS_KV_REST_URL and ATLAS_KV_REST_TOKEN for durable totals.',
  };
}

async function loadStore() {
  const raw = await kv(['GET', 'atlas:accounts:v1']).catch(() => null);
  if (typeof raw === 'string' && raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return { users: parsed.users || {}, logins: parsed.logins || [] };
    } catch { /* fall through */ }
  }
  return memoryStore;
}

async function saveStore(store) {
  memoryStore.users = store.users;
  memoryStore.logins = store.logins;
  await kv(['SET', 'atlas:accounts:v1', JSON.stringify(store)]).catch(() => {});
}

/**
 * Verify a Firebase ID token with the Identity Toolkit REST API.
 * Needs FIREBASE_WEB_API_KEY in the server environment. That key
 * identifies the Firebase project, it is not a user secret, but it
 * still belongs in server settings, not in the repo.
 */
export async function verifyProviderToken(req) {
  const bearer = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!bearer) return { ok: false, status: 401, message: 'Sign in required.' };

  const adminToken = envOf('ATLAS_ADMIN_TOKEN');
  if (adminToken && bearer.length === adminToken.length
    && timingSafeEqual(Buffer.from(bearer), Buffer.from(adminToken))) {
    return { ok: true, admin: true, provider: 'admin-token', subject: 'admin', email: '' };
  }

  const apiKey = envOf('FIREBASE_WEB_API_KEY');
  if (!apiKey) {
    if (envOf('ATLAS_AUTH_ALLOW_UNVERIFIED') === '1') {
      // Local development only. Never set this on a public deployment.
      const profile = req.body?.devProfile || {};
      return {
        ok: true,
        provider: String(profile.provider || 'google'),
        subject: String(profile.subject || 'dev-user'),
        email: String(profile.email || 'dev@example.com'),
        unverified: true,
      };
    }
    return {
      ok: false,
      status: 501,
      message: 'Account counting is not configured yet. Set FIREBASE_WEB_API_KEY in the server environment so Atlas can verify sign in tokens.',
    };
  }

  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: bearer }),
  });
  const data = await res.json().catch(() => ({}));
  const user = Array.isArray(data.users) ? data.users[0] : null;
  if (!res.ok || !user?.localId) {
    return { ok: false, status: 401, message: 'Sign in token could not be verified. Please sign in again.' };
  }
  return {
    ok: true,
    provider: 'google',
    subject: String(user.localId),
    email: String(user.email || ''),
    emailVerified: Boolean(user.emailVerified),
  };
}

function isAdmin(identity) {
  if (identity.admin) return true;
  const allow = envOf('ATLAS_ADMIN_EMAILS').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return Boolean(identity.email && allow.includes(identity.email.toLowerCase()));
}

export async function recordAccountLogin(req, { heartbeatOnly = false } = {}) {
  const consentVersion = String(req.body?.consentVersion || '');
  if (!heartbeatOnly && req.body?.consentGiven !== true) {
    return { status: 400, body: { status: 'error', message: 'Consent is required before Atlas counts a login.' } };
  }
  const identity = await verifyProviderToken(req);
  if (!identity.ok) return { status: identity.status, body: { status: 'error', message: identity.message } };
  if (identity.admin) return { status: 400, body: { status: 'error', message: 'Admin token is not a user account.' } };

  const now = new Date();
  const id = accountHashId(identity.provider, identity.subject);
  const store = await loadStore();
  const existing = store.users[id];
  const user = existing || {
    id,
    email: identity.email,
    provider: identity.provider,
    firstSeenAt: now.toISOString(),
    loginCount: 0,
    consentVersion,
  };
  user.email = identity.email || user.email;
  user.lastActiveAt = now.toISOString();
  user.consentVersion = consentVersion || user.consentVersion;
  if (!heartbeatOnly) {
    user.lastLoginAt = now.toISOString();
    user.loginCount = Number(user.loginCount || 0) + 1;
    store.logins = [...store.logins, { userId: id, email: user.email, provider: user.provider, at: now.toISOString() }].slice(-1000);
  }
  store.users[id] = user;
  await saveStore(store);
  return {
    status: 200,
    body: {
      status: 'success',
      counted: !heartbeatOnly,
      isNewUser: !existing,
      loginCount: user.loginCount,
      ...accountStoreInfo(),
    },
  };
}

export async function adminStats(req) {
  const identity = await verifyProviderToken(req);
  if (!identity.ok) return { status: identity.status, body: { status: 'error', message: identity.message } };
  if (!isAdmin(identity)) {
    return { status: 403, body: { status: 'error', message: 'Admin access required. Sign in with an admin email, or use the admin token.' } };
  }
  const store = await loadStore();
  const users = Object.values(store.users);
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const today = new Date().toISOString().slice(0, 10);
  const stats = {
    totalUsers: users.length,
    totalLogins: users.reduce((sum, u) => sum + Number(u.loginCount || 0), 0),
    activeNow: users.filter((u) => now - Date.parse(u.lastActiveAt || 0) < 15 * 60 * 1000).length,
    active30Days: users.filter((u) => now - Date.parse(u.lastActiveAt || 0) < 30 * day).length,
    newUsers30Days: users.filter((u) => now - Date.parse(u.firstSeenAt || 0) < 30 * day).length,
    loginsToday: store.logins.filter((l) => String(l.at).slice(0, 10) === today).length,
    recentLogins: store.logins.slice(-20).reverse().map((l) => ({ email: l.email, provider: l.provider, at: l.at })),
    ...accountStoreInfo(),
  };
  return { status: 200, body: { status: 'success', stats } };
}
