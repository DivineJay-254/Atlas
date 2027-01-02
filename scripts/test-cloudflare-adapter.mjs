// Mock test for the Cloudflare Pages adapter. No network, no secrets.
// Run with: node scripts/test-cloudflare-adapter.mjs

import assert from 'node:assert/strict';
import { handleCloudflareRequest } from '../functions/api/[[path]].js';

const env = {
  ATLAS_HOSTING_PLATFORM: 'cloudflare',
  GOOGLE_OAUTH_CLIENT_ID: 'test-client-id',
  GOOGLE_OAUTH_CLIENT_SECRET: 'test-client-secret',
  GOOGLE_OAUTH_REDIRECT_URI: 'https://atlas.example.pages.dev/api/connections/google/callback',
  // A binding shaped value must be ignored by the env copier.
  SOME_KV_BINDING: { get: async () => null },
};

async function call(path, init = {}, params = {}) {
  const request = new Request(`https://atlas.example.pages.dev${path}`, init);
  return handleCloudflareRequest({ request, env, params });
}

const health = await call('/api/health', {}, { path: ['health'] });
assert.equal(health.status, 200);
const healthBody = await health.json();
assert.equal(healthBody.status, 'ok');
assert.equal(healthBody.mode, 'cloudflare');
assert.equal(healthBody.hosted, true);
assert.equal(health.headers.get('cache-control'), 'no-store');
console.log('health ok, mode cloudflare');

const bare = await call('/api', {}, { path: [] });
assert.equal(bare.status, 200);
assert.equal((await bare.json()).status, 'ok');
console.log('bare /api rewrites to health');

const version = await call('/api/version', {}, { path: ['version'] });
const versionBody = await version.json();
assert.equal(versionBody.status, 'ok');
assert.ok(versionBody.version);
console.log('version ok', versionBody.version);

const chat = await call('/api/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' },
  body: JSON.stringify({ message: 'hello', userFirstName: 'Divine' }),
}, { path: ['chat'] });
assert.equal(chat.status, 200);
const chatBody = await chat.json();
assert.match(chatBody.reply, /Divine/);
assert.doesNotMatch(chatBody.reply, /\b(Sir|Madam)\b/);
console.log('chat greeting ok:', chatBody.reply);

const connections = await call('/api/connections', {}, { path: ['connections'] });
const connectionsBody = await connections.json();
const google = connectionsBody.providers.find((p) => p.id === 'google');
assert.equal(google.configured, true);
assert.equal(google.redirectUri, env.GOOGLE_OAUTH_REDIRECT_URI);
assert.match(google.setupNote, /atlas\.example\.pages\.dev/);
console.log('google connection env ok, redirect follows Cloudflare domain');

const callback = await call('/api/connections/google/callback?error=access_denied', {}, { path: ['connections', 'google', 'callback'] });
assert.equal(callback.status, 302);
assert.match(callback.headers.get('location') || '', /connection=google_error/);
console.log('google callback redirect ok');

const unknown = await call('/api/nope', {}, { path: ['nope'] });
assert.equal(unknown.status, 404);
console.log('unknown endpoint 404 ok');

const badJson = await call('/api/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: '{not json',
}, { path: ['chat'] });
assert.equal(badJson.status, 400);
console.log('bad JSON 400 ok');

assert.equal(process.env.GOOGLE_OAUTH_CLIENT_ID, 'test-client-id');
assert.equal(process.env.SOME_KV_BINDING, undefined);
console.log('env copied to process.env, bindings ignored');

console.log('Cloudflare adapter mock tests passed.');
