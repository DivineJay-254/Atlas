// Shared hardening for the hosted Atlas API.
//
// This file is not a serverless function. The underscore prefix keeps
// Vercel from counting it, and Cloudflare only routes through
// functions/api/[[path]].js. Both hosts share these guards.

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Cross-Origin-Resource-Policy': 'same-site',
};

export function applySecurityHeaders(res) {
  if (!res || typeof res.setHeader !== 'function') return;
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    try { res.setHeader(name, value); } catch { /* headers already sent */ }
  }
}

// Compare secrets without leaking length through early exit timing.
// Hashing would need node:crypto, which is fine on both hosts, but a
// plain fixed loop keeps this module dependency free.
export function constantTimeEqual(left, right) {
  const a = String(left || '');
  const b = String(right || '');
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0 && a.length > 0;
}

export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function cleanString(value, maxLength) {
  return String(value ?? '').trim().slice(0, maxLength);
}

export function isValidEmail(value) {
  const email = cleanString(value, 254);
  return email.length >= 3 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function clientIp(req) {
  const headers = req?.headers || {};
  const direct = headers['cf-connecting-ip'] || headers['x-real-ip'];
  if (direct) return String(direct).split(',')[0].trim().slice(0, 64) || 'unknown';
  const forwarded = headers['x-forwarded-for'];
  if (forwarded) return String(forwarded).split(',')[0].trim().slice(0, 64) || 'unknown';
  return String(req?.ip || req?.socket?.remoteAddress || 'unknown').slice(0, 64);
}

// In memory rate limiting. Serverless instances each keep their own
// counters, so this is a safety brake, not a billing grade limit.
// Put the host rate limiter or a KV backed limiter in front for a
// public launch with many users.
const buckets = new Map();
const MAX_BUCKETS = 5000;

export function rateLimit(req, bucket, limit, windowMs) {
  const now = Date.now();
  const key = `${bucket}:${clientIp(req)}`;
  let entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
    if (buckets.size > MAX_BUCKETS) {
      for (const [name, value] of buckets) {
        if (value.resetAt <= now) buckets.delete(name);
        if (buckets.size <= MAX_BUCKETS) break;
      }
    }
  }
  entry.count += 1;
  const allowed = entry.count <= limit;
  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - entry.count),
    retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

export function resetRateLimitsForTests() {
  buckets.clear();
}

// Small sanitized audit ring. Route, method, status, and timing only.
// Never bodies, tokens, email content, or provider keys.
const auditEvents = [];
const MAX_AUDIT_EVENTS = 200;

export function recordAuditEvent(event) {
  const entry = {
    at: new Date().toISOString(),
    route: cleanString(event?.route, 120),
    method: cleanString(event?.method, 10).toUpperCase(),
    status: Number(event?.status) || 0,
    durationMs: Math.max(0, Math.min(120000, Number(event?.durationMs) || 0)),
    outcome: cleanString(event?.outcome, 40),
  };
  auditEvents.push(entry);
  if (auditEvents.length > MAX_AUDIT_EVENTS) auditEvents.shift();
  return entry;
}

export function getAuditEvents() {
  return auditEvents.slice();
}
