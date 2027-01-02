// Hardening tests for the hosted API. No network, no real secrets.
// Run with: npm run test:hardening

import assert from 'node:assert/strict';
import { routeApiRequest } from '../api/_router.js';
import { getAuditEvents, resetRateLimitsForTests } from '../api/_security.js';

function mockRes() {
  const headers = new Map();
  return {
    statusCode: 200,
    headersSent: false,
    ended: false,
    body: null,
    setHeader(name, value) { headers.set(String(name).toLowerCase(), String(value)); return this; },
    getHeader(name) { return headers.get(String(name).toLowerCase()); },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; this.ended = true; return this; },
    send(payload) { this.body = payload; this.ended = true; return this; },
    end() { this.ended = true; return this; },
    redirect(code) { this.statusCode = code; this.ended = true; return this; },
  };
}

let ipCounter = 0;
async function call(path, { method = 'GET', body, headers = {} } = {}) {
  ipCounter += 1;
  const req = {
    method,
    url: path,
    body,
    headers: { 'x-forwarded-for': `203.0.113.${ipCounter}`, ...headers },
    query: {},
  };
  const res = mockRes();
  await routeApiRequest(req, res);
  return res;
}

// Security headers and health.
resetRateLimitsForTests();
const health = await call('/api/health');
assert.equal(health.statusCode, 200);
assert.equal(health.getHeader('x-content-type-options'), 'nosniff');
assert.equal(health.getHeader('x-frame-options'), 'DENY');
assert.equal(health.getHeader('cache-control'), 'no-store');
console.log('security headers ok');

// Method and body validation.
assert.equal((await call('/api/chat', { method: 'DELETE' })).statusCode, 405);
assert.equal((await call('/api/chat', { method: 'POST', body: 'not an object' })).statusCode, 400);
assert.equal((await call('/api/chat', { method: 'POST', body: { message: '' } })).statusCode, 400);
assert.equal((await call('/api/chat', { method: 'POST', body: { message: 'x'.repeat(4001) } })).statusCode, 413);
assert.equal((await call('/api/focus', { method: 'POST', body: { action: 'explode' } })).statusCode, 400);
assert.equal((await call('/api/providers/test', { method: 'POST', body: { provider: 'unknown-provider' } })).statusCode, 400);
console.log('input validation ok');

// Vision type validation.
const badVision = await call('/api/vision/analyze', {
  method: 'POST',
  body: { imageBase64: 'aGVsbG8=', mimeType: 'application/pdf' },
});
assert.equal(badVision.statusCode, 415);
console.log('vision validation ok');

// A public request must never spend the publisher server key.
process.env.ATLAS_PROVIDER = 'openai';
process.env.OPENAI_API_KEY = 'server-key-for-test-only';
delete process.env.ATLAS_CLOUD_TOKEN;
let fetchCalls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async () => { fetchCalls += 1; throw new Error('network must not be called'); };
try {
  const publicChat = await call('/api/chat', {
    method: 'POST',
    body: { message: 'Tell me something new', providerSettings: { provider: 'openai' } },
  });
  assert.equal(publicChat.statusCode, 200);
  assert.equal(publicChat.body.modelUsed, 'local-mode');
  const cloudChat = await call('/api/cloud/chat', { method: 'POST', body: { message: 'hello' } });
  assert.equal(cloudChat.statusCode, 401);
  const publicTts = await call('/api/tts/speak', {
    method: 'POST',
    body: { text: 'Hello there', providerSettings: { provider: 'openai' } },
  });
  assert.equal(publicTts.statusCode, 503);
} finally {
  globalThis.fetch = realFetch;
  delete process.env.ATLAS_PROVIDER;
  delete process.env.OPENAI_API_KEY;
}
assert.equal(fetchCalls, 0);
console.log('server key stays private ok');

// Rate limit brake on strict routes, same client address.
resetRateLimitsForTests();
let limited = null;
for (let i = 0; i < 35; i += 1) {
  const req = { method: 'POST', url: '/api/cloud/chat', body: { message: 'hello' }, headers: { 'x-forwarded-for': '198.51.100.9' }, query: {} };
  const res = mockRes();
  await routeApiRequest(req, res);
  if (res.statusCode === 429) { limited = res; break; }
}
assert.ok(limited, 'strict route should rate limit');
assert.ok(Number(limited.getHeader('retry-after')) >= 1);
console.log('rate limit ok');

// Audit ring records routes and outcomes, never bodies.
const audit = getAuditEvents();
assert.ok(audit.length > 0);
assert.ok(audit.every((entry) => !('body' in entry) && !('message' in entry)));
console.log('audit log ok');

console.log('Hardening tests passed.');
