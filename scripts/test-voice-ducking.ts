import assert from 'node:assert';
import {
  createDuckingState,
  isSpeechLike,
  nextDuckingState,
  rampVolume,
  type DuckingAction,
  type DuckingState,
  type MicSample,
} from '../src/services/voiceDucking';

const ownVoice: MicSample = { rms: 0.02, peak: 0.06, zeroCrossRate: 0.08 };
const roomNoise: MicSample = { rms: 0.07, peak: 0.2, zeroCrossRate: 0.5 };
const clearSpeech: MicSample = { rms: 0.16, peak: 0.5, zeroCrossRate: 0.08 };
const loudNoise: MicSample = { rms: 0.16, peak: 0.5, zeroCrossRate: 0.6 };
const quiet: MicSample = { rms: 0.005, peak: 0.015, zeroCrossRate: 0.05 };

function run(
  state: DuckingState,
  sample: MicSample,
  startAt: number,
  durationMs: number,
): { state: DuckingState; actions: DuckingAction[]; endAt: number } {
  const actions: DuckingAction[] = [];
  let current = state;
  let now = startAt;
  while (now < startAt + durationMs) {
    now += 50;
    const decision = nextDuckingState(current, sample, now);
    current = decision.state;
    if (decision.action !== 'none') actions.push(decision.action);
  }
  return { state: current, actions, endAt: now };
}

// Atlas own voice in the mic must not duck Atlas.
let result = run(createDuckingState(0), ownVoice, 0, 3000);
assert.equal(result.state.phase, 'normal');
assert.equal(result.state.targetVolume, 1);
assert.deepEqual(result.actions, []);

// Room noise ducks the volume, then quiet brings it back.
result = run(createDuckingState(0), ownVoice, 0, 1000);
result = run(result.state, roomNoise, result.endAt, 400);
assert.equal(result.state.phase, 'ducked');
assert.ok(result.state.targetVolume < 0.3);
result = run(result.state, quiet, result.endAt, 700);
assert.equal(result.state.phase, 'normal');
assert.equal(result.state.targetVolume, 1);

// Clear sustained speech ducks, pauses, then stops for barge in.
result = run(createDuckingState(0), ownVoice, 0, 1000);
result = run(result.state, clearSpeech, result.endAt, 200);
assert.equal(result.state.phase, 'ducked');
result = run(result.state, clearSpeech, result.endAt, 300);
assert.equal(result.state.phase, 'paused');
assert.ok(result.actions.includes('pause'));
result = run(result.state, clearSpeech, result.endAt, 600);
assert.equal(result.state.phase, 'stopped');
assert.ok(result.actions.includes('stop'));

// Loud non speech noise pauses but never stops Atlas, then resumes.
result = run(createDuckingState(0), ownVoice, 0, 1000);
result = run(result.state, loudNoise, result.endAt, 2500);
assert.equal(result.state.phase, 'paused');
assert.ok(!result.actions.includes('stop'));
result = run(result.state, quiet, result.endAt, 700);
assert.equal(result.state.phase, 'normal');
assert.ok(result.actions.includes('resume'));

assert.equal(isSpeechLike(clearSpeech), true);
assert.equal(isSpeechLike(loudNoise), false);
assert.ok(rampVolume(1, 0.22) < 1);
assert.ok(rampVolume(0.22, 1) > 0.22);
assert.equal(rampVolume(0.98, 1), 1);

console.log('Voice ducking tests passed.');

import { isBargeInSpeech, isEchoTranscript } from '../src/hooks/useVoiceEngine';
assert.equal(isEchoTranscript('the next part is ready', 'Okay, the next part is ready now.'), true);
assert.equal(isBargeInSpeech('wait, check my email instead', 'Okay, the next part is ready now.'), true);
assert.equal(isBargeInSpeech('the next part is ready', 'Okay, the next part is ready now.'), false);
assert.equal(isBargeInSpeech('stop', 'Long reply still going.'), true);
console.log('Barge in echo tests passed.');
