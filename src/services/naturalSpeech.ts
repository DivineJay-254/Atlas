// Natural spoken voice for Atlas.
// Goal: sound like a warm person talking with you, not a machine reading
// a status report. We pick the most human voice the browser offers,
// speak in short sentence chunks with real pauses, and clean stiff
// template wording before anything is spoken.

const NATURAL_HINTS = [
  'natural', 'neural', 'premium', 'enhanced', 'online',
  'aria', 'jenny', 'libby', 'sonia', 'ryan', 'guy', 'christopher',
  'eric', 'brian', 'emma', 'ava', 'andrew', 'samantha', 'karen',
  'moira', 'tessa', 'serena', 'daniel', 'google uk english female',
  'google us english',
];
const ROBOTIC_HINTS = ['espeak', 'festival', 'compact', 'eloquence', 'robot'];

export function scoreVoice(voice: SpeechSynthesisVoice, lang = 'en'): number {
  const name = voice.name.toLowerCase();
  const voiceLang = (voice.lang || '').toLowerCase().replace('_', '-');
  let score = 0;
  if (voiceLang.startsWith(lang.toLowerCase())) score += 40;
  else if (voiceLang.startsWith('en')) score += 15;
  else return -100;
  if (voiceLang === 'en-ca') score += 8;
  if (voiceLang === 'en-us') score += 6;
  if (voiceLang === 'en-gb') score += 5;
  NATURAL_HINTS.forEach((hint, i) => {
    if (name.includes(hint)) score += 30 - Math.min(i, 20);
  });
  if (name.includes('microsoft') && name.includes('natural')) score += 25;
  if (name.includes('google')) score += 12;
  if (!voice.localService) score += 6; // cloud voices are usually neural
  ROBOTIC_HINTS.forEach((hint) => { if (name.includes(hint)) score -= 60; });
  if (voice.default) score += 2;
  return score;
}

export function pickNaturalVoice(
  voices: SpeechSynthesisVoice[],
  lang = 'en',
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const ranked = [...voices]
    .map((voice) => ({ voice, score: scoreVoice(voice, lang) }))
    .filter((entry) => entry.score > -100)
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.voice || voices[0];
}

// Voices often load late. Wait briefly for the good ones instead of
// grabbing the first robotic default.
export function loadVoices(timeoutMs = 1200): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve([]);
    const synth = window.speechSynthesis;
    const ready = synth.getVoices();
    if (ready.length > 1) return resolve(ready);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      synth.removeEventListener?.('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener?.('voiceschanged', finish);
    setTimeout(finish, timeoutMs);
  });
}

// Turn written reply text into something a person would actually say.
export function prepareSpokenText(text: string): string {
  let out = String(text || '')
    .replace(/```[\s\S]*?```/g, ' I put the code on screen for you. ')
    .replace(/https?:\/\/\S+/g, 'the link on screen')
    .replace(/[*#`_>]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\b(Sir|Madam)\b[,.]?/g, '')
    .replace(/\bcommander\b/gi, '')
    .replace(/\bAtlas is ready\b/gi, "I'm ready")
    .replace(/\bAtlas standby\b/gi, "I'm here whenever you're ready")
    .replace(/\bSystem check complete\b/gi, "Okay, I checked your computer")
    .replace(/\bWork focus started\b/gi, "Focus time started")
    .replace(/\bEmergency stop on\b/gi, "Okay, I've stopped everything")
    .replace(/\bEmergency stop released\b/gi, "Okay, we're good to go again")
    .replace(/\bI am\b/g, "I'm")
    .replace(/\bI will\b/g, "I'll")
    .replace(/\bI have\b/g, "I've")
    .replace(/\bYou are welcome\b/g, "You're welcome")
    .replace(/\bdo not\b/gi, "don't")
    .replace(/\bcannot\b/gi, "can't")
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
  out = out.replace(/^[,.\s]+/, '');
  if (out) out = out.charAt(0).toUpperCase() + out.slice(1);
  return out.slice(0, 900);
}

// Split into sentence sized chunks so the voice breathes between
// thoughts instead of droning through one long block.
export function speechChunks(text: string, maxLen = 180): string[] {
  const clean = prepareSpokenText(text);
  if (!clean) return [];
  const sentences = clean.match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g) || [clean];
  const chunks: string[] = [];
  let current = '';
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (sentence.length > maxLen) {
      if (current) { chunks.push(current); current = ''; }
      const parts = sentence.split(/,\s+/);
      let piece = '';
      for (const part of parts) {
        if ((piece + ', ' + part).length > maxLen && piece) {
          chunks.push(piece.endsWith('.') ? piece : piece + '.');
          piece = part;
        } else {
          piece = piece ? piece + ', ' + part : part;
        }
      }
      if (piece) chunks.push(piece.endsWith('.') || piece.endsWith('!') || piece.endsWith('?') ? piece : piece + '.');
      continue;
    }
    if ((current + ' ' + sentence).trim().length > maxLen && current) {
      chunks.push(current);
      current = sentence;
    } else {
      current = current ? current + ' ' + sentence : sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

// Slight, human variation. Never the same flat rate and pitch.
export function naturalProsody(index: number, total: number): { rate: number; pitch: number; pauseAfterMs: number } {
  const isLast = index === total - 1;
  return {
    rate: isLast ? 0.95 : 0.97 + (index % 3) * 0.015,
    pitch: 1.0 + ((index % 3) - 1) * 0.02,
    pauseAfterMs: isLast ? 0 : 260,
  };
}
