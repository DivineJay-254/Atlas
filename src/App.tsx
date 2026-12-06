import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Send,
  Shield,
  Terminal,
  Volume2,
  VolumeX,
  Sparkles,
  Eye,
  EyeOff,
  Brain,
  Upload,
  Monitor,
  AlertTriangle,
  X,
  Mail,
  CheckCircle,
  Lock,
  Undo2,
  Mic,
  MicOff,
  PictureInPicture2,
  ChevronDown,
  ChevronUp,
  Sun,
  Sliders,
  FolderKanban,
  Wrench,
  Settings,
  MessageSquare,
  Cpu,
  HardDrive,
  ArrowRight,
  Play,
  Trash2,
  Radio,
  Laptop,
  Power,
  AppWindow,
  Flame,
  RefreshCw,
} from 'lucide-react';
import { DirectivesFeed } from './components/DirectivesFeed';
import { TerminalDrawer } from './components/TerminalDrawer';
import { MemoryModal } from './components/MemoryModal';
import { PipMiniHud } from './components/PipMiniHud';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AtlasRobotAvatar } from './components/AtlasRobotAvatar';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { useBridgeSocket } from './hooks/useBridgeSocket';
import { safeFetchJson } from './utils/safeFetchJson';
import {
  AtlasModelId,
  LearningCategory,
  MemoryPreferences,
  MemoryState,
  Message,
  PendingEmailDraft,
  PredictiveIntent,
  ProactiveAlert,
  SynthesizedSkill,
  SystemSpecs,
  WeatherData,
} from './types';

type DrawerTab = 'feed' | 'controls' | 'skills' | 'settings';

export default function App() {
  const [commanderTitle, setCommanderTitle] = useState<'Sir' | 'Madam'>('Sir');
  const [atlasModel, setAtlasModel] = useState<AtlasModelId>('gemini-4-hydrogen');
  const [voicePitchHz, setVoicePitchHz] = useState<number>(128);
  const [status, setStatus] = useState<'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING'>('IDLE');
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  // Floating HUD Drawer & Pop-Out PiP state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DrawerTab>('feed');
  const [previewState, setPreviewState] = useState<'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING' | null>(null);
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const [pipNotice, setPipNotice] = useState<string>('');
  const pipWindowRef = useRef<Window | null>(null);

  // Detect frameless transparent Electron host
  const isElectron = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      Boolean((window as any).atlasElectron?.isElectron) ||
      new URLSearchParams(window.location.search).get('transparent') === '1'
    );
  }, []);

  useEffect(() => {
    if (isElectron) {
      document.documentElement.classList.add('electron-transparent');
      document.body.classList.add('electron-transparent');
    } else {
      document.documentElement.classList.remove('electron-transparent');
      document.body.classList.remove('electron-transparent');
    }
  }, [isElectron]);

  // Consolidated cross-platform bridge + WebSocket handshake
  const {
    bridgeStatus,
    osCapabilities,
    openWindows,
    executeViaBridge,
    refreshBridge,
  } = useBridgeSocket();

  const [volumeLevel, setVolumeLevel] = useState(65);
  const [brightnessLevel, setBrightnessLevel] = useState(80);
  const [controlFeedback, setControlFeedback] = useState<string>('');

  const [inputDirective, setInputDirective] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'init-1',
      role: 'assistant',
      content:
        'Atlas Co-Pilot armed, sir. Unrestricted execution, always-on wake word, and continuous daily self-learning are active.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      commanderTitle: 'Sir',
      modelUsed: 'gemini-4-hydrogen',
    },
  ]);

  const [systemSpecs, setSystemSpecs] = useState<SystemSpecs | null>(null);
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [deviceCoords, setDeviceCoords] = useState<{ lat?: number; lon?: number }>({});

  const [memoryState, setMemoryState] = useState<MemoryState | null>(null);
  const [autoLearningEnabled, setAutoLearningEnabled] = useState(true);
  const [isConsolidatingLearning, setIsConsolidatingLearning] = useState(false);
  const [thresholds, setThresholds] = useState<MemoryPreferences['watchThresholds']>({
    cpu: 85,
    memory: 85,
    battery: 20,
  });

  const [customSkills, setCustomSkills] = useState<SynthesizedSkill[]>([]);
  const [newSkillPrompt, setNewSkillPrompt] = useState('');

  const [activeAlert, setActiveAlert] = useState<ProactiveAlert | null>(null);
  const [pendingDrafts, setPendingDrafts] = useState<PendingEmailDraft[]>([]);
  const [anticipatedIntent, setAnticipatedIntent] = useState<PredictiveIntent | null>(null);

  // Screen Vision State
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [autoVisionWatch, setAutoVisionWatch] = useState(false);
  const [latestSnapshotPreview, setLatestSnapshotPreview] = useState<string | null>(null);
  const [visionStatusNote, setVisionStatusNote] = useState<string>('');
  const [isAnalyzingVision, setIsAnalyzingVision] = useState(false);

  // Modals
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);

  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechSafetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAutoSpeakRef = useRef<{ id: string; text: string } | null>(null);
  const hasUserGestureRef = useRef(false);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isAudioMutedRef = useRef(isAudioMuted);
  isAudioMutedRef.current = isAudioMuted;

  // Full-duplex Barge-In Interruption
  const handleBargeIn = useCallback(() => {
    pendingAutoSpeakRef.current = null;
    if (speechSafetyTimerRef.current) {
      clearTimeout(speechSafetyTimerRef.current);
      speechSafetyTimerRef.current = null;
    }
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current.currentTime = 0;
      currentAudioRef.current = null;
    }
    speechUtteranceRef.current = null;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingAudioId(null);
    setStatus('IDLE');
  }, []);

  const fallbackWebSpeech = useCallback(
    (msgId: string, text: string) => {
      if (!('speechSynthesis' in window)) {
        setPlayingAudioId(null);
        setStatus('IDLE');
        return;
      }

      if (speechSafetyTimerRef.current) {
        clearTimeout(speechSafetyTimerRef.current);
        speechSafetyTimerRef.current = null;
      }

      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();

      const cleanText = text
        .replace(/[*#`_]/g, '')
        .replace(/\[.*?\]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 420);

      if (!cleanText) {
        setPlayingAudioId(null);
        setStatus('IDLE');
        return;
      }

      const utterance = new SpeechSynthesisUtterance(cleanText);
      speechUtteranceRef.current = utterance;

      const voices = window.speechSynthesis.getVoices();
      const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
      if (englishVoices.length > 0) {
        const preferredVoice =
          commanderTitle === 'Madam'
            ? englishVoices.find((v) => /female|zira|samantha|libby|jenny|aria|natural/i.test(v.name)) ||
              englishVoices[0]
            : englishVoices.find((v) => /male|daniel|ryan|guy|george|david|natural/i.test(v.name)) ||
              englishVoices[0];
        utterance.voice = preferredVoice;
      }

      utterance.rate = 1.03;
      utterance.pitch = commanderTitle === 'Madam' ? 1.06 : 0.9;
      utterance.volume = 1;

      const finalize = () => {
        if (speechSafetyTimerRef.current) {
          clearTimeout(speechSafetyTimerRef.current);
          speechSafetyTimerRef.current = null;
        }
        speechUtteranceRef.current = null;
        setPlayingAudioId(null);
        setStatus('IDLE');
      };

      utterance.onend = finalize;
      utterance.onerror = () => {
        if (!hasUserGestureRef.current) {
          pendingAutoSpeakRef.current = { id: msgId, text };
        }
        finalize();
      };

      speechSafetyTimerRef.current = setTimeout(finalize, 20_000);
      window.speechSynthesis.speak(utterance);
    },
    [commanderTitle]
  );

  const playSpeech = useCallback(
    async (msgId: string, text: string) => {
      if (isAudioMutedRef.current) return;

      if (speechSafetyTimerRef.current) {
        clearTimeout(speechSafetyTimerRef.current);
        speechSafetyTimerRef.current = null;
      }
      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
        currentAudioRef.current = null;
      }
      speechUtteranceRef.current = null;
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }

      setPlayingAudioId(msgId);
      setStatus('SPEAKING');

      try {
        const res = await fetch('/api/tts/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, commanderTitle }),
        });

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && contentType.includes('audio')) {
          const audioBlob = await res.blob();
          const audioUrl = URL.createObjectURL(audioBlob);
          const audio = new Audio(audioUrl);
          currentAudioRef.current = audio;

          audio.onended = () => {
            if (currentAudioRef.current === audio) {
              currentAudioRef.current = null;
            }
            setPlayingAudioId(null);
            setStatus('IDLE');
            URL.revokeObjectURL(audioUrl);
          };

          audio.onerror = () => {
            URL.revokeObjectURL(audioUrl);
            fallbackWebSpeech(msgId, text);
          };

          try {
            await audio.play();
            return;
          } catch (playErr: any) {
            URL.revokeObjectURL(audioUrl);
            currentAudioRef.current = null;
            if (playErr?.name === 'NotAllowedError' && !hasUserGestureRef.current) {
              pendingAutoSpeakRef.current = { id: msgId, text };
              setPlayingAudioId(null);
              setStatus('IDLE');
              return;
            }
          }
        }
      } catch {
        // Fallback to browser TTS
      }

      fallbackWebSpeech(msgId, text);
    },
    [commanderTitle, fallbackWebSpeech]
  );

  useEffect(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
    const unlockAudio = () => {
      hasUserGestureRef.current = true;
      if ('speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.resume();
      }
      if (pendingAutoSpeakRef.current && !isAudioMutedRef.current) {
        const queued = pendingAutoSpeakRef.current;
        pendingAutoSpeakRef.current = null;
        void playSpeech(queued.id, queued.text);
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [playSpeech]);

  const fetchMemory = useCallback(async () => {
    const res = await safeFetchJson<MemoryState>('/api/memory');
    if (res.ok && res.data) {
      setMemoryState(res.data);
      if (res.data.preferences?.commanderTitle) {
        setCommanderTitle(res.data.preferences.commanderTitle);
      }
      if (
        res.data.preferences?.atlasModel === 'gemini-4-hydrogen' ||
        res.data.preferences?.atlasModel === 'gemini-3.1-flash-lite'
      ) {
        setAtlasModel(res.data.preferences.atlasModel);
      }
      if (res.data.preferences?.watchThresholds) {
        setThresholds(res.data.preferences.watchThresholds);
      }
      setAutoLearningEnabled(res.data.preferences?.autoLearningEnabled !== false);
    }
  }, []);

  const fetchSkills = useCallback(async () => {
    const res = await safeFetchJson<{ status: string; skills: SynthesizedSkill[] }>('/api/skills');
    if (res.ok && res.data?.skills) {
      setCustomSkills(res.data.skills);
    }
  }, []);

  const fetchPendingDrafts = useCallback(async () => {
    const res = await safeFetchJson<{ drafts: PendingEmailDraft[] }>('/api/email/pending');
    if (res.ok && res.data) {
      setPendingDrafts(res.data.drafts || []);
    }
  }, []);

  const fetchPredictiveIntent = useCallback(async () => {
    const res = await safeFetchJson<{ status: string; intent: PredictiveIntent | null }>(
      '/api/predictive/intent'
    );
    if (res.ok && res.data) {
      setAnticipatedIntent(res.data.intent || null);
    }
  }, []);

  const fetchTelemetry = useCallback(async () => {
    const res = await safeFetchJson<{ status: string; specs: SystemSpecs }>('/api/telemetry/live');
    if (res.ok && res.data?.status === 'success' && res.data.specs) {
      setSystemSpecs(res.data.specs);
    }
  }, []);

  const fetchWeather = useCallback(async (coords?: { lat?: number; lon?: number }) => {
    const q = coords?.lat && coords?.lon ? `?lat=${coords.lat}&lon=${coords.lon}` : '';
    const res = await safeFetchJson<WeatherData & { error?: string }>(`/api/weather${q}`);
    if (res.ok && res.data && !res.data.error) {
      setWeatherData(res.data);
    }
  }, []);

  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          setDeviceCoords(coords);
          fetchWeather(coords);
        },
        () => fetchWeather(),
        { timeout: 4000 }
      );
    } else {
      fetchWeather();
    }

    fetchMemory();
    fetchTelemetry();
    fetchPendingDrafts();
    fetchPredictiveIntent();
    fetchSkills();

    const telemetryInterval = setInterval(fetchTelemetry, 6000);
    const predictiveInterval = setInterval(fetchPredictiveIntent, 30_000);

    const evtSource = new EventSource('/api/alerts/stream');
    evtSource.onmessage = (event) => {
      try {
        const alert: ProactiveAlert = JSON.parse(event.data);
        if (!alert || !alert.id || !alert.message) return;
        setActiveAlert(alert);

        const alertMsg: Message = {
          id: `proactive-${alert.id}`,
          role: 'assistant',
          content: alert.message,
          timestamp: alert.timestamp,
          commanderTitle,
          isProactiveAlert: true,
          modelUsed: 'Proactive Watcher',
        };
        setMessages((prev) => [...prev, alertMsg]);

        if (!isAudioMutedRef.current) {
          playSpeech(alertMsg.id, alert.message);
        }
      } catch {
        // Ignore malformed event
      }
    };
    evtSource.onerror = () => {
      // EventSource auto-reconnects silently
    };

    return () => {
      clearInterval(telemetryInterval);
      clearInterval(predictiveInterval);
      evtSource.close();
    };
  }, [
    fetchMemory,
    fetchTelemetry,
    fetchWeather,
    fetchPendingDrafts,
    fetchPredictiveIntent,
    fetchSkills,
    playSpeech,
    commanderTitle,
  ]);

  // Document Picture-in-Picture Pop-Out Mini Window
  const handleTogglePip = async () => {
    setPipNotice('');
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
      pipWindowRef.current = null;
      setPipContainer(null);
      return;
    }

    const docPip = (window as any).documentPictureInPicture;
    if (!docPip || typeof docPip.requestWindow !== 'function') {
      setPipNotice(
        'Document PiP requires Chromium 116+ (Chrome, Edge, or Chromebook) outside restricted iframes.'
      );
      return;
    }

    try {
      const pipWin: Window = await docPip.requestWindow({
        width: 350,
        height: 290,
      });
      pipWindowRef.current = pipWin;
      pipWin.document.documentElement.className = 'dark';
      pipWin.document.body.className = 'bg-[#050714] text-slate-100 m-0 p-0 overflow-hidden';

      // Copy stylesheets so Tailwind v4 + custom cyber utilities apply cleanly inside PiP window
      Array.from(document.styleSheets).forEach((sheet) => {
        try {
          if (sheet.href) {
            const link = pipWin.document.createElement('link');
            link.rel = 'stylesheet';
            link.href = sheet.href;
            pipWin.document.head.appendChild(link);
          } else {
            const rules = Array.from(sheet.cssRules || [])
              .map((r) => r.cssText)
              .join('\n');
            const style = pipWin.document.createElement('style');
            style.textContent = rules;
            pipWin.document.head.appendChild(style);
          }
        } catch {
          // Cross-origin stylesheet copy skipped
        }
      });

      const mount = pipWin.document.createElement('div');
      mount.id = 'atlas-pip-root';
      pipWin.document.body.appendChild(mount);
      setPipContainer(mount);

      pipWin.addEventListener('pagehide', () => {
        pipWindowRef.current = null;
        setPipContainer(null);
      });
    } catch (err: any) {
      setPipNotice(err?.message || 'Unable to launch Document Picture-in-Picture window.');
    }
  };

  useEffect(() => {
    return () => {
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.close();
      }
    };
  }, []);

  const handleCommanderTitleChange = useCallback(async (nextTitle: 'Sir' | 'Madam') => {
    setCommanderTitle(nextTitle);
    await safeFetchJson('/api/memory/preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commanderTitle: nextTitle }),
    });
  }, []);

  const handleAtlasModelChange = useCallback(async (nextModel: AtlasModelId) => {
    setAtlasModel(nextModel);
    await safeFetchJson('/api/memory/preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ atlasModel: nextModel }),
    });
  }, []);

  const handleUpdateThresholds = async (next: MemoryPreferences['watchThresholds']) => {
    setThresholds(next);
    await safeFetchJson('/api/memory/preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ watchThresholds: next }),
    });
  };

  // OS Hardware Action Helper (via authenticated bridge / /api/tools/execute)
  const runOsAction = async (action: string, params: Record<string, any> = {}) => {
    setControlFeedback('Executing...');
    const res = await executeViaBridge('os_control', { action, ...params });
    setControlFeedback(res?.message || res?.error || `Action '${action}' completed.`);
    return res;
  };

  // Email Confirmation Gate Handlers
  const handleAuthorizeEmail = async (draft: PendingEmailDraft) => {
    const res = await safeFetchJson<any>('/api/email/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId: draft.id }),
    });

    await fetchPendingDrafts();
    await fetchPredictiveIntent();

    const msg: Message = {
      id: `mail-ok-${Date.now()}`,
      role: 'assistant',
      content: res.data?.message || `Email to ${draft.to} authorized and dispatched, ${commanderTitle}.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      commanderTitle,
      modelUsed: 'Email Safety Gate',
    };
    setMessages((prev) => [...prev, msg]);
    if (!isAudioMutedRef.current) {
      playSpeech(msg.id, msg.content);
    }
  };

  const handleCancelEmail = async (draftId: string) => {
    await safeFetchJson('/api/email/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId }),
    });
    await fetchPendingDrafts();
    await fetchPredictiveIntent();
  };

  // Screen Vision helpers
  const captureFrameFromVideo = useCallback((): string | null => {
    const video = screenVideoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;

    const maxWidth = 1280;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    setLatestSnapshotPreview(dataUrl);
    return dataUrl;
  }, []);

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setIsScreenSharing(false);
    setAutoVisionWatch(false);
    setVisionStatusNote('');
  }, []);

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setVisionStatusNote('Display capture blocked — use Upload Frame.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 5, max: 15 } },
        audio: false,
      });
      screenStreamRef.current = stream;
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        await screenVideoRef.current.play();
      }
      stream.getVideoTracks()[0].onended = () => stopScreenShare();
      setIsScreenSharing(true);
      setVisionStatusNote('Live vision feed active.');
      setTimeout(() => captureFrameFromVideo(), 400);
    } catch {
      setVisionStatusNote('Screen share cancelled — upload a frame instead.');
    }
  };

  const analyzeScreenFrame = useCallback(
    async (frameDataUrl: string, autoMode = false, customPrompt?: string) => {
      if (!frameDataUrl) return;
      if (!autoMode) setIsAnalyzingVision(true);

      try {
        const res = await safeFetchJson<any>('/api/vision/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: frameDataUrl,
            mimeType: 'image/jpeg',
            prompt: customPrompt,
            autoMode,
            commanderTitle,
          }),
        });

        if (!res.ok || !res.data) {
          if (!autoMode) setVisionStatusNote(res.error || 'Vision analysis failed.');
          return;
        }

        const data = res.data;
        if (autoMode && data.isNominal) {
          setVisionStatusNote(`Auto-watch nominal (${new Date().toLocaleTimeString()})`);
          return;
        }

        const msg: Message = {
          id: `vis-${Date.now()}`,
          role: 'assistant',
          content: data.analysis,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          commanderTitle,
          modelUsed: data.modelUsed || 'gemini-4-hydrogen',
          visionSnapshot: frameDataUrl,
          isProactiveAlert: Boolean(data.isAlert),
        };
        setMessages((prev) => [...prev, msg]);
        if (!isAudioMutedRef.current) {
          playSpeech(msg.id, data.analysis);
        }
      } finally {
        if (!autoMode) setIsAnalyzingVision(false);
      }
    },
    [commanderTitle, playSpeech]
  );

  useEffect(() => {
    if (!autoVisionWatch || !isScreenSharing) return;
    const interval = setInterval(() => {
      const frame = captureFrameFromVideo();
      if (frame) analyzeScreenFrame(frame, true);
    }, 12_000);
    return () => clearInterval(interval);
  }, [autoVisionWatch, isScreenSharing, captureFrameFromVideo, analyzeScreenFrame]);

  const handleUploadScreenshot = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        setLatestSnapshotPreview(result);
        setVisionStatusNote(`Analyzing "${file.name}"...`);
        analyzeScreenFrame(result, false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Autonomous Daily Self-Learning Controls
  const handleToggleAutoLearning = async () => {
    const next = !autoLearningEnabled;
    setAutoLearningEnabled(next);
    await safeFetchJson('/api/memory/preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autoLearningEnabled: next }),
    });
    fetchMemory();
  };

  const handleConsolidateLearning = async () => {
    if (isConsolidatingLearning) return;
    setIsConsolidatingLearning(true);
    try {
      const res = await safeFetchJson<{ memory?: MemoryState }>('/api/learning/consolidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok && res.data?.memory) {
        setMemoryState(res.data.memory);
      } else {
        await fetchMemory();
      }
    } finally {
      setIsConsolidatingLearning(false);
    }
  };

  const dismissPredictiveIntent = async (id: string) => {
    setAnticipatedIntent(null);
    await safeFetchJson('/api/predictive/dismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    fetchPredictiveIntent();
  };

  // Dispatch multi-step directive to Gemini
  const handleSendDirective = async (directiveText?: string) => {
    const text = (directiveText || inputDirective).trim();
    if (!text) return;

    const lower = text.toLowerCase();

    if (
      /^(?:(?:hey\s+)?atlas[\s,]+)?(?:shut\s+up|be\s+quiet|quiet\s+down|stop\s+talking|stop\s+listening|mute\s+(?:the\s+)?mic|mic\s+off|go\s+to\s+sleep|silence)[.!?]*$/i.test(
        text
      )
    ) {
      setInputDirective('');
      handleBargeIn();
      voice.muteMic('Mic muted ("shut up") — tap orb or say/type "mic on"');
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          role: 'user',
          content: text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          commanderTitle,
        },
        {
          id: `mute-${Date.now()}`,
          role: 'assistant',
          content: `Standing down microphone and audio output, ${commanderTitle}. Say or type "mic on" or tap the Orb when you need me again.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          commanderTitle,
          modelUsed: 'Voice Control',
        },
      ]);
      return;
    }

    if (
      /^(?:(?:hey\s+)?atlas[\s,]+)?(?:mic\s+on|start\s+listening|unmute\s+mic|wake\s+up)[.!?]*$/i.test(
        text
      )
    ) {
      setInputDirective('');
      voice.unmuteMic();
      const reply = `Microphone and wake-word listener armed, ${commanderTitle}.`;
      const msgId = `unmute-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          role: 'user',
          content: text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          commanderTitle,
        },
        {
          id: msgId,
          role: 'assistant',
          content: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          commanderTitle,
          modelUsed: 'Voice Control',
        },
      ]);
      if (!isAudioMutedRef.current) {
        playSpeech(msgId, reply);
      }
      return;
    }

    if (pendingDrafts.length > 0) {
      if (lower === 'confirm send' || lower === 'confirm email' || lower === 'authorize send') {
        setInputDirective('');
        await handleAuthorizeEmail(pendingDrafts[0]);
        return;
      }
      if (lower === 'cancel send' || lower === 'cancel email') {
        setInputDirective('');
        await handleCancelEmail(pendingDrafts[0].id);
        return;
      }
    }

    if (
      anticipatedIntent &&
      ['proceed', 'go ahead', 'do it', 'execute anticipated action', 'approve'].includes(lower)
    ) {
      setInputDirective('');
      const targetDirective = anticipatedIntent.suggestedDirective;
      await dismissPredictiveIntent(anticipatedIntent.id);
      await handleSendDirective(targetDirective);
      return;
    }

    setInputDirective('');
    setStatus('COMPUTING');

    let activeFrame: string | null = null;
    if (isScreenSharing) {
      activeFrame = captureFrameFromVideo();
    } else if (latestSnapshotPreview) {
      activeFrame = latestSnapshotPreview;
    }

    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      commanderTitle,
    };

    setMessages((prev) => [...prev, userMsg]);

    try {
      const history = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await safeFetchJson<any>('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history,
          deviceCoords,
          commanderTitle,
          atlasModel,
          screenFrame: activeFrame,
        }),
      });

      if (!res.ok || !res.data) {
        throw new Error(res.error || 'Directive execution failed.');
      }

      const data = res.data;
      const replyText = data?.reply || `Directive processed, ${commanderTitle}.`;

      const assistantMsg: Message = {
        id: `asst-${Date.now()}`,
        role: 'assistant',
        content: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        commanderTitle,
        toolCalls: data?.toolCalls || [],
        chainedSteps: data?.chainedSteps || 0,
        modelUsed: data?.modelUsed || 'gemini-4-hydrogen',
      };

      setMessages((prev) => [...prev, assistantMsg]);

      if (!isAudioMutedRef.current) {
        playSpeech(assistantMsg.id, replyText);
      } else {
        setStatus('IDLE');
      }

      if (data?.toolCalls) {
        for (const tc of data.toolCalls) {
          if (tc.name === 'get_system_specs' && tc.result?.cpu) {
            setSystemSpecs(tc.result);
          } else if (tc.name === 'get_weather' && tc.result?.temp !== undefined) {
            setWeatherData(tc.result);
          } else if (tc.name === 'email_assistant') {
            fetchPendingDrafts();
          } else if (tc.name === 'skill_synthesizer') {
            fetchSkills();
          }
        }
      }

      fetchMemory();
      fetchPredictiveIntent();
    } catch (err: any) {
      const errMsg: Message = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content:
          err?.message ||
          `Unable to complete directive right now, ${commanderTitle}. Please try again shortly.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        commanderTitle,
        modelUsed: 'Subsystem Diagnostics',
      };
      setMessages((prev) => [...prev, errMsg]);
      setStatus('IDLE');
    }
  };

  const handleProceedIntent = (intent: PredictiveIntent) => {
    const target = intent.suggestedDirective;
    dismissPredictiveIntent(intent.id);
    handleSendDirective(target);
  };

  const handleRunTerminalDirectly = async (command: string) => {
    const res = await safeFetchJson<any>('/api/tools/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toolName: 'run_terminal_command',
        args: { command },
      }),
    });
    if (!res.ok) {
      return { status: 'error', error: res.error || 'Terminal request failed' };
    }
    return res.data?.result;
  };

  const handleVoiceDirectiveRef = useRef(handleSendDirective);
  handleVoiceDirectiveRef.current = handleSendDirective;

  const voice = useVoiceEngine({
    status,
    commanderTitle,
    onCommanderTitleChange: handleCommanderTitleChange,
    onVoiceDirective: useCallback((transcript: string) => {
      handleVoiceDirectiveRef.current(transcript);
    }, []),
    onBargeIn: handleBargeIn,
    setVoicePitchHz,
  });

  const latestAssistantReply = useMemo(() => {
    const last = [...messages].reverse().find((m) => m.role === 'assistant');
    return last?.content || 'Standing by.';
  }, [messages]);

  const pendingAttentionCount = pendingDrafts.length;
  const hw = osCapabilities.hardwareControls;

  const liveEffectiveStatus: 'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING' =
    status !== 'IDLE'
      ? status
      : voice.isMicActive && voice.isAwakeWindow
      ? 'LISTENING'
      : 'IDLE';

  const displayedStatus = previewState ?? liveEffectiveStatus;

  const stateLabel =
    displayedStatus === 'SPEAKING'
      ? 'Speaking'
      : displayedStatus === 'COMPUTING'
      ? 'Thinking'
      : displayedStatus === 'LISTENING'
      ? 'Listening'
      : voice.isMicActive
      ? 'Standby · Wake Ready'
      : 'Idle';

  const platformLabel = osCapabilities.isChromebook
    ? 'Chromebook'
    : osCapabilities.platform === 'darwin'
    ? 'macOS'
    : osCapabilities.platform === 'win32'
    ? 'Windows'
    : osCapabilities.osLabel;

  const handleAvatarClick = () => {
    setPreviewState(null);
    if (status === 'SPEAKING') {
      handleBargeIn();
    } else {
      voice.toggleMic();
    }
  };

  // Shared Drawer Content (Feed, Controls, Skills, Settings)
  const renderDrawerBody = (maxHeightClass: string) => (
    <>
      <div className="px-3 pt-2.5 pb-2 flex items-center gap-1 border-b border-cyan-500/15">
        {(
          [
            { id: 'feed', label: 'Feed', icon: MessageSquare },
            { id: 'controls', label: 'Controls', icon: Sliders },
            { id: 'skills', label: 'Skills', icon: Wrench },
            { id: 'settings', label: 'Settings', icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-1.5 px-2 rounded-lg font-mono text-[11px] font-medium flex items-center justify-center space-x-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/80'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className={`p-3.5 ${maxHeightClass} overflow-y-auto space-y-3`}>
        {activeTab === 'feed' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
              <button
                onClick={() => handleSendDirective('Activate Morning Briefing')}
                className="px-2.5 py-1 rounded-lg bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-500/35 text-cyan-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                Briefing
              </button>
              <button
                onClick={() => handleSendDirective('Activate Work Protocol')}
                className="px-2.5 py-1 rounded-lg bg-sky-950/50 hover:bg-sky-900/60 border border-sky-500/35 text-sky-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                Work Focus
              </button>
              <button
                onClick={() => {
                  const frame = isScreenSharing ? captureFrameFromVideo() : latestSnapshotPreview;
                  if (frame) analyzeScreenFrame(frame, false);
                  else toggleScreenShare();
                }}
                disabled={isAnalyzingVision}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 flex items-center space-x-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isScreenSharing ? <Eye className="w-3 h-3" /> : <Monitor className="w-3 h-3" />}
                <span>{isAnalyzingVision ? 'Scanning...' : isScreenSharing ? 'Analyze' : 'Vision'}</span>
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center space-x-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3 h-3" />
                <span>Frame</span>
              </button>
              {isScreenSharing && (
                <button
                  onClick={() => setAutoVisionWatch((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border flex items-center space-x-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    autoVisionWatch
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {autoVisionWatch ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  <span>Auto</span>
                </button>
              )}
            </div>

            {visionStatusNote && (
              <div className="flex items-center justify-between text-[10px] font-mono text-cyan-300 bg-slate-900/70 px-2.5 py-1 rounded-lg border border-cyan-500/20">
                <span className="truncate">{visionStatusNote}</span>
                {latestSnapshotPreview && (
                  <button
                    onClick={() => setLatestSnapshotPreview(null)}
                    className="text-slate-400 hover:text-red-400 ml-2 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            <DirectivesFeed
              messages={messages}
              onPlaySpeech={playSpeech}
              playingAudioId={playingAudioId}
            />
          </div>
        )}

        {activeTab === 'controls' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between bg-slate-900/75 border border-slate-800 rounded-xl px-3 py-2 font-mono text-[10px]">
              <span className="text-slate-300 flex items-center space-x-1.5">
                <Laptop className="w-3.5 h-3.5 text-cyan-400" />
                <span>{osCapabilities.osLabel}</span>
              </span>
              <button
                onClick={refreshBridge}
                className="text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                {bridgeStatus.wsConnected ? 'WS Linked' : 'Sync'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5">
                <div className="flex items-center justify-between text-slate-400 text-[10px]">
                  <span className="flex items-center space-x-1">
                    <Cpu className="w-3 h-3 text-cyan-400" />
                    <span>CPU</span>
                  </span>
                  <span className="text-cyan-300 font-bold">
                    {systemSpecs?.cpu?.usage_percent ?? '--'}%
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 truncate">
                  RAM {systemSpecs?.memory?.used_gb ?? '--'}/{systemSpecs?.memory?.total_gb ?? '--'} GB
                </div>
              </div>

              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5">
                <div className="flex items-center justify-between text-slate-400 text-[10px]">
                  <span className="flex items-center space-x-1">
                    <HardDrive className="w-3 h-3 text-emerald-400" />
                    <span>DISK</span>
                  </span>
                  <span className="text-emerald-300 font-bold">
                    {systemSpecs?.disk?.usage_percent ?? '--'}%
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 truncate">
                  {systemSpecs?.disk?.free_gb ?? '--'} GB Free
                </div>
              </div>
            </div>

            {hw.volume && (
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5 space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 flex items-center space-x-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>System Volume</span>
                  </span>
                  <span className="text-cyan-300 tabular-nums">{volumeLevel}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={volumeLevel}
                  onChange={(e) => setVolumeLevel(Number(e.target.value))}
                  onMouseUp={() => void runOsAction('set_volume', { value: volumeLevel })}
                  onTouchEnd={() => void runOsAction('set_volume', { value: volumeLevel })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
            )}

            {hw.brightness && (
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5 space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 flex items-center space-x-1.5">
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Display Brightness</span>
                  </span>
                  <span className="text-amber-300 tabular-nums">{brightnessLevel}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={brightnessLevel}
                  onChange={(e) => setBrightnessLevel(Number(e.target.value))}
                  onMouseUp={() => void runOsAction('set_brightness', { value: brightnessLevel })}
                  onTouchEnd={() => void runOsAction('set_brightness', { value: brightnessLevel })}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            )}

            {!hw.volume && !hw.brightness && (
              <div className="rounded-xl bg-slate-900/50 border border-slate-800 px-3 py-2 text-[11px] font-mono text-slate-400">
                Hardware volume and brightness sliders are hidden in {osCapabilities.osLabel} mode; cloud workflows, Downloads sorting, and browser actions remain active.
              </div>
            )}

            {hw.fileOrganization && (
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <button
                  onClick={() => void runOsAction('organize_downloads')}
                  className="flex-1 py-2 px-2.5 rounded-xl bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-500/35 text-cyan-200 flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  <span>Organize Downloads</span>
                </button>
                <button
                  onClick={() => void executeViaBridge('undo_last_action', {})}
                  className="py-2 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center space-x-1 cursor-pointer"
                  title="Undo last reversible file action"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>
              </div>
            )}

            {hw.powerControl && (
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <button
                  onClick={() => void runOsAction('lock_pc')}
                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-200 flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  <span>Lock Screen</span>
                </button>
                <button
                  onClick={() => void runOsAction('sleep_pc')}
                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Power className="w-3 h-3" />
                  <span>Sleep</span>
                </button>
              </div>
            )}

            {hw.windowManagement && openWindows.length > 0 && (
              <div className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase text-slate-400 flex items-center space-x-1">
                  <AppWindow className="w-3 h-3 text-cyan-400" />
                  <span>Active Windows</span>
                </span>
                <div className="flex flex-wrap gap-1">
                  {openWindows.slice(0, 6).map((winTitle, idx) => (
                    <button
                      key={`${winTitle}-${idx}`}
                      onClick={() => void executeViaBridge('focus_window', { window_title: winTitle })}
                      className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-slate-300 truncate max-w-[145px] cursor-pointer"
                      title={`Focus ${winTitle}`}
                    >
                      {winTitle}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {controlFeedback && (
              <p className="text-[10px] font-mono text-cyan-300 bg-slate-900/80 px-2.5 py-1.5 rounded-lg border border-cyan-500/20">
                {controlFeedback}
              </p>
            )}
          </div>
        )}

        {activeTab === 'skills' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newSkillPrompt.trim()) return;
                const goal = newSkillPrompt.trim();
                setNewSkillPrompt('');
                handleSendDirective(`Synthesize a reusable custom skill to: ${goal}`);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={newSkillPrompt}
                onChange={(e) => setNewSkillPrompt(e.target.value)}
                placeholder="Describe a custom skill to synthesize..."
                className="flex-1 bg-slate-900 border border-cyan-500/30 rounded-xl px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={!newSkillPrompt.trim()}
                className="px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-mono text-[10px] font-bold rounded-xl cursor-pointer"
              >
                Create
              </button>
            </form>

            <div className="space-y-1.5">
              {customSkills.length > 0 ? (
                customSkills.map((skill) => (
                  <div
                    key={skill.name}
                    className="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs text-cyan-300 font-semibold truncate">
                        {skill.name}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">{skill.description}</p>
                    </div>
                    <div className="flex items-center space-x-1 shrink-0">
                      <button
                        onClick={() =>
                          void executeViaBridge('skill_synthesizer', {
                            action: 'run_skill',
                            skill_name: skill.name,
                          })
                        }
                        className="p-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 cursor-pointer"
                        title="Run skill"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                      <button
                        onClick={async () => {
                          await executeViaBridge('skill_synthesizer', {
                            action: 'delete_skill',
                            skill_name: skill.name,
                          });
                          fetchSkills();
                        }}
                        className="p-1.5 rounded-lg bg-slate-950 hover:bg-red-950/50 border border-slate-800 text-slate-400 hover:text-red-300 cursor-pointer"
                        title="Delete skill"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs font-mono text-slate-400 text-center py-4">
                  No synthesized skills registered yet.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-3 text-xs font-mono">
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
              <span className="text-slate-300">Reasoning Model</span>
              <select
                value={atlasModel}
                onChange={(e) => handleAtlasModelChange(e.target.value as AtlasModelId)}
                className="bg-slate-950 border border-cyan-500/30 text-cyan-200 rounded-lg px-2 py-1 text-[11px] focus:outline-none cursor-pointer"
              >
                <option value="gemini-4-hydrogen">4-Hydrogen</option>
                <option value="gemini-3.1-flash-lite">3.1 Flash-Lite</option>
              </select>
            </div>

            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
              <span className="text-slate-300">Always-On Wake (&apos;Atlas&apos;)</span>
              <button
                onClick={voice.toggleAlwaysOnWakeWord}
                className={`px-2.5 py-1 rounded-lg border flex items-center space-x-1 cursor-pointer ${
                  voice.alwaysOnWakeWord
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-slate-950 border-slate-700 text-slate-400'
                }`}
              >
                <Radio className="w-3 h-3" />
                <span>{voice.alwaysOnWakeWord ? 'Armed' : 'Off'}</span>
              </button>
            </div>

            <div className="bg-slate-900/70 border border-cyan-500/20 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-slate-200 flex items-center space-x-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Daily Self-Learning</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 flex items-center space-x-2">
                    <span>{memoryState?.learnedFacts?.length || 0} facts</span>
                    <span className="text-amber-300 flex items-center space-x-0.5">
                      <Flame className="w-3 h-3" />
                      <span>{memoryState?.learningStats?.streakDays || 0}d streak</span>
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleToggleAutoLearning}
                  className={`px-2.5 py-1 rounded-lg border cursor-pointer text-[11px] ${
                    autoLearningEnabled
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : 'bg-slate-950 border-slate-700 text-slate-400'
                  }`}
                >
                  {autoLearningEnabled ? 'Active' : 'Paused'}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleConsolidateLearning}
                  disabled={isConsolidatingLearning}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/30 text-cyan-200 flex items-center justify-center space-x-1 text-[10px] cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isConsolidatingLearning ? 'animate-spin' : ''}`} />
                  <span>{isConsolidatingLearning ? 'Synthesizing...' : 'Learn Now'}</span>
                </button>
                <button
                  onClick={() => setIsMemoryOpen(true)}
                  className="py-1.5 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10px] cursor-pointer"
                >
                  View Journal
                </button>
              </div>
            </div>

            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">CPU Alert Threshold</span>
                <span className="text-cyan-300 tabular-nums">{thresholds.cpu}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={98}
                value={thresholds.cpu}
                onChange={(e) => handleUpdateThresholds({ ...thresholds, cpu: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">RAM Alert Threshold</span>
                <span className="text-blue-300 tabular-nums">{thresholds.memory}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={98}
                value={thresholds.memory}
                onChange={(e) => handleUpdateThresholds({ ...thresholds, memory: Number(e.target.value) })}
                className="w-full accent-blue-400 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setIsMemoryOpen(true)}
                className="py-2 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-500/30 text-cyan-200 flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <Brain className="w-3.5 h-3.5" />
                <span>Memory</span>
              </button>
              <button
                onClick={() => setIsTerminalOpen(true)}
                className="py-2 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-500/30 text-cyan-200 flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>{osCapabilities.shellName}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div
      className={
        isElectron
          ? 'min-h-screen w-full flex flex-col items-center justify-center p-3 relative bg-transparent'
          : 'min-h-screen w-full obsidian-grid-canvas flex flex-col justify-between relative overflow-x-hidden'
      }
    >
      <video ref={screenVideoRef} className="hidden" muted playsInline />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleUploadScreenshot}
        className="hidden"
      />

      {/* Document Picture-in-Picture Live Portal */}
      {pipContainer &&
        createPortal(
          <PipMiniHud
            status={status}
            osLabel={osCapabilities.osLabel}
            commanderTitle={commanderTitle}
            voice={voice}
            isAudioMuted={isAudioMuted}
            onToggleAudioMute={() => {
              const next = !isAudioMuted;
              setIsAudioMuted(next);
              if (next) handleBargeIn();
            }}
            latestReply={latestAssistantReply}
            inputDirective={inputDirective}
            onInputChange={setInputDirective}
            onSendDirective={handleSendDirective}
            onClosePip={() => {
              if (pipWindowRef.current && !pipWindowRef.current.closed) {
                pipWindowRef.current.close();
              }
            }}
          />,
          pipContainer
        )}

      {isElectron ? (
        /* Frameless Transparent Electron Desktop Widget Mode */
        <div className="w-[360px] max-w-[calc(100vw-24px)] rounded-3xl glass-surface overflow-hidden transition-all duration-300 ring-1 ring-cyan-400/20">
          <div className="electron-drag px-4 py-2.5 bg-slate-950/60 border-b border-cyan-500/15 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-cyber text-sm font-bold tracking-wider text-slate-100 whitespace-nowrap">
                ATLAS
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-[11px] text-cyan-300 whitespace-nowrap">
                {stateLabel}
              </span>
            </div>
            <div className="electron-no-drag flex items-center space-x-1 shrink-0">
              <button
                onClick={() => setIsMemoryOpen(true)}
                className="p-1.5 rounded-lg glass-pill-control text-cyan-300 cursor-pointer"
                title="Adaptive Memory"
              >
                <Brain className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsDrawerOpen((v) => !v)}
                className="relative p-1.5 rounded-lg glass-pill-control text-slate-300 cursor-pointer"
                title={isDrawerOpen ? 'Collapse Drawer' : 'Expand Workspace'}
              >
                {isDrawerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {pendingAttentionCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-amber-400 text-slate-950 font-mono text-[9px] font-bold flex items-center justify-center">
                    {pendingAttentionCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="p-3.5 flex flex-col items-center space-y-2.5">
            <AtlasRobotAvatar
              status={displayedStatus}
              isMicActive={voice.isMicActive}
              isAwakeWindow={voice.isAwakeWindow}
              audioLevel={voice.audioLevel}
              waveformBars={voice.waveformBars}
              onClick={handleAvatarClick}
              compact
            />

            <div className="w-full rounded-2xl bg-slate-950/65 border border-cyan-500/15 px-3 py-2 text-center">
              <p className="text-xs text-slate-200 leading-relaxed line-clamp-2">
                {voice.interimTranscript ? (
                  <span className="italic text-cyan-200">&quot;{voice.interimTranscript}&quot;</span>
                ) : (
                  latestAssistantReply
                )}
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendDirective();
              }}
              className="w-full flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={voice.toggleMic}
                className={`p-2 rounded-xl border cursor-pointer transition-colors ${
                  voice.isMicActive
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
                title={voice.isMicActive ? 'Mute microphone' : 'Activate microphone'}
              >
                {voice.isMicActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={inputDirective}
                onChange={(e) => setInputDirective(e.target.value)}
                placeholder="Ask Atlas..."
                className="flex-1 bg-slate-900/90 border border-cyan-500/25 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={!inputDirective.trim() || status === 'COMPUTING'}
                className="p-2 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-45 text-slate-950 rounded-xl cursor-pointer transition-colors"
                title="Send"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          <AnimatePresence initial={false}>
            {isDrawerOpen && (
              <motion.div
                key="electron-drawer"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="overflow-hidden border-t border-cyan-500/20 bg-slate-950/90"
              >
                {renderDrawerBody('max-h-[340px]')}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        /* Full-Viewport Dark Obsidian Windows Desktop Overlay HUD */
        <>
          {/* Minimalist Top Desktop Overlay Bar */}
          <header className="w-full px-5 sm:px-8 py-3.5 flex items-center justify-between gap-6 border-b border-cyan-500/10 bg-[#05070d]/60 backdrop-blur-xl relative z-20">
            {/* Brand + Unboxed Real Telemetry & State */}
            <div className="flex items-center gap-4 min-w-0">
              <span className="font-cyber text-lg font-bold tracking-wider text-white whitespace-nowrap shrink-0">
                Atlas
              </span>
              <div className="hidden sm:flex items-center gap-2.5 text-xs text-slate-400 font-mono tabular-nums truncate">
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-cyan-300 font-medium whitespace-nowrap">{stateLabel}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="whitespace-nowrap">{platformLabel}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  CPU {systemSpecs?.cpu?.usage_percent ?? '--'}%
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  RAM {systemSpecs?.memory?.usage_percent ?? '--'}%
                </span>
                {weatherData && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">
                      {weatherData.temp}°C {weatherData.city}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Clean Desktop Utility Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <OfflineIndicator />
              <PWAInstallButton />

              <button
                onClick={() => {
                  const next = !isAudioMuted;
                  setIsAudioMuted(next);
                  if (next) handleBargeIn();
                }}
                className={`p-2 rounded-xl glass-pill-control cursor-pointer ${
                  isAudioMuted ? 'text-red-400 border-red-500/30' : 'text-cyan-300'
                }`}
                title={isAudioMuted ? 'Unmute Voice Output' : 'Mute Voice Output'}
                aria-label={isAudioMuted ? 'Unmute voice output' : 'Mute voice output'}
              >
                {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                onClick={handleTogglePip}
                className={`p-2 rounded-xl glass-pill-control cursor-pointer ${
                  pipContainer ? 'text-cyan-200 border-cyan-400/60' : 'text-slate-300'
                }`}
                title="Pop-Out Mini Window (Always-on-Top)"
                aria-label="Pop-Out Mini Window"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>

              <button
                onClick={() => setIsMemoryOpen(true)}
                className="p-2 rounded-xl glass-pill-control text-slate-300 hover:text-cyan-200 cursor-pointer"
                title={`Memory · ${memoryState?.learnedFacts?.length || 0} learned facts`}
                aria-label="Open Memory"
              >
                <Brain className="w-4 h-4" />
              </button>

              <button
                onClick={() => setIsTerminalOpen(true)}
                className="p-2 rounded-xl glass-pill-control text-slate-300 hover:text-cyan-200 cursor-pointer"
                title={`Open ${osCapabilities.shellName} Terminal`}
                aria-label="Open Terminal"
              >
                <Terminal className="w-4 h-4" />
              </button>

              <button
                onClick={() => setIsDrawerOpen((v) => !v)}
                className={`relative px-3.5 py-2 rounded-xl glass-pill-control text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  isDrawerOpen ? 'text-cyan-200 border-cyan-400/50 bg-cyan-500/15' : 'text-slate-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-cyan-300" />
                <span>Workspace</span>
                {pendingAttentionCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-amber-400 text-slate-950 font-mono text-[10px] font-bold flex items-center justify-center">
                    {pendingAttentionCount}
                  </span>
                )}
              </button>
            </div>
          </header>

          {/* Centerpiece Stage: Floating 3D-Style Atlas Character */}
          <main className="flex-1 flex flex-col items-center justify-center px-4 py-4 relative z-10">
            {pipNotice && (
              <div className="mb-3 flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-950/60 border border-amber-500/35 text-xs font-mono text-amber-200 max-w-lg">
                <span className="truncate">{pipNotice}</span>
                <button
                  onClick={() => setPipNotice('')}
                  className="text-amber-300 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Floating Stylized Atlas Robot */}
            <AtlasRobotAvatar
              status={displayedStatus}
              isMicActive={voice.isMicActive}
              isAwakeWindow={voice.isAwakeWindow}
              audioLevel={voice.audioLevel}
              waveformBars={voice.waveformBars}
              onClick={handleAvatarClick}
            />

            {/* Minimalist State Selector & Live Status */}
            <div className="mt-2 flex items-center gap-1 p-1 rounded-xl bg-slate-950/65 border border-cyan-500/15 backdrop-blur-md">
              {(
                [
                  { id: null, label: 'Live' },
                  { id: 'IDLE', label: 'Idle' },
                  { id: 'LISTENING', label: 'Listening' },
                  { id: 'COMPUTING', label: 'Thinking' },
                  { id: 'SPEAKING', label: 'Speaking' },
                ] as const
              ).map((item) => {
                const isSelected = previewState === item.id;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setPreviewState(item.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Live Response / Subtitle Caption */}
            <div className="mt-4 w-full max-w-xl glass-surface rounded-2xl px-5 py-3.5 text-center">
              <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-cyan-300/90 mb-1">
                <span>
                  {voice.interimTranscript
                    ? 'Listening...'
                    : `Atlas · ${commanderTitle} (${voicePitchHz} Hz)`}
                </span>
                {status === 'SPEAKING' && (
                  <button
                    onClick={handleBargeIn}
                    className="text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
                  >
                    Stop
                  </button>
                )}
              </div>
              <p className="text-sm text-slate-100 leading-relaxed line-clamp-2">
                {voice.interimTranscript ? (
                  <span className="italic text-cyan-200">&quot;{voice.interimTranscript}&quot;</span>
                ) : (
                  latestAssistantReply
                )}
              </p>
            </div>

            {/* Contextual Proactive / Safety Gate Cards (Rendered only when triggered) */}
            {(anticipatedIntent || pendingDrafts.length > 0 || activeAlert) && (
              <div className="mt-3 w-full max-w-xl space-y-2">
                {anticipatedIntent && (
                  <div className="flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 bg-cyan-950/45 border border-cyan-400/35 backdrop-blur-md text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
                      <span className="text-slate-100 truncate font-medium">
                        {anticipatedIntent.headline}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleProceedIntent(anticipatedIntent)}
                        className="px-3 py-1 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-[11px] rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <span>Proceed</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => dismissPredictiveIntent(anticipatedIntent.id)}
                        className="p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                        aria-label="Dismiss suggestion"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {pendingDrafts.map((draft) => (
                  <div
                    key={draft.id}
                    className="rounded-xl p-3 border border-amber-400/55 bg-amber-950/55 backdrop-blur-md text-amber-100 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Mail className="w-4 h-4 text-amber-300 shrink-0" />
                      <div className="min-w-0 text-xs">
                        <span className="font-semibold text-amber-200">Confirm Email: </span>
                        <span className="text-white truncate">
                          To {draft.to} · {draft.subject}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleAuthorizeEmail(draft)}
                        className="px-3 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </button>
                      <button
                        onClick={() => handleCancelEmail(draft.id)}
                        className="px-2.5 py-1 bg-slate-900 text-red-300 border border-red-500/30 text-[11px] rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ))}

                {activeAlert && (
                  <div className="rounded-xl px-4 py-2.5 border border-amber-500/45 bg-amber-950/55 backdrop-blur-md text-amber-100 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="truncate">{activeAlert.message}</span>
                    </div>
                    <button
                      onClick={() => setActiveAlert(null)}
                      className="p-1 hover:bg-white/10 rounded cursor-pointer shrink-0"
                      aria-label="Dismiss alert"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </main>

          {/* Bottom Minimalist Glassmorphic Desktop Dock */}
          <footer className="w-full px-4 sm:px-8 pb-6 pt-1 flex flex-col items-center gap-3 relative z-20">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendDirective();
              }}
              className="w-full max-w-2xl glass-surface rounded-2xl p-2 flex items-center gap-2"
            >
              <button
                type="button"
                onClick={voice.toggleMic}
                className={`p-2.5 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                  voice.isMicActive
                    ? voice.isAwakeWindow
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 glow-cyan-sm'
                    : 'bg-slate-900/80 border-slate-700/80 text-slate-400 hover:text-cyan-200 hover:border-cyan-400/50'
                }`}
                title={voice.isMicActive ? 'Mute microphone' : 'Activate microphone'}
                aria-label={voice.isMicActive ? 'Mute microphone' : 'Activate microphone'}
              >
                {voice.isMicActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={voice.toggleAlwaysOnWakeWord}
                className={`hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  voice.alwaysOnWakeWord
                    ? 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200'
                    : 'bg-slate-900/70 border-slate-700/80 text-slate-400 hover:text-slate-200'
                }`}
                title='Toggle hands-free "Atlas" wake word'
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Wake</span>
              </button>

              <input
                type="text"
                value={inputDirective}
                onChange={(e) => setInputDirective(e.target.value)}
                placeholder='Ask Atlas or enter a desktop command...'
                className="flex-1 bg-transparent px-2.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />

              <button
                type="button"
                onClick={() => handleCommanderTitleChange(commanderTitle === 'Sir' ? 'Madam' : 'Sir')}
                className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-700/70 hover:border-cyan-400/50 text-xs font-mono text-slate-300 hover:text-cyan-200 cursor-pointer whitespace-nowrap shrink-0"
                title="Toggle honorific (Sir / Madam)"
              >
                {commanderTitle}
              </button>

              <button
                type="submit"
                disabled={!inputDirective.trim() || status === 'COMPUTING'}
                className="px-4 py-2.5 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                title="Send message"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>

            {/* Quick Action Triggers */}
            <div className="flex flex-wrap items-center justify-center gap-2 max-w-3xl">
              <button
                type="button"
                onClick={() => handleSendDirective('Run a live system health check')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>System Check</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendDirective('Activate Morning Briefing')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>Morning Briefing</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendDirective('Activate Work Protocol')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <AppWindow className="w-3.5 h-3.5 text-cyan-400" />
                <span>Work Focus</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const frame = isScreenSharing ? captureFrameFromVideo() : latestSnapshotPreview;
                  if (frame) analyzeScreenFrame(frame, false);
                  else toggleScreenShare();
                }}
                disabled={isAnalyzingVision}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isScreenSharing ? (
                  <Eye className="w-3.5 h-3.5 text-cyan-400" />
                ) : (
                  <Monitor className="w-3.5 h-3.5 text-cyan-400" />
                )}
                <span>{isAnalyzingVision ? 'Scanning...' : isScreenSharing ? 'Analyze Screen' : 'Screen Vision'}</span>
              </button>

              <button
                type="button"
                onClick={() => void runOsAction('organize_downloads')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderKanban className="w-3.5 h-3.5 text-cyan-400" />
                <span>Organize Downloads</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('feed');
                  setIsDrawerOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
                <span>Chat History</span>
              </button>
            </div>
          </footer>

          {/* Slide-Over Glassmorphic Workspace Drawer */}
          <AnimatePresence>
            {isDrawerOpen && (
              <motion.aside
                key="desktop-workspace-drawer"
                initial={{ x: 420, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 420, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="fixed right-4 top-[68px] bottom-4 w-[390px] max-w-[calc(100vw-32px)] z-30 glass-surface rounded-2xl flex flex-col overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-cyan-500/15 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-cyan-400" />
                    <span className="font-cyber text-sm font-semibold text-slate-100">
                      Atlas Workspace
                    </span>
                  </div>
                  <button
                    onClick={() => setIsDrawerOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                    aria-label="Close workspace drawer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 flex flex-col min-h-0">
                  {renderDrawerBody('flex-1')}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </>
      )}

      {/* Modals for Shell & Long-Term Memory */}
      <TerminalDrawer
        isOpen={isTerminalOpen}
        onClose={() => setIsTerminalOpen(false)}
        onRunCommand={handleRunTerminalDirectly}
        shellName={osCapabilities.shellName}
        osLabel={osCapabilities.osLabel}
      />

      <MemoryModal
        isOpen={isMemoryOpen}
        onClose={() => setIsMemoryOpen(false)}
        memory={memoryState}
        onAddContext={async (note) => {
          const res = await safeFetchJson<{ memory: MemoryState }>('/api/memory/context', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ note }),
          });
          if (res.ok && res.data?.memory) setMemoryState(res.data.memory);
        }}
        onDeleteContext={async (id) => {
          const res = await safeFetchJson<{ memory: MemoryState }>(
            `/api/memory/context/${encodeURIComponent(id)}`,
            { method: 'DELETE' }
          );
          if (res.ok && res.data?.memory) setMemoryState(res.data.memory);
        }}
        onTeachFact={async (content: string, category: LearningCategory) => {
          const res = await safeFetchJson<{ memory: MemoryState }>('/api/learning/fact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content, category }),
          });
          if (res.ok && res.data?.memory) setMemoryState(res.data.memory);
        }}
        onDeleteLearnedFact={async (id: string) => {
          const res = await safeFetchJson<{ memory: MemoryState }>(
            `/api/learning/fact/${encodeURIComponent(id)}`,
            { method: 'DELETE' }
          );
          if (res.ok && res.data?.memory) setMemoryState(res.data.memory);
        }}
        onConsolidateLearning={handleConsolidateLearning}
        onClearMemory={async () => {
          const res = await safeFetchJson<{ memory: MemoryState }>('/api/memory', {
            method: 'DELETE',
          });
          if (res.ok && res.data?.memory) setMemoryState(res.data.memory);
        }}
      />
    </div>
  );
}
