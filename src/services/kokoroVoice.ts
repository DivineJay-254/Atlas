// Free natural Atlas voice with Kokoro, running locally in the browser.
// No account, no payment, and no server key. The model downloads once
// from Hugging Face on first use, then the browser cache keeps it.
// If anything fails, Atlas falls back to the browser voice.

import { speechChunks } from './naturalSpeech';

export type VoiceGender = 'woman' | 'man';
export type VoiceEngine = 'kokoro' | 'browser';

export interface VoicePreference {
  engine: VoiceEngine;
  gender: VoiceGender;
  voiceId: string;
}

export interface KokoroVoiceOption {
  id: string;
  label: string;
  gender: VoiceGender;
  note: string;
}

export const KOKORO_VOICES: KokoroVoiceOption[] = [
  { id: 'af_heart', label: 'Heart', gender: 'woman', note: 'Warm American woman, best quality. Atlas default.' },
  { id: 'af_bella', label: 'Bella', gender: 'woman', note: 'Bright American woman.' },
  { id: 'af_sarah', label: 'Sarah', gender: 'woman', note: 'Calm American woman.' },
  { id: 'bf_emma', label: 'Emma', gender: 'woman', note: 'British woman.' },
  { id: 'am_michael', label: 'Michael', gender: 'man', note: 'Warm American man. Atlas man default.' },
  { id: 'am_fenrir', label: 'Fenrir', gender: 'man', note: 'Deep American man.' },
  { id: 'am_puck', label: 'Puck', gender: 'man', note: 'Friendly American man.' },
  { id: 'bm_george', label: 'George', gender: 'man', note: 'British man.' },
];

export const DEFAULT_VOICE_PREFERENCE: VoicePreference = {
  engine: 'kokoro',
  gender: 'woman',
  voiceId: 'af_heart',
};

const PREF_PREFIX = 'atlas.voicePreference.v3.';
let accountScope = 'guest';

// Small stable hash so the storage key never contains a raw email or id.
export function hashAccountScope(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < value.length; i += 1) {
    h1 = Math.imul(h1 ^ value.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + value.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(36)}${h2.toString(36)}`;
}

// Call on sign in and sign out. Each account keeps its own voice choice
// on this device, and guest keeps a separate one.
export function setVoiceAccountScope(accountIdOrEmail: string | null | undefined): void {
  accountScope = accountIdOrEmail ? hashAccountScope(accountIdOrEmail.trim().toLowerCase()) : 'guest';
}

export function voicePreferenceStorageKey(): string {
  return `${PREF_PREFIX}${accountScope}`;
}

export function sanitizeVoicePreference(raw: unknown): VoicePreference {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<VoicePreference>;
  const gender: VoiceGender = value.gender === 'man' ? 'man' : 'woman';
  const fallback = gender === 'man' ? 'am_michael' : 'af_heart';
  const voice = KOKORO_VOICES.find((option) => option.id === value.voiceId && option.gender === gender);
  return {
    engine: value.engine === 'browser' ? 'browser' : 'kokoro',
    gender,
    voiceId: voice ? voice.id : fallback,
  };
}

export function loadVoicePreference(): VoicePreference {
  try {
    const raw = window.localStorage.getItem(voicePreferenceStorageKey());
    if (raw) return sanitizeVoicePreference(JSON.parse(raw));
  } catch { /* private window or bad value */ }
  return { ...DEFAULT_VOICE_PREFERENCE };
}

export function saveVoicePreference(pref: VoicePreference, notify = true): VoicePreference {
  const clean = sanitizeVoicePreference(pref);
  try {
    window.localStorage.setItem(voicePreferenceStorageKey(), JSON.stringify(clean));
  } catch { /* private window */ }
  if (notify && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('atlas-voice-preference', { detail: clean }));
  }
  return clean;
}

export function setVoiceGender(gender: VoiceGender): VoicePreference {
  const current = loadVoicePreference();
  if (current.gender === gender) return saveVoicePreference(current);
  return saveVoicePreference({
    engine: 'kokoro',
    gender,
    voiceId: gender === 'man' ? 'am_michael' : 'af_heart',
  });
}

// Voice or typed command, for example: change your voice to a man,
// use a woman voice, switch to male voice.
export function parseVoiceGenderCommand(text: string): VoiceGender | null {
  const clean = String(text || '').trim().toLowerCase();
  if (!/\b(voice|sound|speak)\b/.test(clean)) return null;
  if (/\b(woman|female|lady|girl|her|she)\b/.test(clean) && /\b(change|switch|use|make|sound|speak|voice)\b/.test(clean)) return 'woman';
  if (/\b(man|male|guy|boy|him|he)\b/.test(clean) && /\b(change|switch|use|make|sound|speak|voice)\b/.test(clean)) return 'man';
  return null;
}

type KokoroInstance = {
  generate: (text: string, options: { voice: string; speed?: number }) => Promise<{ toBlob: () => Blob }>;
};

let modelPromise: Promise<KokoroInstance> | null = null;
let modelReady = false;
const statusListeners = new Set<(status: string) => void>();

export function onKokoroStatus(listener: (status: string) => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

function emitStatus(status: string): void {
  statusListeners.forEach((listener) => listener(status));
}

export function isKokoroReady(): boolean {
  return modelReady;
}

async function loadKokoro(): Promise<KokoroInstance> {
  if (!modelPromise) {
    modelPromise = (async () => {
      emitStatus('Loading the free Kokoro voice. First time only, then it stays cached on this device.');
      // Lazy import keeps Kokoro and Transformers out of the first bundle.
      const { KokoroTTS } = await import('kokoro-js');
      const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        // q8 on wasm is about 90 MB and works on Chromebooks and phones.
        // WebGPU needs the much larger full precision model.
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (progress: { status?: string; progress?: number }) => {
          if (progress?.status === 'progress' && typeof progress.progress === 'number') {
            emitStatus(`Loading the free Kokoro voice, ${Math.round(progress.progress)} percent. First time only.`);
          }
        },
      } as never);
      modelReady = true;
      emitStatus('Kokoro voice ready. It runs free on this device.');
      return tts as unknown as KokoroInstance;
    })().catch((error) => {
      modelPromise = null;
      modelReady = false;
      emitStatus('Kokoro could not load, so Atlas is using the browser voice.');
      throw error;
    });
  }
  return modelPromise;
}

export interface KokoroSpeakOptions {
  isCancelled?: () => boolean;
  onAudio?: (audio: HTMLAudioElement) => void;
}

// Speak sentence by sentence so long replies start sooner and can stop
// cleanly when the person interrupts. Returns false on any failure so
// the caller can fall back to the browser voice.
export async function speakWithKokoro(
  text: string,
  pref: VoicePreference,
  options: KokoroSpeakOptions = {},
): Promise<boolean> {
  const chunks = speechChunks(text, 220);
  if (!chunks.length) return false;
  try {
    const tts = await loadKokoro();
    for (const chunk of chunks) {
      if (options.isCancelled?.()) return true;
      const generated = await tts.generate(chunk, { voice: pref.voiceId, speed: 1 });
      if (options.isCancelled?.()) return true;
      const url = URL.createObjectURL(generated.toBlob());
      try {
        await new Promise<void>((resolve, reject) => {
          const audio = new Audio(url);
          options.onAudio?.(audio);
          audio.onended = () => resolve();
          audio.onerror = () => reject(new Error('Kokoro audio could not play.'));
          audio.play().catch(reject);
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return true;
  } catch {
    return false;
  }
}
