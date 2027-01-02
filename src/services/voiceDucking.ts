// Voice ducking for Atlas speech.
//
// When Divine starts talking, or noise rises around him, Atlas lowers
// its own voice, pauses if the sound stays loud, then resumes smoothly
// when things go quiet. Clear sustained speech stops Atlas so Divine
// can take over. This works for Kokoro and provider audio through the
// audio element volume, and for the browser voice through pause and
// resume, because browsers do not reliably change an utterance volume
// after speech has started.
//
// Privacy first: the microphone is only opened when permission is
// already granted. Ducking never triggers a permission prompt. Echo
// cancellation is requested, and thresholds are relative to a baseline
// learned from Atlas own voice leaking into the mic, so Atlas does not
// duck for itself.

export type DuckingPhase = 'normal' | 'ducked' | 'paused' | 'stopped';
export type DuckingAction = 'none' | 'pause' | 'resume' | 'stop';

export interface MicSample {
  rms: number;
  peak: number;
  zeroCrossRate: number;
}

export interface DuckingState {
  phase: DuckingPhase;
  startedAt: number;
  baselineRms: number;
  loudSince: number | null;
  strongSpeechSince: number | null;
  strongNoiseSince: number | null;
  quietSince: number | null;
  targetVolume: number;
}

export interface DuckingDecision {
  state: DuckingState;
  action: DuckingAction;
}

export const DUCKING_GRACE_MS = 650;
export const DUCKED_VOLUME = 0.22;
export const PAUSED_VOLUME = 0.1;

const PREF_KEY = 'atlas.voiceDucking.v1';

export function loadVoiceDuckingEnabled(): boolean {
  try {
    return window.localStorage.getItem(PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveVoiceDuckingEnabled(enabled: boolean): boolean {
  try {
    window.localStorage.setItem(PREF_KEY, enabled ? 'on' : 'off');
  } catch { /* private window */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('atlas-voice-ducking', { detail: enabled }));
  }
  return enabled;
}

export function createDuckingState(now: number): DuckingState {
  return {
    phase: 'normal',
    startedAt: now,
    baselineRms: 0.012,
    loudSince: null,
    strongSpeechSince: null,
    strongNoiseSince: null,
    quietSince: null,
    targetVolume: 1,
  };
}

export function duckThreshold(baselineRms: number): number {
  return Math.max(0.04, baselineRms * 2.4 + 0.012);
}

export function strongThreshold(baselineRms: number): number {
  return Math.max(0.11, baselineRms * 4 + 0.03);
}

export function quietThreshold(baselineRms: number): number {
  return Math.max(0.025, baselineRms * 1.5);
}

// Speech has a moderate zero crossing rate and peaks that are not one
// huge spike. Steady fan noise, taps, and rumble usually fall outside
// this shape, so they duck and pause Atlas but never stop it.
export function isSpeechLike(sample: MicSample): boolean {
  if (sample.rms <= 0) return false;
  const crest = sample.peak / sample.rms;
  return sample.zeroCrossRate >= 0.015 && sample.zeroCrossRate <= 0.38 && crest <= 9;
}

function clampBaseline(value: number): number {
  return Math.min(0.08, Math.max(0.003, value));
}

// Pure state machine, unit tested without a microphone.
export function nextDuckingState(
  previous: DuckingState,
  sample: MicSample,
  now: number,
): DuckingDecision {
  const state: DuckingState = { ...previous };
  if (state.phase === 'stopped') return { state, action: 'none' };

  const rms = Math.max(0, sample.rms || 0);
  const inGrace = now - state.startedAt < DUCKING_GRACE_MS;

  // Learn how loud Atlas own voice is in this mic, first during the
  // grace window, then slowly whenever the room sounds normal. Never
  // learn from a loud interruption, or the baseline would chase it.
  if (inGrace || (state.phase === 'normal' && rms < duckThreshold(state.baselineRms))) {
    const weight = inGrace ? 0.18 : 0.04;
    state.baselineRms = clampBaseline(state.baselineRms * (1 - weight) + rms * weight);
  }
  if (inGrace) {
    state.targetVolume = 1;
    return { state, action: 'none' };
  }

  const loud = rms > duckThreshold(state.baselineRms);
  const strong = rms > strongThreshold(state.baselineRms);
  const speechLike = strong && isSpeechLike(sample);
  const quiet = rms < quietThreshold(state.baselineRms);

  state.loudSince = loud ? state.loudSince ?? now : null;
  state.strongSpeechSince = speechLike ? state.strongSpeechSince ?? now : null;
  state.strongNoiseSince = strong && !speechLike ? state.strongNoiseSince ?? now : null;
  state.quietSince = quiet ? state.quietSince ?? now : null;

  // Clear sustained speech: Divine is taking over. Stop Atlas.
  if (state.strongSpeechSince !== null && now - state.strongSpeechSince >= 1800) {
    state.phase = 'stopped';
    state.targetVolume = 0;
    return { state, action: 'stop' };
  }

  if (state.phase === 'normal') {
    if (state.loudSince !== null && now - state.loudSince >= 100) {
      state.phase = 'ducked';
      state.targetVolume = DUCKED_VOLUME;
    } else {
      state.targetVolume = 1;
    }
    return { state, action: 'none' };
  }

  if (state.phase === 'ducked') {
    const speechPause = state.strongSpeechSince !== null && now - state.strongSpeechSince >= 700;
    const noisePause = state.strongNoiseSince !== null && now - state.strongNoiseSince >= 1200;
    if (speechPause || noisePause) {
      state.phase = 'paused';
      state.targetVolume = PAUSED_VOLUME;
      return { state, action: 'pause' };
    }
    if (state.quietSince !== null && now - state.quietSince >= 450) {
      state.phase = 'normal';
      state.targetVolume = 1;
      state.loudSince = null;
      state.strongSpeechSince = null;
      state.strongNoiseSince = null;
    } else {
      state.targetVolume = DUCKED_VOLUME;
    }
    return { state, action: 'none' };
  }

  // Paused. Wait for real quiet, then resume smoothly.
  if (state.quietSince !== null && now - state.quietSince >= 450) {
    state.phase = 'normal';
    state.targetVolume = 1;
    state.loudSince = null;
    state.strongSpeechSince = null;
    state.strongNoiseSince = null;
    state.quietSince = null;
    return { state, action: 'resume' };
  }
  state.targetVolume = PAUSED_VOLUME;
  return { state, action: 'none' };
}

// Smooth volume ramp. Duck fast so Divine is heard, come back slower
// so Atlas does not jump back in.
export function rampVolume(current: number, target: number): number {
  const step = target < current ? 0.16 : 0.05;
  if (Math.abs(target - current) <= step) return target;
  return current + Math.sign(target - current) * step;
}

export interface DuckingTarget {
  setVolume: (volume: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

export interface VoiceDuckingHandle {
  stop: () => void;
  phase: () => DuckingPhase;
}

async function microphoneAlreadyGranted(): Promise<boolean> {
  try {
    const permissions = navigator.permissions;
    if (!permissions?.query) return false;
    const result = await permissions.query({ name: 'microphone' as PermissionName });
    return result.state === 'granted';
  } catch {
    return false;
  }
}

// Start monitoring for one speech session. The target provider lets
// Kokoro swap audio elements per sentence while ducking keeps running.
// Returns a handle immediately; if permission is not already granted,
// the monitor simply never starts and speech plays normally.
export function startVoiceDucking(
  getTarget: () => DuckingTarget | null,
  options: { onPhase?: (phase: DuckingPhase) => void } = {},
): VoiceDuckingHandle {
  let state = createDuckingState(Date.now());
  let volume = 1;
  let stopped = false;
  let stream: MediaStream | null = null;
  let context: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const cleanup = () => {
    if (timer) clearInterval(timer);
    timer = null;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    if (context) void context.close().catch(() => {});
    context = null;
  };

  const applyVolume = () => {
    volume = rampVolume(volume, state.targetVolume);
    try { getTarget()?.setVolume(volume); } catch { /* target gone */ }
  };

  void (async () => {
    if (!loadVoiceDuckingEnabled()) return;
    if (!navigator.mediaDevices?.getUserMedia) return;
    if (!(await microphoneAlreadyGranted())) return;
    if (stopped) return;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });
    } catch {
      return;
    }
    if (stopped) {
      cleanup();
      return;
    }
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) {
      cleanup();
      return;
    }
    context = new AudioCtor();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(analyser);
    const buffer = new Float32Array(analyser.fftSize);
    state = createDuckingState(Date.now());

    timer = setInterval(() => {
      if (stopped) return;
      analyser.getFloatTimeDomainData(buffer);
      let sum = 0;
      let peak = 0;
      let crossings = 0;
      for (let i = 0; i < buffer.length; i += 1) {
        const value = buffer[i];
        sum += value * value;
        peak = Math.max(peak, Math.abs(value));
        if (i > 0 && ((buffer[i - 1] < 0 && value >= 0) || (buffer[i - 1] >= 0 && value < 0))) crossings += 1;
      }
      const sample: MicSample = {
        rms: Math.sqrt(sum / buffer.length),
        peak,
        zeroCrossRate: crossings / buffer.length,
      };
      const before = state.phase;
      const decision = nextDuckingState(state, sample, Date.now());
      state = decision.state;
      if (state.phase !== before) options.onPhase?.(state.phase);
      applyVolume();
      const target = getTarget();
      if (!target) return;
      try {
        if (decision.action === 'pause' || state.phase === 'paused') target.pause();
        else if (decision.action === 'resume') target.resume();
        else if (decision.action === 'stop') {
          target.stop();
          stopped = true;
          cleanup();
        }
      } catch { /* playback target already gone */ }
    }, 50);
  })();

  return {
    stop: () => {
      stopped = true;
      cleanup();
      // Hand volume back clean for the next reply.
      try { getTarget()?.setVolume(1); } catch { /* target gone */ }
    },
    phase: () => state.phase,
  };
}
