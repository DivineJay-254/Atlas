import { useCallback, useEffect, useRef, useState } from 'react';

interface UseVoiceEngineOptions {
  status: 'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING';
  onVoiceDirective: (transcript: string) => void;
  onBargeIn: () => void;
  getSpeakingText?: () => string;
  setVoicePitchHz: (hz: number) => void;
}

export interface VoiceEngineState {
  isMicActive: boolean;
  alwaysOnWakeWord: boolean;
  isAwakeWindow: boolean;
  interimTranscript: string;
  audioLevel: number;
  waveformBars: number[];
  wakeStatusNote: string;
  toggleMic: () => void;
  pushToTalk: () => void;
  isVoiceSupported: boolean;
  toggleAlwaysOnWakeWord: () => void;
  muteMic: (note?: string) => void;
  unmuteMic: () => void;
}

const DEFAULT_BARS = [12, 18, 26, 20, 14, 24, 30, 18, 12, 22, 28, 16];

// Voice anti-false-trigger thresholds
const MIN_SPEECH_CONFIDENCE = 0.45;
const MIN_WAKE_WORD_CONFIDENCE = 0.65;
const MIN_UTTERANCE_DURATION_MS = 250;
const MIN_DIRECTIVE_CHARS = 4;
const ECHO_COOLDOWN_MS = 250;

const WAKE_WORD_RE = /\b(?:hey\s+|ok(?:ay)?\s+)?atlas\b[,:\s]*/i;
const INTERRUPT_SPEECH_RE =
  /\b(?:(?:hey\s+|ok(?:ay)?\s+)?atlas[\s,]+(?:stop|wait|cancel|quiet|hush|hold\s+on)|stop\s+talking|quiet\s+down|shut\s+up|be\s+quiet|cancel\s+speech)\b/i;
const SHUT_UP_RE =
  /\b(?:(?:hey\s+)?atlas[\s,]+)?(?:shut\s+up|be\s+quiet|quiet\s+down|stop\s+talking|stop\s+listening|mute\s+(?:the\s+)?mic|mic\s+off|go\s+to\s+sleep|silence)\b/i;
const AMBIENT_FILLER_RE = /^(?:uh+|um+|ah+|eh+|hm+|mm+|oh+|yeah|yes|no|ok|okay|huh|hmm)$/i;

function normalizedTokens(text: string): string[] {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
}

// Atlas must not interrupt itself, but it also must not go deaf while
// speaking. A transcript is echo only when most of its words are the
// words Atlas is currently saying. Anything else is the person.
export function isEchoTranscript(transcript: string, speakingText = ''): boolean {
  const heard = normalizedTokens(transcript);
  const spoken = normalizedTokens(speakingText);
  if (!heard.length || !spoken.length) return false;
  const heardText = heard.join(' ');
  const spokenText = spoken.join(' ');
  if (heard.length >= 3 && spokenText.includes(heardText)) return true;
  const spokenSet = new Set(spoken);
  const overlap = heard.filter((word) => spokenSet.has(word)).length;
  return heard.length >= 2 && overlap / heard.length >= 0.72;
}

export function isBargeInSpeech(text: string, speakingText = ''): boolean {
  const clean = String(text || '').trim();
  if (!clean || isEchoTranscript(clean, speakingText)) return false;
  if (/^(stop|wait|hold on|quiet|cancel)[.!?]*$/i.test(clean) || INTERRUPT_SPEECH_RE.test(clean) || SHUT_UP_RE.test(clean)) return true;
  const words = normalizedTokens(clean);
  return words.length >= 2 || clean.replace(/[^a-z0-9]/gi, '').length >= 8;
}

function isMeaningfulSpeech(text: string): boolean {
  const cleaned = text.replace(/[^\w\s]/g, '').trim();
  if (cleaned.length < MIN_DIRECTIVE_CHARS) return false;
  if (AMBIENT_FILLER_RE.test(cleaned)) return false;
  return true;
}

export function useVoiceEngine({
  status,
  onVoiceDirective,
  onBargeIn,
  getSpeakingText,
  setVoicePitchHz,
}: UseVoiceEngineOptions): VoiceEngineState {
  // Default ON unless the user says "shut up" or manually toggles mic off
  const [isMicActive, setIsMicActive] = useState(false);
  const [alwaysOnWakeWord, setAlwaysOnWakeWord] = useState(() => { try { return localStorage.getItem('atlas-wake-word') === 'on'; } catch { return false; } });
  const [awakeUntil, setAwakeUntil] = useState<number>(0);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(DEFAULT_BARS);
  const [wakeStatusNote, setWakeStatusNote] = useState<string>(
    'Push to talk ready. Tap the mic or press Alt plus Space, then speak. Optional Hey Atlas wake word is off by default.'
  );

  const recognitionRef = useRef<any>(null);
  const recognitionRunningRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const speechStartAtRef = useRef<number | null>(null);
  const micSuppressedByUserRef = useRef(false);
  const prevStatusRef = useRef(status);
  const speakingStartedAtRef = useRef<number>(0);
  const speakingEndedAtRef = useRef<number>(0);

  const statusRef = useRef(status);
  const isMicActiveRef = useRef(isMicActive);
  const alwaysOnRef = useRef(alwaysOnWakeWord);
  const awakeUntilRef = useRef(awakeUntil);
  const onVoiceDirectiveRef = useRef(onVoiceDirective);
  const onBargeInRef = useRef(onBargeIn);
  const getSpeakingTextRef = useRef(getSpeakingText);
  const lastBargeInRef = useRef(0);
  const startListeningHardwareRef = useRef<(() => void) | null>(null);

  statusRef.current = status;
  isMicActiveRef.current = isMicActive;
  alwaysOnRef.current = alwaysOnWakeWord;
  awakeUntilRef.current = awakeUntil;
  onVoiceDirectiveRef.current = onVoiceDirective;
  onBargeInRef.current = onBargeIn;
  getSpeakingTextRef.current = getSpeakingText;

  useEffect(() => {
    if (status === 'SPEAKING' && isMicActiveRef.current && !micSuppressedByUserRef.current) {
      // Full duplex: recognition stays armed while Atlas talks so the
      // person can interrupt mid sentence instead of waiting.
      startListeningHardwareRef.current?.();
    }
    if (prevStatusRef.current !== 'SPEAKING' && status === 'SPEAKING') {
      speakingStartedAtRef.current = Date.now();
    }
    if (prevStatusRef.current === 'SPEAKING' && status !== 'SPEAKING') {
      speakingEndedAtRef.current = Date.now();
    }
    prevStatusRef.current = status;
  }, [status]);

  const triggerBargeInIfSpeaking = useCallback(() => {
    const now = Date.now();
    if (statusRef.current === 'SPEAKING' && now - lastBargeInRef.current > 500) {
      lastBargeInRef.current = now;
      onBargeInRef.current();
    }
  }, []);

  const stopAudioAnalysis = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);
    setWaveformBars(DEFAULT_BARS);
  }, []);

  const startAudioAnalysis = useCallback(async () => {
    if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume().catch(() => {});
    }
    if (mediaStreamRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!isMicActiveRef.current || micSuppressedByUserRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;

      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      analyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const buffer = new Float32Array(analyser.fftSize);
      const freqBins = new Uint8Array(analyser.frequencyBinCount);
      let loudFrames = 0;

      const detectPitchAndVolume = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getFloatTimeDomainData(buffer);
        analyserRef.current.getByteFrequencyData(freqBins);

        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
          sum += buffer[i] * buffer[i];
        }
        const rms = Math.sqrt(sum / buffer.length);
        const level = Math.min(100, Math.round(rms * 400));
        setAudioLevel(level);

        const bars: number[] = [];
        for (let b = 0; b < 12; b++) {
          const val = freqBins[2 + b * 3] || 0;
          bars.push(Math.max(12, Math.min(100, Math.round((val / 255) * 100))));
        }
        setWaveformBars(bars);

        // Require sustained loud energy + explicit awake window well after TTS starts
        if (
          rms > 0.085 &&
          statusRef.current === 'SPEAKING' &&
          Date.now() - speakingStartedAtRef.current > 350
        ) {
          loudFrames += 1;
          if (loudFrames >= 7) {
            triggerBargeInIfSpeaking();
            loudFrames = 0;
          }
        } else {
          loudFrames = 0;
        }

        // Skip pitch estimation while Atlas is speaking so Atlas speech is not measured as the user
        const inEchoWindow =
          statusRef.current === 'SPEAKING' ||
          Date.now() - speakingEndedAtRef.current < ECHO_COOLDOWN_MS;

        if (!inEchoWindow && rms > 0.025) {
          let bestOffset = -1;
          let bestCorrelation = 0;
          const sampleRate = audioCtx.sampleRate;
          const minSamples = Math.floor(sampleRate / 350);
          const maxSamples = Math.floor(sampleRate / 75);

          for (let offset = minSamples; offset <= maxSamples; offset++) {
            let correlation = 0;
            for (let i = 0; i < buffer.length - offset; i++) {
              correlation += buffer[i] * buffer[i + offset];
            }
            if (correlation > bestCorrelation) {
              bestCorrelation = correlation;
              bestOffset = offset;
            }
          }

          if (bestOffset > 0) {
            const detectedPitch = Math.round(sampleRate / bestOffset);
            if (detectedPitch >= 75 && detectedPitch <= 350) {
              setVoicePitchHz(detectedPitch);
            }
          }
        }

        animFrameRef.current = requestAnimationFrame(detectPitchAndVolume);
      };

      detectPitchAndVolume();
    } catch (err: any) {
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setWakeStatusNote('Click anywhere or allow mic permission to arm always-on voice');
      }
    }
  }, [setVoicePitchHz, triggerBargeInIfSpeaking]);

  const stopListeningHardware = useCallback(() => {
    speechStartAtRef.current = null;
    recognitionRunningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
    }
    stopAudioAnalysis();
  }, [stopAudioAnalysis]);

  const startListeningHardware = useCallback(() => {
    if (micSuppressedByUserRef.current) return;
    speechStartAtRef.current = null;
    if (recognitionRef.current && !recognitionRunningRef.current) {
      try {
        recognitionRef.current.start();
        recognitionRunningRef.current = true;
      } catch {
        // Already running or awaiting user gesture
      }
    }
    void startAudioAnalysis();
  }, [startAudioAnalysis]);

  startListeningHardwareRef.current = startListeningHardware;

  const muteMic = useCallback(
    (note?: string) => {
      micSuppressedByUserRef.current = true;
      isMicActiveRef.current = false;
      alwaysOnRef.current = false;
      setIsMicActive(false);
      setAlwaysOnWakeWord(false);
      setAwakeUntil(0);
      setInterimTranscript('');
      setWakeStatusNote(
        note || 'Mic off. Tap the mic or press Alt plus Space to talk.'
      );
      stopListeningHardware();
    },
    [stopListeningHardware]
  );

  const unmuteMic = useCallback(() => {
    micSuppressedByUserRef.current = false;
    isMicActiveRef.current = true;
    alwaysOnRef.current = true;
    setIsMicActive(true);
    setAlwaysOnWakeWord(true);
    setAwakeUntil(0);
    setWakeStatusNote('Hey Atlas wake word on. Say Hey Atlas, then your command. Turn it off any time in Settings.');
    startListeningHardware();
  }, [startListeningHardware]);

  // Synthetic harmonic waveform pulse when Atlas is speaking or computing without active mic stream
  useEffect(() => {
    if (isMicActive) return;
    if (status !== 'SPEAKING' && status !== 'COMPUTING') {
      setWaveformBars(DEFAULT_BARS);
      return;
    }
    let phase = 0;
    const timer = setInterval(() => {
      phase += 0.45;
      const next = Array.from({ length: 12 }, (_, idx) => {
        const amp = status === 'SPEAKING' ? 68 : 42;
        const val = 18 + Math.abs(Math.sin(phase + idx * 0.55)) * amp;
        return Math.round(val);
      });
      setWaveformBars(next);
    }, 90);
    return () => clearInterval(timer);
  }, [isMicActive, status]);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = window.localStorage.getItem('atlas.language.v1') === 'sw' ? 'sw-KE' : 'en-CA';

      recognition.onstart = () => {
        recognitionRunningRef.current = true;
      };

      recognition.onspeechstart = () => {
        if (speechStartAtRef.current === null) {
          speechStartAtRef.current = Date.now();
        }
      };

      recognition.onsoundstart = () => {
        if (speechStartAtRef.current === null) {
          speechStartAtRef.current = Date.now();
        }
      };

      recognition.onresult = (event: any) => {
        if (micSuppressedByUserRef.current || !isMicActiveRef.current) return;

        let interim = '';
        let final = '';
        let confidenceSum = 0;
        let confidenceCount = 0;

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const alt = event.results[i][0];
          if (event.results[i].isFinal) {
            final += alt.transcript;
            if (typeof alt.confidence === 'number' && alt.confidence > 0) {
              confidenceSum += alt.confidence;
              confidenceCount += 1;
            }
          } else {
            interim += alt.transcript;
          }
        }

        // Immediate "shut up" / "stop listening" / "mic off" check. Works even mid-speech
        const combinedPreview = `${final} ${interim}`.trim();
        if (combinedPreview && SHUT_UP_RE.test(combinedPreview)) {
          speechStartAtRef.current = null;
          setInterimTranscript('');
          onBargeInRef.current();
          muteMic('Mic off. Tap the mic or press Alt plus Space to talk.');
          return;
        }

        // Full duplex listening. While Atlas speaks, keep hearing the
        // person. Suppress only transcripts that match Atlas own
        // current words. Any other meaningful speech stops TTS at
        // once and the final transcript becomes the next directive,
        // with no wake word needed because conversation is active.
        const now = Date.now();
        const wasSpeaking = statusRef.current === 'SPEAKING';
        const inEchoCooldown = wasSpeaking || now - speakingEndedAtRef.current < ECHO_COOLDOWN_MS;
        const speakingText = getSpeakingTextRef.current?.() || '';
        if (inEchoCooldown && combinedPreview && isEchoTranscript(combinedPreview, speakingText)) {
          speechStartAtRef.current = null;
          setInterimTranscript('');
          return;
        }
        if (wasSpeaking && combinedPreview && isBargeInSpeech(combinedPreview, speakingText)) {
          triggerBargeInIfSpeaking();
          if (!final.trim()) {
            if (speechStartAtRef.current === null) speechStartAtRef.current = now;
            setInterimTranscript(interim.trim());
            return;
          }
        } else if (inEchoCooldown && !wasSpeaking && combinedPreview && !final.trim()) {
          // Brief tail echo right after TTS ends. Final speech still counts.
          return;
        }

        if (interim.trim()) {
          if (speechStartAtRef.current === null) {
            speechStartAtRef.current = Date.now();
          }
          setInterimTranscript(interim.trim());
          const durationSoFar = Date.now() - speechStartAtRef.current;
          if (
            durationSoFar >= 300 &&
            (!alwaysOnRef.current ||
              WAKE_WORD_RE.test(interim) ||
              Date.now() < awakeUntilRef.current)
          ) {
            triggerBargeInIfSpeaking();
          }
        }

        if (final && final.trim()) {
          const cleanFinal = final.trim();
          const utteranceDurationMs = speechStartAtRef.current
            ? Date.now() - speechStartAtRef.current
            : MIN_UTTERANCE_DURATION_MS;
          speechStartAtRef.current = null;
          setInterimTranscript('');

          if (SHUT_UP_RE.test(cleanFinal)) {
            onBargeInRef.current();
            muteMic('Mic off. Tap the mic or press Alt plus Space to talk.');
            return;
          }

          if (wasSpeaking && isBargeInSpeech(cleanFinal, speakingText)) {
            const stripped = cleanFinal.replace(WAKE_WORD_RE, '').trim() || cleanFinal;
            setWakeStatusNote(`Interrupted. Listening: "${stripped}"`);
            onVoiceDirectiveRef.current(stripped);
            return;
          }

          const avgConfidence = confidenceCount > 0 ? confidenceSum / confidenceCount : null;
          const meetsConfidence =
            avgConfidence === null || avgConfidence >= MIN_SPEECH_CONFIDENCE;
          const meetsDuration = utteranceDurationMs >= MIN_UTTERANCE_DURATION_MS;

          if (!meetsConfidence) {
            setWakeStatusNote(
              `Ignored low-confidence audio (${Math.round((avgConfidence || 0) * 100)}%)`
            );
            return;
          }

          if (alwaysOnRef.current) {
            const wakeMatch = cleanFinal.match(WAKE_WORD_RE);

            if (wakeMatch) {
              const wakeConfidenceOk =
                avgConfidence === null || avgConfidence >= MIN_WAKE_WORD_CONFIDENCE;
              if (!wakeConfidenceOk) {
                setWakeStatusNote('Ignored uncertain wake-word match');
                return;
              }

              const stripped = cleanFinal.replace(WAKE_WORD_RE, '').trim();
              if (stripped.length > 0) {
                if (SHUT_UP_RE.test(stripped)) {
                  onBargeInRef.current();
                  muteMic('Mic off. Tap the mic or press Alt plus Space to talk.');
                  return;
                }
                if (!meetsDuration || !isMeaningfulSpeech(stripped)) {
                  setWakeStatusNote('Ignored short accidental utterance after "Atlas"');
                  return;
                }
                triggerBargeInIfSpeaking();
                setAwakeUntil(0);
                setWakeStatusNote(`Wake command accepted: "${stripped}"`);
                onVoiceDirectiveRef.current(stripped);
              } else {
                triggerBargeInIfSpeaking();
                setAwakeUntil(Date.now() + 10_000);
                setWakeStatusNote('Atlas heard you. Listening for your command.');
              }
            } else if (Date.now() < awakeUntilRef.current) {
              if (!meetsDuration || !isMeaningfulSpeech(cleanFinal)) {
                setWakeStatusNote('Ignored short background noise during wake window');
                return;
              }
              triggerBargeInIfSpeaking();
              setAwakeUntil(0);
              setWakeStatusNote(`Directive captured: "${cleanFinal}"`);
              onVoiceDirectiveRef.current(cleanFinal);
            } else {
              setWakeStatusNote('Push to talk ready. Tap the mic or press Alt plus Space, then speak. Optional Hey Atlas wake word is off by default.');
            }
          } else {
            if (!meetsDuration || !isMeaningfulSpeech(cleanFinal)) {
              setWakeStatusNote('Ignored short or ambient background utterance');
              return;
            }
            triggerBargeInIfSpeaking();
            onVoiceDirectiveRef.current(cleanFinal);
          }
        }
      };

      recognition.onerror = (err: any) => {
        speechStartAtRef.current = null;
        recognitionRunningRef.current = false;
        if (err?.error === 'not-allowed' || err?.error === 'service-not-allowed') {
          setWakeStatusNote('Allow microphone permission or tap the Arc Core to speak');
          return;
        }
        if (err?.error !== 'no-speech' && err?.error !== 'aborted') {
          console.warn('Speech recognition warning:', err?.error || err);
        }
      };

      recognition.onend = () => {
        speechStartAtRef.current = null;
        recognitionRunningRef.current = false;
        if ((isMicActiveRef.current || alwaysOnRef.current) && !micSuppressedByUserRef.current) {
          setTimeout(() => {
            if ((isMicActiveRef.current || alwaysOnRef.current) && !micSuppressedByUserRef.current) {
              try {
                recognition.start();
                recognitionRunningRef.current = true;
              } catch {
                // Already started or requires user gesture
              }
            }
          }, 80);
        }
      };

      recognitionRef.current = recognition;
    }

    // Instant use with privacy first. Mic stays off until push to talk or wake word is enabled.

    // Ensure browser audio/mic unlocks on first user gesture if pre-gesture start was blocked
    const armOnFirstGesture = () => {
      if (isMicActiveRef.current && !micSuppressedByUserRef.current) {
        startListeningHardware();
      }
    };
    window.addEventListener('pointerdown', armOnFirstGesture, { passive: true });
    window.addEventListener('keydown', armOnFirstGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', armOnFirstGesture);
      window.removeEventListener('keydown', armOnFirstGesture);
      stopListeningHardware();
    };
  }, [muteMic, startListeningHardware, stopListeningHardware, triggerBargeInIfSpeaking]);

  const toggleMic = () => {
    if (isMicActive) {
      muteMic('Mic off. Tap the mic or press Alt plus Space to talk.');
    } else {
      micSuppressedByUserRef.current = false;
      alwaysOnRef.current = false;
      isMicActiveRef.current = true;
      setAlwaysOnWakeWord(false);
      setIsMicActive(true);
      setWakeStatusNote('Listening. Speak now. Tap the mic again to stop.');
      startListeningHardware();
    }
  };

  const toggleAlwaysOnWakeWord = () => {
    if (alwaysOnWakeWord) {
      try { localStorage.setItem('atlas-wake-word', 'off'); } catch {}
      muteMic('Hey Atlas wake word off. Tap the mic or press Alt plus Space to talk.');
    } else {
      try { localStorage.setItem('atlas-wake-word', 'on'); } catch {}
      unmuteMic();
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && event.code === 'Space') {
        event.preventDefault();
        toggleMic();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return {
    isMicActive,
    alwaysOnWakeWord,
    isAwakeWindow: isMicActive && (!alwaysOnWakeWord || Date.now() < awakeUntil),
    interimTranscript,
    audioLevel,
    waveformBars,
    wakeStatusNote,
    toggleMic,
    pushToTalk: toggleMic,
    isVoiceSupported: typeof window !== 'undefined' && Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition),
    toggleAlwaysOnWakeWord,
    muteMic,
    unmuteMic,
  };
}
