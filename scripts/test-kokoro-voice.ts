import assert from 'node:assert';
import { DEFAULT_VOICE_PREFERENCE, KOKORO_VOICES, hashAccountScope, parseVoiceGenderCommand, sanitizeVoicePreference } from '../src/services/kokoroVoice';

assert.equal(DEFAULT_VOICE_PREFERENCE.voiceId, 'af_heart');
assert.ok(KOKORO_VOICES.some((v) => v.gender === 'woman'));
assert.ok(KOKORO_VOICES.some((v) => v.gender === 'man'));
assert.equal(parseVoiceGenderCommand('change your voice to a man'), 'man');
assert.equal(parseVoiceGenderCommand('use a woman voice please'), 'woman');
assert.equal(parseVoiceGenderCommand('switch to male voice'), 'man');
assert.equal(parseVoiceGenderCommand('what is the weather'), null);
assert.equal(sanitizeVoicePreference({ gender: 'man', voiceId: 'af_heart' }).voiceId, 'am_michael');
assert.equal(sanitizeVoicePreference({ gender: 'woman', voiceId: 'bf_emma', engine: 'browser' }).engine, 'browser');
assert.notEqual(hashAccountScope('a@example.com'), hashAccountScope('b@example.com'));
assert.ok(!hashAccountScope('a@example.com').includes('example'));
console.log('Kokoro voice tests passed.');
