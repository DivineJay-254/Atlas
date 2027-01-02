// Mock tests for Cloudflare Workers AI as the Atlas Cloud brain.
// No network and no real keys. Run with: node scripts/test-cloudflare-ai.mjs

import assert from 'node:assert/strict';
import { handleCloudflareRequest } from '../functions/api/[[path]].js';
import { extractWorkersAiReply } from '../api/_cloudflare_ai.js';
import { resetRateLimitsForTests } from '../api/_security.js';

assert.equal(extractWorkersAiReply({ response: ' hello ' }), 'hello');
assert.equal(extractWorkersAiReply({ result: { response: 'hi' } }), 'hi');
assert.equal(extractWorkersAiReply({ choices: [{ message: { content: 'hey' } }] }), 'hey');
assert.equal(extractWorkersAiReply({}), '');

process.env.ATLAS_AUTH_ALLOW_UNVERIFIED = '1';
delete process.env.OPENROUTER_API_KEY;
delete process.env.OPENAI_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ATLAS_PROVIDER;

let aiCalls = 0;
let aiShouldFail = false;
const env = {
  ATLAS_HOSTING_PLATFORM: 'cloudflare',
  AI: {
    run: async (model, input) => {
      aiCalls += 1;
      if (input.stream) {
        const encoder = new TextEncoder();
        return new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode('data: {"response":"Plants turn sunlight "}\n\n'));
            controller.enqueue(encoder.encode('data: {"response":"into food."}\n\n'));
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          },
        });
      }
      assert.equal(model, '@cf/meta/llama-3.1-8b-instruct-fast');
      assert.equal(input.messages.at(-1).content, 'Explain photosynthesis simply');
      assert.match(input.messages[0].content, /lead with the useful answer/);
      assert.match(input.messages[0].content, /stock phrases/);
      assert.ok(input.max_tokens <= 900);
      assert.ok(input.temperature >= 0.7);
      if (aiShouldFail) throw new Error('free allowance spent');
      return { response: 'Plants turn sunlight, water, and air into food and oxygen.' };
    },
  },
};

async function call(path, body, params) {
  const request = new Request(`https://atlas.example.pages.dev${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return handleCloudflareRequest({ request, env, params });
}

const signedInBody = {
  message: 'Explain photosynthesis simply',
  userFirstName: 'Divine',
  authToken: 'test-signed-in-token',
  devProfile: { provider: 'google', subject: 'user-1', email: 'divine@example.com' },
  providerSettings: { provider: 'cloud', cloudUrl: '', authToken: 'test-signed-in-token' },
};

// Health reports the free brain ready once the binding is present.
resetRateLimitsForTests();
const health = await handleCloudflareRequest({
  request: new Request('https://atlas.example.pages.dev/api/health'),
  env,
  params: { path: ['health'] },
});
const healthBody = await health.json();
assert.equal(healthBody.provider, 'cloudflare');
assert.equal(healthBody.cloudReady, true);
console.log('health ok, Workers AI brain ready');

// Signed in user gets a Workers AI answer with no key.
resetRateLimitsForTests();
const chat = await call('/api/chat', signedInBody, { path: ['chat'] });
assert.equal(chat.status, 200);
const chatBody = await chat.json();
assert.match(chatBody.reply, /Plants turn sunlight/);
assert.equal(chatBody.provider, 'cloud');
assert.match(chatBody.modelUsed, /^cloudflare:@cf\/meta\/llama/);
assert.equal(aiCalls, 1);
console.log('signed in chat ok, Workers AI answered');

// Streaming signed in chat emits deltas before the done event.
resetRateLimitsForTests();
const streamed = await call('/api/chat', { ...signedInBody, stream: true }, { path: ['chat'] });
assert.equal(streamed.status, 200);
assert.match(streamed.headers.get('content-type') || '', /text\/event-stream/);
const streamedText = await streamed.text();
assert.match(streamedText, /event: delta/);
assert.match(streamedText, /Plants turn sunlight/);
assert.match(streamedText, /event: done/);
assert.ok(streamedText.indexOf('event: delta') < streamedText.indexOf('event: done'));
console.log('streaming ok, deltas before done');

// Guest cannot spend the free brain and falls back to local mode.
resetRateLimitsForTests();
const guest = await call('/api/chat', {
  message: 'Explain photosynthesis simply',
  providerSettings: { provider: 'cloud', cloudUrl: '' },
}, { path: ['chat'] });
assert.equal(guest.status, 200);
const guestBody = await guest.json();
assert.equal(guestBody.modelUsed, 'local-mode');
assert.match(guestBody.reply, /Sign in to use Atlas Cloud/);
assert.equal(aiCalls, 2);
console.log('guest blocked ok, local fallback, no AI spend');

// Workers AI failure falls back to a configured OpenRouter server key.
resetRateLimitsForTests();
aiShouldFail = true;
process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  assert.match(String(url), /openrouter\.ai/);
  assert.match(String(init.headers.Authorization), /^Bearer /);
  return new Response(JSON.stringify({
    choices: [{ message: { content: 'OpenRouter fallback answer.' } }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
try {
  const fallback = await call('/api/chat', signedInBody, { path: ['chat'] });
  assert.equal(fallback.status, 200);
  const fallbackBody = await fallback.json();
  assert.equal(fallbackBody.reply, 'OpenRouter fallback answer.');
  assert.match(fallbackBody.modelUsed, /^openrouter:/);
  console.log('fallback ok, OpenRouter answered when Workers AI failed');
} finally {
  globalThis.fetch = realFetch;
  delete process.env.OPENROUTER_API_KEY;
  aiShouldFail = false;
}

// No binding and no server key: honest local fallback, no crash.
resetRateLimitsForTests();
const noBrainEnv = { ATLAS_HOSTING_PLATFORM: 'cloudflare' };
const noBrain = await handleCloudflareRequest({
  request: new Request('https://atlas.example.pages.dev/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(signedInBody),
  }),
  env: noBrainEnv,
  params: { path: ['chat'] },
});
assert.equal(noBrain.status, 200);
const noBrainBody = await noBrain.json();
assert.equal(noBrainBody.modelUsed, 'local-mode');
assert.match(noBrainBody.reply, /Workers AI binding/);
console.log('no binding ok, honest local fallback');

delete process.env.ATLAS_AUTH_ALLOW_UNVERIFIED;
console.log('Cloudflare Workers AI tests passed.');
