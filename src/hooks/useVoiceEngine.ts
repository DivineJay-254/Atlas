import { useCallback, useEffect, useRef, useState } from 'react';

interface UseVoiceEngineOptions {
  status: 'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING';
  commanderTitle: 'Sir' | 'Madam';
  onCommanderTitleChange: (title: 'Sir' | 'Madam') => void;
  onVoiceDirective: (transcript: string) => void;
  onBargeIn: () => void;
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
  toggleAlwaysOnWakeWord: () => void;
}

const DEFAULT_BARS = [12, 18, 26, 20, 14, 24, 30, 18, 12, 22, 28, 16];

export function useVoiceEngine({
  status,
  commanderTitle,
  onCommanderTitleChange,
  onVoiceDirective,
  onBargeIn,
  setVoicePitchHz,
}: UseVoiceEngineOptions): VoiceEngineState {
  const [isMicActive, setIsMicActive] = useState(false);
  const [alwaysOnWakeWord, setAlwaysOnWakeWord] = useState(false);
  const [awakeUntil, setAwakeUntil] = useState<number>(0);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(DEFAULT_BARS);
  const [wakeStatusNote, setWakeStatusNote] = useState<string>('');

  const recognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const statusRef = useRef(status);
  const isMicActiveRef = useRef(isMicActive);
  const alwaysOnRef = useRef(alwaysOnWakeWord);
  const awakeUntilRef = useRef(awakeUntil);
  const commanderTitleRef = useRef(commanderTitle);
  const onVoiceDirectiveRef = useRef(onVoiceDirective);
  const onBargeInRef = useRef(onBargeIn);
  const onTitleChangeRef = useRef(onCommanderTitleChange);
  const lastBargeInRef = useRef(0);

  statusRef.current = status;
  isMicActiveRef.current = isMicActive;
  alwaysOnRef.current = alwaysOnWakeWord;
  awakeUntilRef.current = awakeUntil;
  commanderTitleRef.current = commanderTitle;
  onVoiceDirectiveRef.current = onVoiceDirective;
  onBargeInRef.current = onBargeIn;
  onTitleChangeRef.current = onCommanderTitleChange;

  const triggerBargeInIfSpeaking = useCallback(() => {
    const now = Date.now();
    if (statusRef.current === 'SPEAKING' && now - lastBargeInRef.current > 400) {
      lastBargeInRef.current = now;
      onBargeInRef.current();
    }
  }, []);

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
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript;
        } else {
          interim += event.results[i][0].transcript;
        }
      }

      if (interim.trim()) {
        setInterimTranscript(interim.trim());
        if (
          !alwaysOnRef.current ||
          interim.toLowerCase().includes('atlas') ||
          Date.now() < awakeUntilRef.current
        ) {
          triggerBargeInIfSpeaking();
        }
      }

      if (final && final.trim()) {
        const cleanFinal = final.trim();
        setInterimTranscript('');

        if (alwaysOnRef.current) {
          const lower = cleanFinal.toLowerCase();
          const wakeMatch = lower.match(/\b(?:hey\s+|ok(?:ay)?\s+)?atlas\b[,:\s]*/i);

          if (wakeMatch) {
            triggerBargeInIfSpeaking();
            const stripped = cleanFinal
              .replace(/\b(?:hey\s+|ok(?:ay)?\s+)?atlas\b[,:\s]*/i, '')
              .trim();
            if (stripped.length > 0) {
              setAwakeUntil(0);
              setWakeStatusNote(`Wake command accepted: "${stripped}"`);
              onVoiceDirectiveRef.current(stripped);
            } else {
              setAwakeUntil(Date.now() + 12_000);
              setWakeStatusNote('Wake word "Atlas" detected — listening for directive...');
            }
          } else if (Date.now() < awakeUntilRef.current) {
            triggerBargeInIfSpeaking();
            setAwakeUntil(0);
            setWakeStatusNote(`Directive captured: "${cleanFinal}"`);
            onVoiceDirectiveRef.current(cleanFinal);
          } else {
            setWakeStatusNote(`Standby (heard "${cleanFinal.slice(0, 28)}..." — say "Atlas")`);
          }
        } else {
          triggerBargeInIfSpeaking();
          onVoiceDirectiveRef.current(cleanFinal);
        }
      }
    };

    recognition.onerror = (err: any) => {
      if (err?.error !== 'no-speech' && err?.error !== 'aborted') {
        console.warn('Speech recognition warning:', err?.error || err);
      }
    };

    recognition.onend = () => {
      if (isMicActiveRef.current || alwaysOnRef.current) {
        setTimeout(() => {
          if (isMicActiveRef.current || alwaysOnRef.current) {
            try {
              recognition.start();
            } catch {
              // Already started
            }
          }
        }, 250);
      }
    };

    recognitionRef.current = recognition;

    return () => {
      try {
        recognition.stop();
      } catch {
        // Ignore
      }
    };
  }, [triggerBargeInIfSpeaking]);

  const startAudioAnalysis = async () => {
    if (mediaStreamRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = audioCtx;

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

        if (rms > 0.055 && statusRef.current === 'SPEAKING') {
          loudFrames += 1;
          if (loudFrames >= 4 && (!alwaysOnRef.current || Date.now() < awakeUntilRef.current)) {
            triggerBargeInIfSpeaking();
            loudFrames = 0;
          }
        } else {
          loudFrames = 0;
        }

        if (rms > 0.02) {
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
              if (detectedPitch >= 160 && commanderTitleRef.current !== 'Madam') {
                onTitleChangeRef.current('Madam');
              } else if (detectedPitch < 160 && commanderTitleRef.current !== 'Sir') {
                onTitleChangeRef.current('Sir');
              }
            }
          }
        }

        animFrameRef.current = requestAnimationFrame(detectPitchAndVolume);
      };

      detectPitchAndVolume();
    } catch (err) {
      console.warn('Microphone access denied or audio context failed:', err);
    }
  };

  const stopAudioAnalysis = () => {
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
  };

  useEffect(() => {
    return () => {
      stopAudioAnalysis();
    };
  }, []);

  const startListeningHardware = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.start();
      } catch {
        // Already running
      }
    }
    startAudioAnalysis();
  };

  const stopListeningHardware = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
    }
    stopAudioAnalysis();
  };

  const toggleMic = () => {
    if (isMicActive) {
      setIsMicActive(false);
      setAlwaysOnWakeWord(false);
      setAwakeUntil(0);
      setWakeStatusNote('');
      stopListeningHardware();
    } else {
      setAlwaysOnWakeWord(false);
      setIsMicActive(true);
      setWakeStatusNote('Direct voice stream active (barge-in enabled)');
      startListeningHardware();
    }
  };

  const toggleAlwaysOnWakeWord = () => {
    if (alwaysOnWakeWord) {
      setAlwaysOnWakeWord(false);
      setIsMicActive(false);
      setAwakeUntil(0);
      setWakeStatusNote('');
      stopListeningHardware();
    } else {
      setAlwaysOnWakeWord(true);
      setIsMicActive(true);
      setWakeStatusNote('Always-On Wake Word armed — say "Atlas ..."');
      startListeningHardware();
    }
  };

  return {
    isMicActive,
    alwaysOnWakeWord,
    isAwakeWindow: alwaysOnWakeWord && Date.now() < awakeUntil,
    interimTranscript,
    audioLevel,
    waveformBars,
    wakeStatusNote,
    toggleMic,
    toggleAlwaysOnWakeWord,
  };
}
