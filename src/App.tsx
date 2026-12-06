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
  Unlock,
  KeyRound,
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
} from 'lucide-react';
import { DirectivesFeed } from './components/DirectivesFeed';
import { TerminalDrawer } from './components/TerminalDrawer';
import { MemoryModal } from './components/MemoryModal';
import { PipMiniHud } from './components/PipMiniHud';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { useBridgeSocket } from './hooks/useBridgeSocket';
import { safeFetchJson } from './utils/safeFetchJson';
import {
  AtlasModelId,
  MemoryPreferences,
  MemoryState,
  Message,
  PendingEmailDraft,
  PendingPinAction,
  PredictiveIntent,
  ProactiveAlert,
  SecurityStatus,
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
        'Atlas Floating Co-Pilot armed, sir. Always-on wake word, cross-platform OS orchestration, and Document PiP are ready.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      commanderTitle: 'Sir',
      modelUsed: 'gemini-4-hydrogen',
    },
  ]);

  const [systemSpecs, setSystemSpecs] = useState<SystemSpecs | null>(null);
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [deviceCoords, setDeviceCoords] = useState<{ lat?: number; lon?: number }>({});

  const [memoryState, setMemoryState] = useState<MemoryState | null>(null);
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

  // Modals & Security PIN Gate
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);
  const [securityStatus, setSecurityStatus] = useState<SecurityStatus>({
    locked: false,
    pinConfigured: false,
    envPinActive: false,
    pendingCount: 0,
  });
  const [pendingPinActions, setPendingPinActions] = useState<PendingPinAction[]>([]);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinModalMode, setPinModalMode] = useState<'setup' | 'unlock'>('setup');
  const [pinInput, setPinInput] = useState('');
  const [inlinePinInputs, setInlinePinInputs] = useState<Record<string, string>>({});
  const [pinError, setPinError] = useState('');
  const [isSubmittingPin, setIsSubmittingPin] = useState(false);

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

  const fetchSecurityState = useCallback(async () => {
    const [statusRes, pendingRes] = await Promise.all([
      safeFetchJson<SecurityStatus & { status?: string }>('/api/security/status'),
      safeFetchJson<{ pending?: PendingPinAction[] }>('/api/security/pending'),
    ]);
    if (statusRes.ok && statusRes.data) {
      setSecurityStatus({
        locked: Boolean(statusRes.data.locked),
        pinConfigured: Boolean(statusRes.data.pinConfigured),
        envPinActive: Boolean(statusRes.data.envPinActive),
        pendingCount: Number(statusRes.data.pendingCount || 0),
      });
    }
    if (pendingRes.ok && pendingRes.data) {
      setPendingPinActions(pendingRes.data.pending || []);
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
    fetchSecurityState();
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
    fetchSecurityState,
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
    if (res?.status === 'pin_required') {
      await fetchSecurityState();
      setControlFeedback(res.message || 'Security PIN required.');
    } else {
      setControlFeedback(res?.message || res?.error || `Action '${action}' completed.`);
    }
    return res;
  };

  // Email Confirmation Gate Handlers
  const handleAuthorizeEmail = async (draft: PendingEmailDraft) => {
    const res = await safeFetchJson<any>('/api/email/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId: draft.id }),
    });

    if (res.data?.status === 'pin_required') {
      await fetchSecurityState();
      const pinMsg: Message = {
        id: `mail-pin-${Date.now()}`,
        role: 'assistant',
        content:
          res.data?.message ||
          `Security Lock active: enter your PIN to send email to ${draft.to}, ${commanderTitle}.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        commanderTitle,
        modelUsed: 'Security PIN Gate',
        isProactiveAlert: true,
      };
      setMessages((prev) => [...prev, pinMsg]);
      if (!isAudioMutedRef.current) {
        playSpeech(pinMsg.id, pinMsg.content);
      }
      return;
    }

    await fetchPendingDrafts();
    await fetchPredictiveIntent();
    await fetchSecurityState();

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

  // Security Lock & PIN Gate Handlers
  const handleToggleSecurityLock = async () => {
    setPinError('');
    if (securityStatus.locked) {
      setPinModalMode('unlock');
      setPinInput('');
      setIsPinModalOpen(true);
      return;
    }

    if (!securityStatus.pinConfigured) {
      setPinModalMode('setup');
      setPinInput('');
      setIsPinModalOpen(true);
      return;
    }

    const res = await safeFetchJson<any>('/api/security/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lock: true }),
    });
    if (res.ok && res.data) {
      await fetchSecurityState();
    } else if (res.data?.pinRequiredToSetup) {
      setPinModalMode('setup');
      setPinInput('');
      setIsPinModalOpen(true);
    }
  };

  const handleSubmitPinModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pinInput.trim();
    if (!cleanPin) return;
    setIsSubmittingPin(true);
    setPinError('');
    try {
      if (pinModalMode === 'setup') {
        const res = await safeFetchJson<any>('/api/security/setup-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: cleanPin, lock: true }),
        });
        if (!res.ok || res.data?.status === 'error') {
          setPinError(res.data?.error || res.error || 'Unable to set Security PIN.');
          return;
        }
      } else {
        const res = await safeFetchJson<any>('/api/security/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lock: false, pin: cleanPin }),
        });
        if (!res.ok || res.data?.status === 'error') {
          setPinError(res.data?.error || res.error || 'Invalid Security PIN.');
          return;
        }
      }
      setPinInput('');
      setIsPinModalOpen(false);
      await fetchSecurityState();
    } finally {
      setIsSubmittingPin(false);
    }
  };

  const handleAuthorizePendingPin = async (actionId: string, providedPin?: string) => {
    const cleanPin = (providedPin ?? inlinePinInputs[actionId] ?? '').trim();
    if (!cleanPin) return;

    const res = await safeFetchJson<any>('/api/security/verify-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: cleanPin, pendingActionId: actionId }),
    });

    if (!res.ok || res.data?.status === 'error') {
      const errMsg: Message = {
        id: `pin-err-${Date.now()}`,
        role: 'assistant',
        content: res.data?.error || res.error || `Security PIN rejected, ${commanderTitle}.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        commanderTitle,
        modelUsed: 'Security PIN Gate',
        isProactiveAlert: true,
      };
      setMessages((prev) => [...prev, errMsg]);
      return;
    }

    setInlinePinInputs((prev) => {
      const next = { ...prev };
      delete next[actionId];
      return next;
    });

    await fetchPendingDrafts();
    await fetchSecurityState();

    const okMsg: Message = {
      id: `pin-ok-${Date.now()}`,
      role: 'assistant',
      content:
        res.data?.result?.message ||
        res.data?.result?.stdout ||
        `PIN verified. Authorized sensitive action (${res.data?.executed?.summary || 'completed'}), ${commanderTitle}.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      commanderTitle,
      modelUsed: 'Security PIN Gate',
    };
    setMessages((prev) => [...prev, okMsg]);
    if (!isAudioMutedRef.current) {
      playSpeech(okMsg.id, okMsg.content);
    }
  };

  const handleCancelPendingPin = async (actionId: string) => {
    await safeFetchJson('/api/security/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pendingActionId: actionId }),
    });
    await fetchSecurityState();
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

    const pinUnlockMatch = text.match(/^(?:unlock\s+(?:with\s+)?pin)\s*[:=]?\s*(\S+)$/i);
    if (pinUnlockMatch) {
      setInputDirective('');
      const res = await safeFetchJson<any>('/api/security/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lock: false, pin: pinUnlockMatch[1] }),
      });
      await fetchSecurityState();
      const replyMsg: Message = {
        id: `pin-unlock-${Date.now()}`,
        role: 'assistant',
        content: res.ok
          ? res.data?.message || `Security Lock disarmed, ${commanderTitle}.`
          : res.data?.error || 'Invalid Security PIN.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        commanderTitle,
        modelUsed: 'Security PIN Gate',
        isProactiveAlert: !res.ok,
      };
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-pin-${Date.now()}`,
          role: 'user',
          content: 'Unlock PIN ••••',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          commanderTitle,
        },
        replyMsg,
      ]);
      if (!isAudioMutedRef.current) {
        playSpeech(replyMsg.id, replyMsg.content);
      }
      return;
    }

    const pinMatch = text.match(/^(?:authorize\s+pin|verify\s+pin|pin)\s*[:=]?\s*(\S+)$/i);
    if (pinMatch) {
      setInputDirective('');
      const targetId = pendingPinActions[0]?.id || '';
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-pin-${Date.now()}`,
          role: 'user',
          content: 'PIN ••••',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          commanderTitle,
        },
      ]);
      await handleAuthorizePendingPin(targetId, pinMatch[1]);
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
      fetchSecurityState();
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
    if (res.data?.result?.status === 'pin_required') {
      await fetchSecurityState();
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

  const pendingAttentionCount = pendingDrafts.length + pendingPinActions.length;
  const hw = osCapabilities.hardwareControls;

  return (
    <div
      className={`min-h-screen w-full flex flex-col items-center justify-center p-3 relative ${
        isElectron ? 'bg-transparent' : 'bg-[#050714] cyber-grid'
      }`}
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
            securityLocked={securityStatus.locked}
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

      {/* Compact Floating HUD Card (~348px primary pill/card overlay) */}
      <div
        className={`w-[348px] max-w-[calc(100vw-24px)] rounded-3xl border border-cyan-500/30 bg-slate-950/82 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.72)] overflow-hidden transition-all duration-300 ${
          isElectron ? 'ring-1 ring-cyan-400/20' : 'glow-cyan'
        }`}
      >
        {/* Top Compact Utility Strip (Draggable in Electron) */}
        <div className="electron-drag px-3.5 py-2.5 bg-slate-900/75 border-b border-cyan-500/15 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Shield className="w-3.5 h-3.5 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5">
                <span className="font-cyber text-sm font-bold tracking-wider text-slate-100">
                  ATLAS
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-semibold border whitespace-nowrap ${
                    bridgeStatus.wsConnected
                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                  title={`Connected platform: ${osCapabilities.osLabel}`}
                >
                  {osCapabilities.isChromebook
                    ? 'Chromebook'
                    : osCapabilities.platform === 'darwin'
                    ? 'macOS'
                    : osCapabilities.platform === 'win32'
                    ? 'Windows'
                    : osCapabilities.osLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="electron-no-drag flex items-center space-x-1 shrink-0">
            <OfflineIndicator />
            <PWAInstallButton />

            <button
              onClick={handleTogglePip}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                pipContainer
                  ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                  : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200'
              }`}
              title="Pop-Out Mini Window (Always-on-Top Document Picture-in-Picture)"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleToggleSecurityLock}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                securityStatus.locked
                  ? 'bg-amber-950/60 border-amber-400/50 text-amber-300'
                  : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:border-cyan-400/50'
              }`}
              title={securityStatus.locked ? 'PIN Lock Armed — Click to unlock' : 'Arm Security PIN Lock'}
            >
              {securityStatus.locked ? (
                <Lock className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              onClick={() => setIsDrawerOpen((v) => !v)}
              className={`relative p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isDrawerOpen
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                  : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:border-cyan-400/50'
              }`}
              title={isDrawerOpen ? 'Collapse Drawer' : 'Expand Logs, Controls & Skills'}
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

        {/* Core Compact Floating Orb & Voice Bar */}
        <div className="p-3.5 space-y-3">
          {pipNotice && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-amber-950/50 border border-amber-500/35 text-[10px] font-mono text-amber-200">
              <span className="truncate">{pipNotice}</span>
              <button onClick={() => setPipNotice('')} className="text-amber-300 hover:text-white cursor-pointer shrink-0">
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Orb + Waveform + Honorific + Speaker */}
          <div className="flex items-center gap-3">
            <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
              <div
                className={`absolute inset-0 rounded-full border border-dashed border-cyan-400/40 ${
                  status === 'COMPUTING' ? 'animate-spin border-amber-400/70' : 'animate-[spin_18s_linear_infinite]'
                }`}
              />
              <div
                className="absolute inset-1 rounded-full border border-cyan-400/30 transition-transform duration-150"
                style={{
                  transform: voice.isMicActive ? `scale(${1 + voice.audioLevel * 0.0025})` : undefined,
                }}
              />
              <button
                onClick={voice.toggleMic}
                aria-label={voice.isMicActive ? 'Mute microphone' : 'Activate voice'}
                className={`absolute inset-2 z-10 rounded-full border-2 transition-all cursor-pointer ${
                  voice.isMicActive
                    ? voice.isAwakeWindow
                      ? 'border-emerald-400 glow-cyan-sm'
                      : 'border-cyan-400 glow-cyan-sm'
                    : 'border-slate-700 hover:border-cyan-400/60'
                }`}
                title={voice.isMicActive ? 'Mic active — tap to mute or say "shut up"' : 'Tap to activate mic'}
              >
                <span className="absolute inset-0 overflow-hidden rounded-full bg-slate-900">
                  <img
                    src="/assets/atlas/atlas-face.jpg"
                    alt="Atlas"
                    className="w-full h-full object-cover object-[50%_30%] scale-125"
                  />
                </span>
                <span className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center w-5 h-5 rounded-full bg-slate-950 border border-cyan-500/40 text-cyan-300">
                  {voice.isMicActive ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3 text-slate-400" />}
                </span>
              </button>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${
                    status === 'SPEAKING'
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : status === 'COMPUTING'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : voice.isMicActive
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : 'bg-slate-900 text-slate-400 border-slate-700'
                  }`}
                >
                  {status !== 'IDLE'
                    ? status
                    : voice.isMicActive
                    ? voice.isAwakeWindow
                      ? 'AWAKE'
                      : 'WAKE: ATLAS'
                    : 'MUTED'}
                </span>

                <div className="flex items-center space-x-1 shrink-0">
                  <button
                    onClick={() => handleCommanderTitleChange(commanderTitle === 'Sir' ? 'Madam' : 'Sir')}
                    className="px-1.5 py-0.5 rounded bg-slate-900/90 border border-slate-700 hover:border-cyan-400/50 font-mono text-[10px] text-cyan-300 cursor-pointer tabular-nums"
                    title={`Pitch F0: ${voicePitchHz} Hz — click to toggle Sir/Madam`}
                  >
                    {commanderTitle} · {voicePitchHz}Hz
                  </button>
                  <button
                    onClick={() => {
                      const next = !isAudioMuted;
                      setIsAudioMuted(next);
                      if (next) handleBargeIn();
                    }}
                    className={`p-1 rounded border cursor-pointer ${
                      isAudioMuted
                        ? 'bg-red-950/40 border-red-500/30 text-red-400'
                        : 'bg-slate-900 border-slate-700 text-cyan-300 hover:border-cyan-400/50'
                    }`}
                    title={isAudioMuted ? 'Unmute Voice Output' : 'Mute Voice Output'}
                  >
                    {isAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* 12-Bar Live Voice Waveform */}
              <div className="flex items-end gap-1 h-5 px-0.5">
                {voice.waveformBars.map((val, idx) => (
                  <div
                    key={idx}
                    className={`flex-1 rounded-full transition-all duration-75 ${
                      status === 'COMPUTING'
                        ? 'bg-amber-400/80'
                        : voice.isMicActive || status === 'SPEAKING'
                        ? 'bg-cyan-400'
                        : 'bg-cyan-500/25'
                    }`}
                    style={{ height: `${Math.max(16, val)}%` }}
                  />
                ))}
              </div>

              {/* Mini Hardware / Telemetry Glance */}
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                <span>
                  CPU {systemSpecs?.cpu?.usage_percent ?? '--'}% · RAM {systemSpecs?.memory?.usage_percent ?? '--'}%
                </span>
                <span>{weatherData ? `${weatherData.temp}°C ${weatherData.city}` : osCapabilities.shellName}</span>
              </div>
            </div>
          </div>

          {/* Latest Reply / Interim Transcript Ticker */}
          <div className="rounded-2xl bg-slate-900/60 border border-slate-800/90 px-3 py-2">
            <p className="text-xs text-slate-200 leading-relaxed line-clamp-2">
              {voice.interimTranscript ? (
                <span className="italic text-cyan-200">&quot;{voice.interimTranscript}&quot;</span>
              ) : (
                latestAssistantReply
              )}
            </p>
          </div>

          {/* Anticipated Action Compact Pill */}
          {anticipatedIntent && (
            <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 bg-cyan-950/40 border border-cyan-400/35 text-[11px]">
              <div className="flex items-center space-x-1.5 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span className="text-slate-100 truncate font-medium">{anticipatedIntent.headline}</span>
              </div>
              <div className="flex items-center space-x-1 shrink-0">
                <button
                  onClick={() => handleProceedIntent(anticipatedIntent)}
                  className="px-2 py-0.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-[10px] font-bold rounded-md flex items-center space-x-0.5 cursor-pointer"
                >
                  <span>Proceed</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  onClick={() => dismissPredictiveIntent(anticipatedIntent.id)}
                  className="p-0.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* Security PIN Gate Cards (Always surfaced cleanly without digging) */}
          {pendingPinActions.map((pinAct) => (
            <div
              key={pinAct.id}
              className="rounded-xl p-2.5 border border-amber-400/60 bg-amber-950/55 text-amber-100 space-y-2"
            >
              <div className="flex items-start space-x-2">
                <KeyRound className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-mono text-[10px] font-bold uppercase text-amber-300">
                    PIN Required ({pinAct.category})
                  </div>
                  <p className="text-[11px] font-mono text-white truncate">{pinAct.summary}</p>
                </div>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAuthorizePendingPin(pinAct.id);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="password"
                  value={inlinePinInputs[pinAct.id] || ''}
                  onChange={(e) =>
                    setInlinePinInputs((prev) => ({ ...prev, [pinAct.id]: e.target.value }))
                  }
                  placeholder="PIN..."
                  className="flex-1 bg-slate-950/90 border border-amber-400/40 rounded-lg px-2 py-1 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-300"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono text-[10px] font-bold rounded-lg cursor-pointer"
                >
                  Authorize
                </button>
                <button
                  type="button"
                  onClick={() => handleCancelPendingPin(pinAct.id)}
                  className="px-2 py-1 bg-slate-900 text-red-300 border border-red-500/30 font-mono text-[10px] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            </div>
          ))}

          {/* Email Confirmation Gate Cards (Always surfaced when pending) */}
          {pendingDrafts.map((draft) => (
            <div
              key={draft.id}
              className="rounded-xl p-2.5 border border-amber-400/60 bg-amber-950/55 text-amber-100 space-y-2"
            >
              <div className="flex items-start space-x-2">
                <Mail className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-mono text-[10px] font-bold uppercase text-amber-300">
                    Email Safety Gate
                  </div>
                  <p className="text-[11px] font-mono text-white truncate">
                    To: {draft.to} · {draft.subject}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleAuthorizeEmail(draft)}
                  className="flex-1 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-[10px] font-bold rounded-lg flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <CheckCircle className="w-3 h-3" />
                  <span>Authorize &amp; Send</span>
                </button>
                <button
                  onClick={() => handleCancelEmail(draft.id)}
                  className="px-2.5 py-1 bg-slate-900 text-red-300 border border-red-500/30 font-mono text-[10px] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ))}

          {/* Proactive Alert Banner */}
          {activeAlert && (
            <div className="rounded-xl px-2.5 py-2 border border-amber-500/45 bg-amber-950/55 text-amber-100 flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center space-x-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">{activeAlert.message}</span>
              </div>
              <button
                onClick={() => setActiveAlert(null)}
                className="p-0.5 hover:bg-white/10 rounded cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Inline Directive Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendDirective();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={inputDirective}
              onChange={(e) => setInputDirective(e.target.value)}
              placeholder='Ask Atlas or say "Atlas..."'
              className="flex-1 bg-slate-900/90 border border-cyan-500/30 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={!inputDirective.trim() || status === 'COMPUTING'}
              className="p-2 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 rounded-xl cursor-pointer transition-colors"
              title="Send directive"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Smooth Collapsible Drawer (Logs, Dynamic OS Controls, Skills, Settings) */}
        <AnimatePresence initial={false}>
          {isDrawerOpen && (
            <motion.div
              key="atlas-drawer"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="overflow-hidden border-t border-cyan-500/20 bg-slate-950/90"
            >
              {/* Drawer Navigation Tabs */}
              <div className="px-3 pt-2.5 pb-2 flex items-center gap-1 border-b border-slate-800/80">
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
                      className={`flex-1 py-1.5 px-2 rounded-lg font-mono text-[10px] font-semibold flex items-center justify-center space-x-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Drawer Content Viewport */}
              <div className="p-3 max-h-[380px] overflow-y-auto space-y-3">
                {activeTab === 'feed' && (
                  <div className="space-y-2.5">
                    {/* Quick Protocols & Vision Row */}
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                      <button
                        onClick={() => handleSendDirective('Activate Morning Briefing')}
                        className="px-2 py-1 rounded-lg bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-500/35 text-cyan-200 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Briefing
                      </button>
                      <button
                        onClick={() => handleSendDirective('Activate Work Protocol')}
                        className="px-2 py-1 rounded-lg bg-purple-950/50 hover:bg-purple-900/60 border border-purple-500/35 text-purple-200 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Work Protocol
                      </button>
                      <button
                        onClick={() => {
                          const frame = isScreenSharing ? captureFrameFromVideo() : latestSnapshotPreview;
                          if (frame) analyzeScreenFrame(frame, false);
                          else toggleScreenShare();
                        }}
                        disabled={isAnalyzingVision}
                        className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 flex items-center space-x-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {isScreenSharing ? <Eye className="w-3 h-3" /> : <Monitor className="w-3 h-3" />}
                        <span>{isAnalyzingVision ? 'Scanning...' : isScreenSharing ? 'Analyze' : 'Vision'}</span>
                      </button>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center space-x-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Upload className="w-3 h-3" />
                        <span>Frame</span>
                      </button>
                      {isScreenSharing && (
                        <button
                          onClick={() => setAutoVisionWatch((v) => !v)}
                          className={`px-2 py-1 rounded-lg border flex items-center space-x-1 cursor-pointer whitespace-nowrap shrink-0 ${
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
                    {/* Capability Banner */}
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

                    {/* Telemetry Snapshot */}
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

                    {/* Dynamic Hardware Sliders (Hidden on Chromebook / Web-Only) */}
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

                    {/* File Organization & Undo (Cross-Platform including Chromebook) */}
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

                    {/* Power Controls (Windows / macOS only) */}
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

                    {/* Window Management (Windows / macOS / Linux WM) */}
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
            </motion.div>
          )}
        </AnimatePresence>
      </div>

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
        onClearMemory={async () => {
          const res = await safeFetchJson<{ memory: MemoryState }>('/api/memory', {
            method: 'DELETE',
          });
          if (res.ok && res.data?.memory) setMemoryState(res.data.memory);
        }}
      />

      {/* Security Lock / PIN Modal */}
      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-slate-950 border border-amber-400/40 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-amber-500/20">
              <div className="flex items-center space-x-2">
                <KeyRound className="w-4 h-4 text-amber-300" />
                <span className="font-mono text-xs uppercase tracking-wider text-amber-300 font-semibold">
                  {pinModalMode === 'setup' ? 'Configure Security PIN' : 'Verify PIN to Unlock'}
                </span>
              </div>
              <button
                onClick={() => setIsPinModalOpen(false)}
                className="text-slate-400 hover:text-red-400 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitPinModal} className="p-4 space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                {pinModalMode === 'setup'
                  ? 'Set a 4–32 character Security PIN to gate destructive terminal commands, outbound emails, and file modifications.'
                  : 'Enter your Security PIN to disarm the sensitive-action gate.'}
              </p>
              <input
                type="password"
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder={pinModalMode === 'setup' ? 'Create Security PIN...' : 'Enter Security PIN...'}
                className="w-full bg-slate-900 border border-amber-500/30 rounded-xl px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-amber-400"
              />
              {pinError && <p className="text-xs font-mono text-red-400">{pinError}</p>}
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsPinModalOpen(false)}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 font-mono text-xs rounded-lg border border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!pinInput.trim() || isSubmittingPin}
                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-mono text-xs font-bold rounded-lg cursor-pointer"
                >
                  {isSubmittingPin
                    ? 'Verifying...'
                    : pinModalMode === 'setup'
                    ? 'Save & Arm'
                    : 'Unlock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
