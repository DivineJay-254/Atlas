import React, { Suspense, lazy, useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
  LogOut,
  Activity,
  ShieldCheck,
  LayoutTemplate,
} from 'lucide-react';
import { DirectivesFeed } from './components/DirectivesFeed';
const TerminalDrawer = lazy(() => import('./components/TerminalDrawer').then((m) => ({ default: m.TerminalDrawer })));
const MemoryModal = lazy(() => import('./components/MemoryModal').then((m) => ({ default: m.MemoryModal })));
import { PipMiniHud } from './components/PipMiniHud';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AtlasRobotAvatar, type AtlasGesture } from './components/AtlasRobotAvatar';
import { AuthScreen } from './components/AuthScreen';
const PermissionsModal = lazy(() => import('./components/PermissionsModal').then((m) => ({ default: m.PermissionsModal })));
import { ConfirmActionModal } from './components/ConfirmActionModal';
const ExecutionLogDrawer = lazy(() => import('./components/ExecutionLogDrawer').then((m) => ({ default: m.ExecutionLogDrawer })));
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { loadVoices, naturalProsody, pickNaturalVoice, speechChunks } from './services/naturalSpeech';
import { loadVoicePreference, parseVoiceGenderCommand, saveVoicePreference, setVoiceAccountScope, setVoiceGender, speakWithKokoro, type VoicePreference } from './services/kokoroVoice';
import { startVoiceDucking, type VoiceDuckingHandle } from './services/voiceDucking';
import { extractCompleteSentences, streamChat } from './services/streamingChat';
import { useBridgeSocket } from './hooks/useBridgeSocket';
import {
  authService,
  getUserInitials,
  loadOrCreateUserSettings,
  saveUserSettings,
} from './services/authService';
import {
  desktopBridge,
  evaluateActionSafety,
  getBridgeModeLabel,
  isToolAllowedByPermissions,
} from './services/desktopBridge';
import { safeFetchJson } from './utils/safeFetchJson';
import {
  atlasGreeting,
  buildConversationContext,
  conversationSuggestions,
  firstNameFromDisplayName,
  instantReply,
  understandMessage,
  type AtlasIntent,
} from './services/conversation';
const ProviderSettingsPanel = lazy(() => import('./components/ProviderSettingsPanel').then((m) => ({ default: m.ProviderSettingsPanel })));
const ConnectionsPanel = lazy(() => import('./components/ConnectionsPanel').then((m) => ({ default: m.ConnectionsPanel })));
const DeveloperPanel = lazy(() => import('./components/DeveloperPanel').then((m) => ({ default: m.DeveloperPanel })));
import { clearAppCachesAndReload, fetchServerVersion, isNewerVersion } from './services/appUpdate';
const BetaTesterPanel = lazy(() => import('./components/BetaTesterPanel').then((m) => ({ default: m.BetaTesterPanel })));
import { DownloadAtlas } from './components/DownloadAtlas';
const AtlasExtrasPanel = lazy(() => import('./components/AtlasExtrasPanel').then((m) => ({ default: m.AtlasExtrasPanel })));
const OnboardingTour = lazy(() => import('./components/OnboardingTour').then((m) => ({ default: m.OnboardingTour })));
import { loadLanguage, saveLanguage, t, type AtlasLanguage } from './services/i18n';
import { applyPreferences, loadPreferences, savePreferences, type AtlasPreferences } from './services/preferences';
import { installCrashReporting } from './services/crashReporting';
import { clearQueue, loadQueue, queueMessage } from './services/offlineQueue';
import {
  addReminder,
  advanceTeachSession,
  createTeachSession,
  detectOllama,
  dueReminders,
  isReminderListCommand,
  loadReminders,
  loadTeachSession,
  nextReminderAfterDone,
  offlineGuidance,
  parseReminder,
  parseTeachCommand,
  reminderListReply,
  reminderReply,
  saveReminders,
  saveTeachSession,
  teachProgress,
  teachPrompt,
} from './services/atlasPerfect';
import {
  authRequiredHere,
  chooseGuestDemo,
  clearGuestDemo,
  isGuestDemoChosen,
  recordLogin,
  sendHeartbeat,
} from './services/accounts';
import {
  loadProviderSettings,
  providerRequestSettings,
  type ProviderSettings,
} from './services/providerSettings';
import {
  AtlasModelId,
  AtlasPermissions,
  AuthSession,
  DEFAULT_PERMISSIONS,
  ExecutionLogEntry,
  LearningCategory,
  MemoryPreferences,
  MemoryState,
  Message,
  PendingConfirmationAction,
  PredictiveIntent,
  ProactiveAlert,
  SynthesizedSkill,
  SystemSpecs,
  WeatherData,
} from './types';

type DrawerTab = 'feed' | 'controls' | 'skills' | 'beta' | 'more' | 'settings';

const LOCAL_GUEST_SESSION: AuthSession = {
  user: {
    id: 'local-guest',
    email: 'local@atlas',
    displayName: 'Atlas User',
    provider: 'local',
    createdAt: new Date().toISOString(),
    lastSignInAt: new Date().toISOString(),
  },
  accessToken: '',
  expiresAt: Number.MAX_SAFE_INTEGER,
};

export default function App() {
  // Google-only Firebase Authentication
  const [authSession, setAuthSession] = useState<AuthSession>(LOCAL_GUEST_SESSION);
  const [authReady, setAuthReady] = useState(true);
  const [showOptionalSignIn, setShowOptionalSignIn] = useState(false);
  const [language, setLanguage] = useState<AtlasLanguage>(() => loadLanguage());
  const [preferences, setPreferences] = useState<AtlasPreferences>(() => loadPreferences());
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const userFirstName = authSession.user.provider === 'google' ? firstNameFromDisplayName(authSession.user.displayName) : '';
  const greetedUserRef = useRef('');
  const [guestDemo, setGuestDemo] = useState<boolean>(() => isGuestDemoChosen());
  const [showTour, setShowTour] = useState<boolean>(() => !loadPreferences().onboardingTourDone);
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(() => loadQueue().length);
  const recordedLoginForRef = useRef('');
  const [permissions, setPermissions] = useState<AtlasPermissions>(() => ({
    ...DEFAULT_PERMISSIONS,
  }));
  const [safeMode, setSafeMode] = useState(true);
  const onboardingCompletedRef = useRef(false);
  const [isPermissionsOpen, setIsPermissionsOpen] = useState(false);
  const [isPermissionsOnboarding, setIsPermissionsOnboarding] = useState(false);
  const [isLogDrawerOpen, setIsLogDrawerOpen] = useState(false);
  const [executionLogs, setExecutionLogs] = useState<ExecutionLogEntry[]>([]);
  const [pendingConfirmQueue, setPendingConfirmQueue] = useState<PendingConfirmationAction[]>([]);

  const [transientGesture, setTransientGesture] = useState<AtlasGesture | null>('wave');
  const gestureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showGesture = useCallback((gesture: AtlasGesture, ms = 1800) => { setTransientGesture(gesture); if (gestureTimerRef.current) clearTimeout(gestureTimerRef.current); gestureTimerRef.current = setTimeout(() => setTransientGesture(null), ms); }, []);
  const [atlasModel, setAtlasModel] = useState<AtlasModelId>('openai');
  const [providerSettings, setProviderSettings] = useState<ProviderSettings>(() => loadProviderSettings());
  const providerSettingsRef = useRef(providerSettings);
  providerSettingsRef.current = providerSettings;
  const authTokenRef = useRef('');
  authTokenRef.current = authSession.accessToken || '';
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
  const [workingStatus, setWorkingStatus] = useState<{ label: string; detail: string; startedAt: number } | null>(null);
  const [lastFailed, setLastFailed] = useState<{ text: string; error: string } | null>(null);
  const [showMoreTools, setShowMoreTools] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [lastIntent, setLastIntent] = useState<AtlasIntent | ''>('');
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('atlas.conversation.v1') || '[]');
      if (Array.isArray(saved) && saved.length) return saved.slice(-40).map((m: Message) => ({ ...m, content: typeof m.content === 'string' ? m.content.replace(/\bHello (Sir|Madam)\b[.!]?/gi, 'Hey, good to see you.').replace(/,\s*(Sir|Madam)\b/g, '').replace(/\b(Sir|Madam|commander)\b[,.]?/gi, '').replace(/\s{2,}/g, ' ').trim() : m.content }));
    } catch { /* fresh start */ }
    return [
    {
      id: 'init-1',
      role: 'assistant',
      content: atlasGreeting(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      modelUsed: 'local-mode',
    },
    ];
  });

  useEffect(() => {
    try { window.localStorage.setItem('atlas.conversation.v1', JSON.stringify(messages.slice(-40))); } catch { /* private window */ }
  }, [messages]);

  useEffect(() => {
    const key = authSession.user.provider === 'google' ? authSession.user.id : 'guest';
    if (greetedUserRef.current === key) return;
    greetedUserRef.current = key;
    showGesture('wave', 2200);
    setMessages((prev) => {
      if (!prev.length || prev.some((m) => m.role === 'user')) return prev;
      const first = prev[0];
      return [{ ...first, content: atlasGreeting(userFirstName) }, ...prev.slice(1)];
    });
  }, [authSession.user.id, authSession.user.provider, userFirstName, showGesture]);
  useEffect(() => { saveLanguage(language); }, [language]);
  useEffect(() => { applyPreferences(preferences); }, [preferences]);
  useEffect(() => {
    installCrashReporting(() => preferencesRef.current.crashReportingConsent);
  }, []);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      const version = await fetchServerVersion();
      if (alive && isNewerVersion(version)) setUpdateReady(true);
    };
    void check();
    const timer = window.setInterval(() => void check(), 60_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);

  // Count each signed in login once per session, then heartbeat so
  // admin stats can show who is active. Consent is checked inside.
  useEffect(() => {
    if (authSession.user.provider !== 'google' || !authSession.accessToken) return;
    if (recordedLoginForRef.current !== authSession.user.id) {
      recordedLoginForRef.current = authSession.user.id;
      void recordLogin(authSession);
    }
    const timer = window.setInterval(() => { void sendHeartbeat(authSession); }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [authSession]);

  // Proactive local reminders. Atlas speaks up while open, and uses a
  // browser notification only if permission was already granted.
  useEffect(() => {
    const check = () => {
      const reminders = loadReminders();
      const due = dueReminders(reminders);
      if (!due.length) return;
      const now = new Date();
      let next = reminders.map((r) => due.some((d) => d.id === r.id)
        ? { ...r, notifiedAt: now.toISOString(), doneAt: r.repeat ? undefined : now.toISOString() }
        : r);
      for (const item of due) {
        const following = nextReminderAfterDone(item, now);
        if (following) next = [...next.filter((r) => r.id !== item.id), following];
        const reply = `Reminder: ${item.text}.`;
        const msgId = `reminder-${item.id}-${now.getTime()}`;
        setMessages((prev) => [...prev, {
          id: msgId, role: 'assistant', content: reply,
          timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          modelUsed: 'Reminder',
        }]);
        showGesture('wave', 2200);
        if (!isAudioMutedRef.current) playSpeech(msgId, reply);
        try {
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('Atlas reminder', { body: item.text });
          }
        } catch { /* notification is optional */ }
      }
      saveReminders(next);
    };
    check();
    const timer = window.setInterval(check, 20000);
    return () => window.clearInterval(timer);
    // playSpeech and showGesture are stable enough for this local checker.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Send queued offline messages when the connection returns.
  useEffect(() => {
    const flush = () => {
      const queued = loadQueue();
      if (!queued.length) return;
      clearQueue();
      setOfflineQueueCount(0);
      queued.forEach((item, i) => {
        window.setTimeout(() => { void handleVoiceDirectiveRef.current(item.text); }, i * 800);
      });
    };
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, []);

  const [systemSpecs, setSystemSpecs] = useState<SystemSpecs | null>(null);
  const [hostedMode, setHostedMode] = useState(false);
  const [browserInfo, setBrowserInfo] = useState<{
    cores: number | null;
    deviceMemoryGb: number | null;
    batteryPercent: number | null;
    charging: boolean | null;
    online: boolean;
    connection: string;
  }>({ cores: null, deviceMemoryGb: null, batteryPercent: null, charging: null, online: true, connection: '' });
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
  const [anticipatedIntent, setAnticipatedIntent] = useState<PredictiveIntent | null>(null);

  // Screen Vision State
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [autoVisionWatch, setAutoVisionWatch] = useState(false);
  const [latestSnapshotPreview, setLatestSnapshotPreview] = useState<string | null>(null);
  const [visionStatusNote, setVisionStatusNote] = useState<string>('');
  const [isAnalyzingVision, setIsAnalyzingVision] = useState(false);
  const [visionSource, setVisionSource] = useState<'camera' | 'screen' | null>(null);
  const [focusEndsAt, setFocusEndsAt] = useState<number | null>(null);
  const [focusRemaining, setFocusRemaining] = useState(0);

  // Modals
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);

  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechTokenRef = useRef(0);
  const speechSafetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAutoSpeakRef = useRef<{ id: string; text: string } | null>(null);
  const hasUserGestureRef = useRef(false);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isAudioMutedRef = useRef(isAudioMuted);
  isAudioMutedRef.current = isAudioMuted;
  const voiceDuckingRef = useRef<VoiceDuckingHandle | null>(null);
  const duckingVolumeRef = useRef(1);
  const speechQueueRef = useRef<Array<{ id: string; text: string; token: number }>>([]);
  const speechQueueRunningRef = useRef(false);
  const speechStreamOpenRef = useRef(false);
  const currentSpokenTextRef = useRef('');
  const chatAbortRef = useRef<AbortController | null>(null);

  const bridgeModeLabel = useMemo(() => getBridgeModeLabel(), []);
  const activeConfirmation = pendingConfirmQueue[0] || null;

  const appendExecutionLog = useCallback(
    (entry: Omit<ExecutionLogEntry, 'id' | 'timestamp'>): string => {
      const id = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const full: ExecutionLogEntry = {
        ...entry,
        id,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };
      setExecutionLogs((prev) => [full, ...prev].slice(0, 120));
      return id;
    },
    []
  );

  const updateExecutionLog = useCallback(
    (id: string, patch: Partial<ExecutionLogEntry>) => {
      setExecutionLogs((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    []
  );

  // Sync Firebase auth listener and load per-user settings from Firestore
  useEffect(() => {
    let active = true;
    const unsubscribe = authService.onAuthStateChange((session, firebaseUser) => {
      if (!active) return;
      setAuthReady(true);
      if (!session || !firebaseUser) {
        setVoiceAccountScope(null);
        setAuthSession((current) => current.user.provider === 'google' ? LOCAL_GUEST_SESSION : current);
        setIsPermissionsOpen(false);
        setIsPermissionsOnboarding(false);
        return;
      }
      setVoiceAccountScope(session.user.id || session.user.email);
      setAuthSession(session);
      setShowOptionalSignIn(false);

      loadOrCreateUserSettings(firebaseUser)
        .then((saved) => {
          if (!active) return;
          setPermissions(saved.permissions);
          setSafeMode(saved.safeMode);
          // Voice choice sticks per account: profile wins, then the
          // account keyed copy on this device.
          if (saved.voicePreference) saveVoicePreference(saved.voicePreference, false);
          onboardingCompletedRef.current = saved.onboardingCompleted;
          setIsPermissionsOnboarding(false);
        })
        .catch((err) => {
          console.error('Failed to load user settings from Firestore:', err);
        });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const onVoicePreference = (event: Event) => {
      const pref = (event as CustomEvent<VoicePreference>).detail;
      if (!pref || authSession?.user?.provider !== 'google' || !authSession.user.id) return;
      saveUserSettings(authSession.user.id, {
        permissions,
        safeMode,
        onboardingCompleted: onboardingCompletedRef.current,
        voicePreference: pref,
      }).catch(() => { /* account keyed local copy still sticks */ });
    };
    window.addEventListener('atlas-voice-preference', onVoicePreference);
    return () => window.removeEventListener('atlas-voice-preference', onVoicePreference);
  }, [authSession?.user?.id, authSession?.user?.provider, permissions, safeMode]);

  const handleSavePermissions = useCallback(
    (nextPerms: AtlasPermissions, nextSafeMode: boolean, markOnboarded = true) => {
      const nextOnboarded = markOnboarded ? true : onboardingCompletedRef.current;
      onboardingCompletedRef.current = nextOnboarded;
      setPermissions(nextPerms);
      setSafeMode(nextSafeMode);
      if (authSession?.user?.id) {
        saveUserSettings(authSession.user.id, {
          permissions: nextPerms,
          safeMode: nextSafeMode,
          onboardingCompleted: nextOnboarded,
        }).catch((err) => {
          console.error('Failed to save user settings to Firestore:', err);
        });
      }
      setIsPermissionsOpen(false);
      setIsPermissionsOnboarding(false);
    },
    [authSession?.user?.id]
  );

  const handleSignOut = useCallback(async () => {
    handleBargeInRef.current?.();
    await authService.signOut();
    onboardingCompletedRef.current = false;
    setPendingConfirmQueue([]);
    setIsPermissionsOpen(false);
    setIsLogDrawerOpen(false);
    setIsDrawerOpen(false);
    setAuthSession(LOCAL_GUEST_SESSION);
  }, []);

  const handleBargeInRef = useRef<(() => void) | null>(null);

  // Full-duplex Barge-In Interruption
  const handleBargeIn = useCallback(() => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    speechQueueRef.current = [];
    speechStreamOpenRef.current = false;
    currentSpokenTextRef.current = '';
    voiceDuckingRef.current?.stop();
    voiceDuckingRef.current = null;
    duckingVolumeRef.current = 1;
    speechTokenRef.current += 1;
    pendingAutoSpeakRef.current = null;
    if (speechStartTimerRef.current) {
      clearTimeout(speechStartTimerRef.current);
      speechStartTimerRef.current = null;
    }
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
  handleBargeInRef.current = handleBargeIn;

  // Duck Atlas own voice when Divine talks or noise rises, pause if it
  // stays loud, resume when quiet, stop on clear sustained speech.
  // The monitor only opens the mic when permission is already granted.
  const beginVoiceDucking = useCallback((mode: 'audio' | 'browser', token: number) => {
    voiceDuckingRef.current?.stop();
    duckingVolumeRef.current = 1;
    voiceDuckingRef.current = startVoiceDucking(() => {
      if (speechTokenRef.current !== token) return null;
      if (mode === 'browser') {
        if (!('speechSynthesis' in window)) return null;
        const synth = window.speechSynthesis;
        return {
          setVolume: (volume: number) => {
            duckingVolumeRef.current = volume;
            if (speechUtteranceRef.current) speechUtteranceRef.current.volume = volume;
            // Browsers ignore mid utterance volume changes, so duck by
            // pausing, then resume once the room is quiet again.
            if (volume <= 0.3 && synth.speaking && !synth.paused) synth.pause();
            if (volume >= 0.95 && synth.paused) synth.resume();
          },
          pause: () => { if (synth.speaking && !synth.paused) synth.pause(); },
          resume: () => { if (synth.paused) synth.resume(); },
          stop: () => handleBargeInRef.current?.(),
        };
      }
      const audio = currentAudioRef.current;
      if (!audio) return null;
      return {
        setVolume: (volume: number) => { duckingVolumeRef.current = volume; audio.volume = volume; },
        pause: () => { if (!audio.paused && !audio.ended) audio.pause(); },
        resume: () => { if (audio.paused && !audio.ended) void audio.play().catch(() => {}); },
        stop: () => handleBargeInRef.current?.(),
      };
    });
  }, []);

  const endVoiceDucking = useCallback(() => {
    voiceDuckingRef.current?.stop();
    voiceDuckingRef.current = null;
    duckingVolumeRef.current = 1;
  }, []);

  const fallbackWebSpeech = useCallback(
    (msgId: string, text: string, token: number): Promise<void> => new Promise((resolve) => {
      if (!('speechSynthesis' in window) || speechTokenRef.current !== token) {
        resolve();
        return;
      }
      const chunks = speechChunks(text, 150);
      if (!chunks.length) {
        resolve();
        return;
      }
      const synth = window.speechSynthesis;
      const needsCancel = synth.speaking || synth.pending;
      if (needsCancel) synth.cancel();
      const startSpeaking = async () => {
        if (speechTokenRef.current !== token || isAudioMutedRef.current) {
          resolve();
          return;
        }
        synth.resume();
        const voices = await loadVoices(700);
        if (speechTokenRef.current !== token) {
          resolve();
          return;
        }
        const lang = document.documentElement.lang || 'en';
        const voice = pickNaturalVoice(voices, lang.startsWith('sw') ? 'sw' : 'en');
        setPlayingAudioId(msgId);
        setStatus('SPEAKING');
        beginVoiceDucking('browser', token);
        let index = 0;
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (speechSafetyTimerRef.current) clearTimeout(speechSafetyTimerRef.current);
          speechSafetyTimerRef.current = null;
          speechUtteranceRef.current = null;
          resolve();
        };
        speechSafetyTimerRef.current = setTimeout(finish, 30000);
        const speakNext = () => {
          if (speechTokenRef.current !== token || isAudioMutedRef.current || index >= chunks.length) {
            finish();
            return;
          }
          currentSpokenTextRef.current = chunks[index];
          const utterance = new SpeechSynthesisUtterance(chunks[index]);
          speechUtteranceRef.current = utterance;
          if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
          const prosody = naturalProsody(index, chunks.length);
          utterance.rate = prosody.rate;
          utterance.pitch = prosody.pitch;
          utterance.volume = duckingVolumeRef.current;
          utterance.onend = () => {
            index += 1;
            if (index >= chunks.length) finish();
            else setTimeout(speakNext, Math.min(prosody.pauseAfterMs, 140));
          };
          utterance.onerror = (ev) => {
            if (ev.error === 'not-allowed') pendingAutoSpeakRef.current = { id: msgId, text };
            finish();
          };
          synth.speak(utterance);
        };
        speakNext();
      };
      // Chrome can silently drop speak() on the same tick as cancel().
      if (needsCancel) setTimeout(() => void startSpeaking(), 35);
      else void startSpeaking();
    }),
    [beginVoiceDucking]
  );

  const speakChunkNow = useCallback(
    async (msgId: string, text: string, token: number): Promise<void> => {
      if (isAudioMutedRef.current || speechTokenRef.current !== token) return;
      currentSpokenTextRef.current = text;
      setPlayingAudioId(msgId);
      setStatus('SPEAKING');
      beginVoiceDucking('audio', token);
      const voicePref = loadVoicePreference();
      const lang = document.documentElement.lang || 'en';
      if (voicePref.engine === 'kokoro' && !lang.startsWith('sw')) {
        const spoke = await speakWithKokoro(text, voicePref, {
          isCancelled: () => speechTokenRef.current !== token || isAudioMutedRef.current,
          onAudio: (audio) => { audio.volume = duckingVolumeRef.current; currentAudioRef.current = audio; },
        });
        if (speechTokenRef.current !== token) return;
        currentAudioRef.current = null;
        if (spoke) return;
      }
      try {
        const res = await fetch('/api/tts/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            userFirstName,
            providerSettings: (() => {
              const req = providerRequestSettings(providerSettingsRef.current);
              return req ? { ...req, authToken: authTokenRef.current } : undefined;
            })(),
          }),
        });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && contentType.includes('audio') && speechTokenRef.current === token) {
          const audioBlob = await res.blob();
          const audioUrl = URL.createObjectURL(audioBlob);
          const audio = new Audio(audioUrl);
          audio.volume = duckingVolumeRef.current;
          currentAudioRef.current = audio;
          await new Promise<void>((resolve) => {
            audio.onended = () => resolve();
            audio.onerror = () => resolve();
            audio.play().catch((playErr: any) => {
              if (playErr?.name === 'NotAllowedError') pendingAutoSpeakRef.current = { id: msgId, text };
              resolve();
            });
          });
          URL.revokeObjectURL(audioUrl);
          if (currentAudioRef.current === audio) currentAudioRef.current = null;
          return;
        }
      } catch { /* browser voice fallback below */ }
      if (speechTokenRef.current === token) await fallbackWebSpeech(msgId, text, token);
    },
    [beginVoiceDucking, fallbackWebSpeech, userFirstName]
  );

  const runSpeechQueue = useCallback(async () => {
    if (speechQueueRunningRef.current) return;
    speechQueueRunningRef.current = true;
    try {
      while (speechQueueRef.current.length) {
        const next = speechQueueRef.current.shift()!;
        if (speechTokenRef.current !== next.token) continue;
        await speakChunkNow(next.id, next.text, next.token);
      }
    } finally {
      speechQueueRunningRef.current = false;
      if (!speechQueueRef.current.length && !speechStreamOpenRef.current) {
        endVoiceDucking();
        currentSpokenTextRef.current = '';
        setPlayingAudioId(null);
        setStatus((current) => current === 'SPEAKING' ? 'IDLE' : current);
      } else if (speechQueueRef.current.length) {
        void runSpeechQueue();
      }
    }
  }, [endVoiceDucking, speakChunkNow]);

  const beginSpeechSession = useCallback((msgId: string) => {
    const token = ++speechTokenRef.current;
    speechQueueRef.current = [];
    speechStreamOpenRef.current = true;
    currentSpokenTextRef.current = '';
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
    if ('speechSynthesis' in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      window.speechSynthesis.cancel();
    }
    setPlayingAudioId(msgId);
    setStatus('SPEAKING');
    return token;
  }, []);

  const enqueueSpeech = useCallback((msgId: string, text: string, token: number) => {
    if (isAudioMutedRef.current || speechTokenRef.current !== token) return;
    for (const chunk of speechChunks(text, 150)) {
      speechQueueRef.current.push({ id: msgId, text: chunk, token });
    }
    void runSpeechQueue();
  }, [runSpeechQueue]);

  const finishSpeechSession = useCallback((token: number) => {
    if (speechTokenRef.current !== token) return;
    speechStreamOpenRef.current = false;
    if (!speechQueueRef.current.length && !speechQueueRunningRef.current) {
      endVoiceDucking();
      currentSpokenTextRef.current = '';
      setPlayingAudioId(null);
      setStatus((current) => current === 'SPEAKING' ? 'IDLE' : current);
    }
  }, [endVoiceDucking]);

  const playSpeech = useCallback(
    async (msgId: string, text: string) => {
      if (isAudioMutedRef.current) return;
      const token = beginSpeechSession(msgId);
      enqueueSpeech(msgId, text, token);
      finishSpeechSession(token);
    },
    [beginSpeechSession, enqueueSpeech, finishSpeechSession]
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
      if (res.data.preferences?.atlasModel) {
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

  const fetchPredictiveIntent = useCallback(async () => {
    const res = await safeFetchJson<{ status: string; intent: PredictiveIntent | null }>(
      '/api/predictive/intent'
    );
    if (res.ok && res.data) {
      setAnticipatedIntent(res.data.intent || null);
    }
  }, []);

  const fetchTelemetry = useCallback(async () => {
    const stamp = Date.now();
    let res = await safeFetchJson<{ status: string; specs: SystemSpecs }>(
      `/api/telemetry/live?t=${stamp}`,
      { cache: 'no-store' }
    );
    if (!res.ok || !res.data?.specs?.cpu || !res.data?.specs?.memory) {
      res = await safeFetchJson<{ status: string; specs: SystemSpecs }>(
        `/api/system-check?t=${stamp}`,
        { cache: 'no-store' }
      );
    }
    const specs: any = res.data?.specs;
    const nav: any = navigator;
    let batteryPercent: number | null = null;
    let charging: boolean | null = null;
    try {
      const battery = nav.getBattery ? await nav.getBattery() : null;
      if (battery) {
        batteryPercent = Math.round(battery.level * 100);
        charging = Boolean(battery.charging);
      }
    } catch {}
    setBrowserInfo({
      cores: nav.hardwareConcurrency || null,
      deviceMemoryGb: nav.deviceMemory || null,
      batteryPercent,
      charging,
      online: nav.onLine,
      connection: nav.connection?.effectiveType || '',
    });
    if ((res.data as any)?.hosted || ['vercel', 'cloudflare'].includes((res.data as any)?.mode) || !specs) {
      setHostedMode(true);
      setSystemSpecs(null);
      return;
    }
    setHostedMode(false);
    if (res.ok && specs?.cpu && specs?.memory) {
      setSystemSpecs({
        ...specs,
        cpu: {
          ...specs.cpu,
          usage_percent: Number(specs.cpu.usage_percent ?? specs.cpu.usagePercent ?? 0),
        },
        memory: {
          total_gb: Number(specs.memory.total_gb ?? specs.memory.totalGb ?? 0),
          used_gb: Number(specs.memory.used_gb ?? specs.memory.usedGb ?? 0),
          usage_percent: Number(specs.memory.usage_percent ?? specs.memory.usagePercent ?? 0),
        },
      });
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
    fetchPredictiveIntent();
    fetchSkills();

    const telemetryInterval = setInterval(() => { if (!document.hidden) fetchTelemetry(); }, 6000);
    const predictiveInterval = setInterval(() => { if (!document.hidden) fetchPredictiveIntent(); }, 60_000);

    const evtSource = ['localhost','127.0.0.1'].includes(window.location.hostname) ? new EventSource('/api/alerts/stream') : { close: () => {}, onmessage: null, onerror: null } as any;
    evtSource.onmessage = (event: any) => {
      try {
        const alert: ProactiveAlert = JSON.parse(event.data);
        if (!alert || !alert.id || !alert.message) return;
        setActiveAlert(alert);

        const alertMsg: Message = {
          id: `proactive-${alert.id}`,
          role: 'assistant',
          content: alert.message,
          timestamp: alert.timestamp,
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
    fetchPredictiveIntent,
    fetchSkills,
    playSpeech,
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

  // Unified permission-gated & Safe Mode tool execution runner
  const executeGuardedTool = useCallback(
    async (
      toolName: string,
      args: Record<string, any> = {},
      skipConfirmation = false
    ): Promise<any> => {
      const permCheck = isToolAllowedByPermissions(toolName, args, permissions);
      if (!permCheck.allowed) {
        const msg = `Permission "${permCheck.missingKey}" is disabled. Enable it in Permissions to allow ${toolName}.`;
        appendExecutionLog({
          toolName,
          args,
          status: 'denied',
          source: 'safety_gate',
          summary: msg,
          output: { status: 'denied', permission: permCheck.missingKey },
        });
        setControlFeedback(msg);
        return { status: 'denied', error: msg };
      }

      if (!skipConfirmation) {
        const safety = evaluateActionSafety(toolName, args, safeMode);
        if (safety.requiresConfirmation) {
          const item: PendingConfirmationAction = {
            id: `confirm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            toolName,
            args,
            reason: safety.reason,
            severity: safety.severity,
            permissionKey: safety.permissionKey,
            commandPreview: safety.commandPreview,
            requestedAt: new Date().toISOString(),
          };
          setPendingConfirmQueue((prev) => [...prev, item]);
          appendExecutionLog({
            toolName,
            args,
            status: 'awaiting_approval',
            source: 'safety_gate',
            summary: `Awaiting Safe Mode approval: ${safety.commandPreview}`,
          });
          return {
            status: 'awaiting_approval',
            message: 'Action queued for Safe Mode confirmation.',
          };
        }
      }

      const started = performance.now();
      const logId = appendExecutionLog({
        toolName,
        args,
        status: 'running',
        source: desktopBridge.isNative() ? 'desktop_bridge' : 'server_tool',
        summary: `Running ${toolName}...`,
      });

      const isBridgeDirect =
        desktopBridge.isNative() ||
        ['open_app', 'manage_files', 'set_system_setting', 'run_shell_command', 'get_system_stats'].includes(
          toolName
        );

      let res: any;
      if (desktopBridge.isNative() && isBridgeDirect) {
        res = await desktopBridge.executeTool(toolName, args);
      } else {
        const serverRes = await executeViaBridge(toolName, args);
        if (
          serverRes?.status === 'error' &&
          !desktopBridge.isNative() &&
          ['open_app', 'manage_files', 'set_system_setting', 'run_shell_command', 'get_system_stats'].includes(
            toolName
          )
        ) {
          res = await desktopBridge.executeTool(toolName, args);
        } else {
          res = serverRes;
        }
      }

      const durationMs = Math.round(performance.now() - started);
      const nextStatus: ExecutionLogEntry['status'] =
        res?.status === 'blocked'
          ? 'blocked'
          : res?.status === 'denied'
          ? 'denied'
          : res?.status === 'error'
          ? 'error'
          : res?.simulated || res?.status === 'simulated'
          ? 'simulated'
          : 'success';

      updateExecutionLog(logId, {
        status: nextStatus,
        source:
          res?.source === 'desktop_bridge'
            ? 'desktop_bridge'
            : res?.source === 'browser_simulation' || res?.simulated
            ? 'browser_simulation'
            : 'server_tool',
        durationMs,
        summary: res?.message || res?.error || res?.stdout || `${toolName} finished (${nextStatus}).`,
        output: res,
      });

      return res;
    },
    [permissions, safeMode, appendExecutionLog, updateExecutionLog, executeViaBridge]
  );

  // OS Hardware Action Helper (via permissioned bridge / Safe Mode)
  const runOsAction = async (action: string, params: Record<string, any> = {}) => {
    setControlFeedback('Executing...');
    const res = await executeGuardedTool('os_control', { action, ...params });
    setControlFeedback(res?.message || res?.error || `Action '${action}' completed.`);
    return res;
  };

  const handleApproveAction = useCallback(
    async (action: PendingConfirmationAction) => {
      setPendingConfirmQueue((prev) => prev.filter((item) => item.id !== action.id));
      const res = await executeGuardedTool(action.toolName, action.args, true);
      const summary =
        res?.stdout ||
        res?.message ||
        res?.error ||
        `Approved and executed ${action.toolName}.`;
      setMessages((prev) => [
        ...prev,
        {
          id: `approved-${Date.now()}`,
          role: 'assistant',
          content: summary,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          modelUsed: desktopBridge.isNative() ? 'Desktop Bridge' : 'Safe Mode Approved',
          toolCalls: [{ name: action.toolName, args: action.args, result: res }],
        },
      ]);
      if (action.toolName === 'get_system_stats' && res?.data?.cpu) {
        setSystemSpecs(res.data);
      }
    },
    [executeGuardedTool]
  );

  const handleDenyAction = useCallback(
    (action: PendingConfirmationAction) => {
      setPendingConfirmQueue((prev) => prev.filter((item) => item.id !== action.id));
      appendExecutionLog({
        toolName: action.toolName,
        args: action.args,
        status: 'denied',
        source: 'safety_gate',
        summary: `User denied action: ${action.commandPreview}`,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `denied-${Date.now()}`,
          role: 'assistant',
          content: `Okay, I cancelled that step.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          modelUsed: 'Safe Mode Gate',
        },
      ]);
    },
    [appendExecutionLog]
  );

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
    setVisionSource(null);
    setAutoVisionWatch(false);
    setVisionStatusNote('');
  }, []);

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices) {
      setVisionStatusNote('Camera is not available in this browser. Use Upload Frame.');
      return;
    }
    const startStream = async (stream: MediaStream, source: 'camera' | 'screen') => {
      screenStreamRef.current = stream;
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        await screenVideoRef.current.play();
      }
      stream.getVideoTracks()[0].onended = () => stopScreenShare();
      setIsScreenSharing(true);
      setVisionSource(source);
      setVisionStatusNote(source === 'camera' ? 'Camera live. Tap Analyze for local vision.' : 'Screen live. Tap Analyze for local vision.');
      setTimeout(() => {
        const frame = captureFrameFromVideo();
        if (frame) void analyzeScreenFrame(frame, false);
      }, 600);
    };
    // Computer vision first: camera. Screen share is the fallback.
    try {
      if (!navigator.mediaDevices.getUserMedia) throw new Error('no camera api');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      await startStream(stream, 'camera');
      return;
    } catch (err: any) {
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setVisionStatusNote('Camera permission was blocked. Allow camera for this site, or use Upload Frame.');
        return;
      }
    }
    try {
      if (!navigator.mediaDevices.getDisplayMedia) throw new Error('no display api');
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 5, max: 15 } }, audio: false });
      await startStream(stream, 'screen');
    } catch {
      setVisionStatusNote('Camera and screen capture were cancelled. Use Upload Frame instead.');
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
            userFirstName,
            providerSettings: providerRequestSettings(providerSettingsRef.current),
          }),
        });

        if (!res.ok || !res.data) {
          if (!autoMode) setVisionStatusNote(res.error || 'Vision analysis failed. Check camera permission or upload a frame.');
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
          modelUsed: data.modelUsed || 'local-vision',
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
    [playSpeech]
  );

  useEffect(() => {
    if (!autoVisionWatch || !isScreenSharing) return;
    const interval = setInterval(() => {
      const frame = captureFrameFromVideo();
      if (frame) analyzeScreenFrame(frame, true);
    }, 12_000);
    return () => clearInterval(interval);
  }, [autoVisionWatch, isScreenSharing, captureFrameFromVideo, analyzeScreenFrame]);

  useEffect(() => {
    if (!focusEndsAt) return;
    const tick = () => {
      const left = Math.max(0, Math.round((focusEndsAt - Date.now()) / 1000));
      setFocusRemaining(left);
      if (left <= 0) {
        setFocusEndsAt(null);
        const reply = `Nice work. Focus session complete. Take a short break.`;
        showGesture('celebrate', 2200);
        const msgId = `focus-done-${Date.now()}`;
        setMessages((prev) => [...prev, { id: msgId, role: 'assistant', content: reply, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), modelUsed: 'Local Focus' }]);
        if (!isAudioMutedRef.current) playSpeech(msgId, reply);
        void safeFetchJson('/api/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'stop' }) });
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [focusEndsAt, playSpeech]);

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

  // Natural conversation dispatch with context, status, and recovery
  const handleSendDirective = async (directiveText?: string) => {
    const text = (directiveText || inputDirective).trim();
    if (!text) return;

    const lower = text.toLowerCase();

    const voiceGender = parseVoiceGenderCommand(text);
    if (voiceGender) {
      setInputDirective('');
      handleBargeIn();
      setVoiceGender(voiceGender);
      const reply = voiceGender === 'woman'
        ? 'Done. I will use a woman voice now. You can change it anytime in Settings, or just tell me.'
        : 'Done. I will use a man voice now. You can change it anytime in Settings, or just tell me.';
      const msgId = `voice-${Date.now()}`;
      setMessages((prev) => [...prev,
        { id: `msg-${Date.now()}`, role: 'user', content: text, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        { id: msgId, role: 'assistant', content: reply, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), modelUsed: 'Voice Control' },
      ]);
      if (!isAudioMutedRef.current) playSpeech(msgId, reply);
      return;
    }

    if (
      /^(?:(?:hey\s+)?atlas[\s,]+)?(?:shut\s+up|be\s+quiet|quiet\s+down|stop\s+talking|stop\s+listening|mute\s+(?:the\s+)?mic|mic\s+off|go\s+to\s+sleep|silence)[.!?]*$/i.test(
        text
      )
    ) {
      setInputDirective('');
      handleBargeIn();
      voice.muteMic('Mic muted ("shut up"). tap orb or say/type "mic on"');
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          role: 'user',
          content: text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        {
          id: `mute-${Date.now()}`,
          role: 'assistant',
          content: `Okay, I will quiet down. Say or type "mic on" or tap Atlas when you need me again.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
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
      const reply = `I am listening. Talk to me in your own words.`;
      const msgId = `unmute-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          role: 'user',
          content: text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        {
          id: msgId,
          role: 'assistant',
          content: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          modelUsed: 'Voice Control',
        },
      ]);
      if (!isAudioMutedRef.current) {
        playSpeech(msgId, reply);
      }
      return;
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

    const context = buildConversationContext(messages, { lastIntent });
    const understood = understandMessage(text, context);
    setLastIntent(understood.intent);

    const guestAllowed = ['greeting', 'thanks', 'time', 'date', 'help', 'demo', 'briefing', 'focus', 'status', 'context', 'teach', 'reminder', 'offline'];
    if (guestDemo && authSession.user.provider !== 'google' && !guestAllowed.includes(understood.intent)) {
      setInputDirective('');
      setMessages((prev) => [...prev,
        { id: `msg-${Date.now()}`, role: 'user', content: text, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        { id: `guest-${Date.now()}`, role: 'assistant', content: `${t(language, 'guestBanner')} ${t(language, 'guestNote')}`, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), modelUsed: 'guest-demo' },
      ]);
      return;
    }

    // Teach mode, reminders, offline guidance, and undo are local first.
    const teachCommand = parseTeachCommand(text);
    const reminderCommand = parseReminder(text);
    const wantsUndo = /^(undo|undo that|undo last action|put it back)[.!?]*$/i.test(text.trim());
    const wantsOffline = /\b(offline brain|work offline|ollama|no internet)\b/i.test(text);
    const localReply = async (reply: string, modelUsed: string) => {
      setInputDirective('');
      const msgId = `local-${Date.now()}`;
      setMessages((prev) => [...prev,
        { id: `msg-${Date.now()}`, role: 'user', content: text, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        { id: msgId, role: 'assistant', content: reply, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), modelUsed },
      ]);
      showGesture('wave', 1800);
      if (!isAudioMutedRef.current) playSpeech(msgId, reply);
    };
    if (teachCommand?.action === 'stop') {
      saveTeachSession(null);
      await localReply('Teach mode stopped. Good work. Say teach me and a topic whenever you want another lesson.', 'Teach mode');
      return;
    }
    if (teachCommand?.action === 'progress') {
      await localReply(teachProgress(loadTeachSession()), 'Teach mode');
      return;
    }
    if (reminderCommand || isReminderListCommand(text)) {
      if (isReminderListCommand(text)) {
        await localReply(reminderListReply(loadReminders()), 'Reminders');
      } else {
        const added = addReminder(text);
        await localReply(added ? reminderReply(added.reminder) : 'Tell me when, for example remind me in 20 minutes to drink water, or remind me tomorrow at 9am to call home.', 'Reminders');
      }
      return;
    }
    if (wantsOffline) {
      let ollama = null;
      try {
        const res = await safeFetchJson<any>('/api/ollama/status', { method: 'GET' }, { timeoutMs: 4000, retries: 0 });
        ollama = res.data?.ollama || null;
      } catch { /* hosted copy cannot see this computer */ }
      if (!ollama) ollama = await detectOllama();
      await localReply(offlineGuidance({
        online: typeof navigator === 'undefined' ? true : navigator.onLine,
        provider: providerSettingsRef.current.provider,
        ollama,
        platform: typeof navigator !== 'undefined' ? navigator.platform : '',
      }), 'Offline brain');
      return;
    }
    if (wantsUndo) {
      try {
        const res = await safeFetchJson<any>('/api/undo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, { timeoutMs: 15000, retries: 0 });
        const reply = res.data?.message || res.data?.undo?.message || 'Nothing to undo on this copy. Undo works in local Atlas for file and data actions.';
        await localReply(res.data?.undo?.restoredCsv ? `${reply} The restored CSV is ready in the undo result.` : reply, 'Undo');
      } catch {
        await localReply('Undo needs local Atlas, where your files and data actions are recorded. Hosted Atlas cannot change files on your computer.', 'Undo');
      }
      return;
    }
    let outgoingCommand = understood.command;
    if (teachCommand && ['start', 'next', 'quiz'].includes(teachCommand.action)) {
      let session = loadTeachSession();
      if (teachCommand.action === 'start' || !session) {
        session = createTeachSession(teachCommand.topic || session?.topic || 'software engineering');
      } else if (teachCommand.action === 'next') {
        session = advanceTeachSession(session);
      }
      saveTeachSession(session);
      outgoingCommand = teachPrompt(session, teachCommand.action as 'start' | 'next' | 'quiz');
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine && !['greeting', 'thanks', 'time', 'date'].includes(understood.intent)) {
      const queued = queueMessage(text);
      setOfflineQueueCount(queued.length);
      setInputDirective('');
      setMessages((prev) => [...prev,
        { id: `msg-${Date.now()}`, role: 'user', content: text, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        { id: `offline-${Date.now()}`, role: 'assistant', content: t(language, 'offlineQueued'), timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), modelUsed: 'offline-queue' },
      ]);
      return;
    }
    setLastFailed(null);
    setInputDirective('');
    setWorkingStatus({ label: understood.statusLabel, detail: understood.statusDetail, startedAt: Date.now() });

    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);

    const instant = instantReply(understood, userFirstName);
    if (instant) {
      const assistantMsg: Message = {
        id: `asst-${Date.now()}`, role: 'assistant', content: instant,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        modelUsed: 'local-mode',
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setWorkingStatus(null);
      if (understood.intent === 'greeting') showGesture('wave', 2200);
      if (!isAudioMutedRef.current) playSpeech(assistantMsg.id, instant);
      return;
    }

    setStatus('COMPUTING');
    // Only send a screen frame when the request is about the screen.
    // That keeps normal chat fast and private.
    let activeFrame: string | null = null;
    if (understood.needsScreen) {
      activeFrame = isScreenSharing ? captureFrameFromVideo() : latestSnapshotPreview;
    }

    const assistantMsgId = `asst-${Date.now()}`;
    let speechToken: number | null = null;
    let sentenceBuffer = '';
    let streamedAny = false;
    try {
      const history = messages.slice(-8).map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 900) }));
      setMessages((prev) => [...prev, {
        id: assistantMsgId, role: 'assistant', content: '',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        modelUsed: 'Thinking',
      }]);
      const abort = new AbortController();
      chatAbortRef.current = abort;
      const streamed = await streamChat({
        message: outgoingCommand,
        originalMessage: text,
        history,
        context: { summary: context.summary, lastIntent: understood.intent, lastUserGoal: context.lastUserGoal },
        deviceCoords,
        userFirstName,
        authToken: authTokenRef.current,
        atlasModel,
        screenFrame: activeFrame,
        permissions,
        safeMode,
        providerSettings: (() => {
          const req = providerRequestSettings(providerSettingsRef.current);
          return req ? { ...req, authToken: authTokenRef.current } : undefined;
        })(),
      }, {
        onDelta: (delta, replySoFar) => {
          streamedAny = true;
          setWorkingStatus(null);
          setMessages((prev) => prev.map((m) => m.id === assistantMsgId ? { ...m, content: replySoFar, modelUsed: 'Atlas' } : m));
          if (isAudioMutedRef.current) return;
          if (speechToken === null) speechToken = beginSpeechSession(assistantMsgId);
          sentenceBuffer += delta;
          const extracted = extractCompleteSentences(sentenceBuffer);
          sentenceBuffer = extracted.rest;
          for (const sentence of extracted.sentences) enqueueSpeech(assistantMsgId, sentence, speechToken);
        },
      }, { signal: abort.signal, timeoutMs: 45000 });
      if (chatAbortRef.current === abort) chatAbortRef.current = null;

      const data = streamed.data;
      let replyText = data?.reply || streamed.reply || `Done.`;
      if (['vercel', 'cloudflare'].includes(data?.mode) && /(system|briefing)/i.test(text)) {
        replyText += ` Browser info: ${browserInfo.cores ?? 'unknown'} cores, device memory estimate ${browserInfo.deviceMemoryGb ?? 'unknown'} GB, battery ${browserInfo.batteryPercent ?? 'unknown'} percent${browserInfo.charging ? ', charging' : ''}, ${browserInfo.online ? 'online' : 'offline'}${browserInfo.connection ? `, connection ${browserInfo.connection}` : ''}.`;
      }
      if (data?.focus) {
        if (data.focus.active && data.focus.endsAt) { setFocusEndsAt(Date.parse(data.focus.endsAt)); setFocusRemaining(data.focus.remainingSeconds || 0); }
        else { setFocusEndsAt(null); setFocusRemaining(0); }
      }

      setMessages((prev) => prev.map((m) => m.id === assistantMsgId ? {
        ...m,
        content: replyText,
        toolCalls: data?.toolCalls || [],
        chainedSteps: data?.chainedSteps || 0,
        modelUsed: data?.modelUsed || 'local-mode',
      } : m));
      setWorkingStatus(null);
      if (!data?.pendingConfirmations?.length) showGesture('celebrate', 1600);
      if (!isAudioMutedRef.current) {
        if (speechToken === null) {
          playSpeech(assistantMsgId, replyText);
        } else {
          const flushed = extractCompleteSentences(sentenceBuffer, true);
          sentenceBuffer = '';
          for (const sentence of flushed.sentences) enqueueSpeech(assistantMsgId, sentence, speechToken);
          // Browser info appended above was not streamed, so speak it too.
          if (replyText.length > streamed.reply.length && streamedAny) {
            enqueueSpeech(assistantMsgId, replyText.slice(streamed.reply.length), speechToken);
          }
          finishSpeechSession(speechToken);
        }
      } else {
        setStatus('IDLE');
      }

      if (Array.isArray(data?.pendingConfirmations) && data.pendingConfirmations.length > 0) {
        setPendingConfirmQueue((prev) => [...prev, ...data.pendingConfirmations]);
        setWorkingStatus({ label: 'Waiting for your approval', detail: 'Review the step, then approve or deny. Nothing runs until you decide.', startedAt: Date.now() });
      }
      if (data?.toolCalls) {
        for (const tc of data.toolCalls) {
          const tcStatus: ExecutionLogEntry['status'] =
            tc.result?.status === 'awaiting_approval' ? 'awaiting_approval'
            : tc.result?.status === 'denied' ? 'denied'
            : tc.result?.status === 'blocked' ? 'blocked'
            : tc.result?.status === 'error' ? 'error'
            : tc.result?.simulated || tc.result?.status === 'simulated' ? 'simulated' : 'success';
          appendExecutionLog({
            toolName: tc.name, args: tc.args || {}, status: tcStatus,
            source: tcStatus === 'awaiting_approval' || tcStatus === 'denied' ? 'safety_gate'
              : tcStatus === 'simulated' ? 'browser_simulation' : 'server_tool',
            summary: tc.result?.message || tc.result?.error || tc.result?.stdout || `Completed ${tc.name}.`,
            output: tc.result,
          });
          if ((tc.name === 'get_system_specs' || tc.name === 'get_system_stats') && tc.result?.cpu) setSystemSpecs(tc.result);
          else if (tc.name === 'get_weather' && tc.result?.temp !== undefined) setWeatherData(tc.result);
          else if (tc.name === 'skill_synthesizer') fetchSkills();
        }
      }
      // Refresh memory only when it likely changed. Normal chat stays fast.
      if (['remember', 'recall', 'task-add', 'task-list', 'plan', 'run-plan', 'approve'].includes(understood.intent)) {
        void fetchMemory();
      }
    } catch (err: any) {
      if (speechToken !== null) finishSpeechSession(speechToken);
      setMessages((prev) => prev.filter((m) => !(m.id === assistantMsgId && !String(m.content || '').trim())));
      if (err?.name === 'AbortError') {
        setWorkingStatus(null);
        setStatus('IDLE');
        return;
      }
      const error = err?.message || 'Atlas could not finish that step.';
      showGesture('concerned', 2400);
      setLastFailed({ text, error });
      setWorkingStatus(null);
      setMessages((prev) => [...prev, {
        id: `err-${Date.now()}`, role: 'assistant',
        content: `Sorry, that step hit a snag. ${error} Your context is kept. Tap Try again, or ask me a different way and I will recover.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        modelUsed: 'Recovery',
      }]);
      setStatus('IDLE');
    }
  };

  const handleProceedIntent = (intent: PredictiveIntent) => {
    const target = intent.suggestedDirective;
    dismissPredictiveIntent(intent.id);
    handleSendDirective(target);
  };

  const handleRunTerminalDirectly = async (command: string) => {
    const res = await executeGuardedTool('run_shell_command', { command });
    if (res?.status === 'awaiting_approval') {
      return {
        status: 'blocked',
        stdout: 'Held by Safe Mode. click Approve in the confirmation modal to execute.',
      };
    }
    return res;
  };

  const handleVoiceDirectiveRef = useRef(handleSendDirective);
  handleVoiceDirectiveRef.current = handleSendDirective;

  const voice = useVoiceEngine({
    status,
    onVoiceDirective: useCallback((transcript: string) => {
      handleVoiceDirectiveRef.current(transcript);
    }, []),
    onBargeIn: handleBargeIn,
    getSpeakingText: useCallback(() => currentSpokenTextRef.current, []),
    setVoicePitchHz,
  });

  const latestAssistantReply = useMemo(() => {
    const last = [...messages].reverse().find((m) => m.role === 'assistant');
    return last?.content || atlasGreeting(userFirstName);
  }, [messages, userFirstName]);

  const hw = osCapabilities.hardwareControls;

  const liveEffectiveStatus: 'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING' =
    status !== 'IDLE'
      ? status
      : voice.isMicActive && voice.isAwakeWindow
      ? 'LISTENING'
      : 'IDLE';

  const displayedStatus = previewState ?? liveEffectiveStatus;
  const avatarGesture: AtlasGesture = pendingConfirmQueue.length || workingStatus?.label === 'Waiting for your approval'
    ? 'waiting'
    : lastFailed ? 'concerned'
    : transientGesture && displayedStatus !== 'SPEAKING' ? transientGesture
    : displayedStatus === 'SPEAKING' ? 'speaking'
    : displayedStatus === 'COMPUTING' || workingStatus ? 'thinking'
    : displayedStatus === 'LISTENING' ? 'listening'
    : transientGesture || 'idle';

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
    <Suspense fallback={<p className="text-xs font-mono text-slate-400 p-4">Loading panel...</p>}>
      <div className="px-3 pt-2.5 pb-2 flex items-center gap-1 border-b border-cyan-500/15">
        {(
          [
            { id: 'feed', label: 'Feed', icon: MessageSquare },
            { id: 'controls', label: 'Controls', icon: Sliders },
            { id: 'skills', label: 'Skills', icon: Wrench },
            { id: 'beta', label: 'Beta', icon: Sparkles },
            { id: 'more', label: t(language, 'more'), icon: LayoutTemplate },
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
                onClick={() => handleSendDirective(focusEndsAt ? 'Stop focus' : 'Activate Work Protocol')}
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
                    {hostedMode ? 'Local only' : `${systemSpecs?.cpu?.usage_percent ?? '--'}%`}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  {hostedMode
                    ? `CPU/RAM need Atlas running locally. Browser: ${browserInfo.cores ?? '--'} cores, memory estimate ${browserInfo.deviceMemoryGb ?? '--'} GB, battery ${browserInfo.batteryPercent ?? '--'}%, ${browserInfo.online ? 'online' : 'offline'}.`
                    : `RAM ${systemSpecs?.memory?.used_gb ?? '--'}/${systemSpecs?.memory?.total_gb ?? '--'} GB`}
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

        {activeTab === 'beta' && (
          <BetaTesterPanel
            onRunDemo={() => handleSendDirective('Run demo')}
            onSendDirective={handleSendDirective}
          />
        )}

        {activeTab === 'more' && (
          <AtlasExtrasPanel
            language={language}
            onLanguageChange={setLanguage}
            preferences={preferences}
            onPreferencesChange={(next) => { setPreferences(next); savePreferences(next); }}
            onUsePrompt={(prompt) => { setInputDirective(prompt); setIsDrawerOpen(false); }}
            onRestartTour={() => setShowTour(true)}
            authSession={authSession}
            guestDemo={guestDemo && authSession.user.provider !== 'google'}
            offlineQueueCount={offlineQueueCount}
          />
        )}

        {activeTab === 'settings' && (
          <div className="space-y-3 text-xs font-mono">
            <ProviderSettingsPanel
              settings={providerSettings}
              authToken={authSession.accessToken || ''}
              signedIn={authSession.user.provider === 'google'}
              onChange={setProviderSettings}
              onTestVoice={() => {
                setIsAudioMuted(false);
                void playSpeech('test-voice', `Hey, it's Atlas. How does this sound? Warmer, I hope. Just tell me what you need, in your own words.`);
              }}
            />
            <ConnectionsPanel
              authSession={authSession}
              onSpeak={(text) => { setIsAudioMuted(false); void playSpeech('connection-update', text); }}
            />
            <DeveloperPanel
              onSendDirective={handleSendDirective}
              onRunApprovedCommand={handleRunTerminalDirectly}
            />
            <DownloadAtlas compact />
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
              <span className="text-slate-300">Default provider</span>
              <select
                value={atlasModel}
                onChange={(e) => handleAtlasModelChange(e.target.value as AtlasModelId)}
                className="bg-slate-950 border border-cyan-500/30 text-cyan-200 rounded-lg px-2 py-1 text-[11px] focus:outline-none cursor-pointer"
              >
                <option value="openai">OpenAI</option>
                <option value="cloud">Atlas Cloud</option>
                <option value="openrouter">OpenRouter</option>
                <option value="anthropic">Claude</option>
                <option value="ollama">Ollama</option>
                <option value="local">Local</option>
              </select>
            </div>

            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
              <span className="text-slate-300">Optional wake word: Hey Atlas</span>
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

            <div className="bg-slate-900/70 border border-cyan-500/20 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Bridge Mode</span>
                </span>
                <span className="text-cyan-300 text-[10px] truncate max-w-[145px]">
                  {desktopBridge.isNative() ? 'Native' : 'Preview Sim'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    setIsPermissionsOnboarding(false);
                    setIsPermissionsOpen(true);
                  }}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/30 text-cyan-200 text-[10px] cursor-pointer"
                >
                  Permissions &amp; Safe Mode
                </button>
                <button
                  onClick={() => setIsLogDrawerOpen(true)}
                  className="py-1.5 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10px] cursor-pointer"
                >
                  Logs
                </button>
              </div>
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
    </Suspense>
  );

  if (!authReady) {
    return (
      <div className="min-h-screen w-full obsidian-grid-canvas flex flex-col items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 animate-spin" />
          <span className="font-mono text-xs tracking-widest uppercase text-cyan-300/80">
            Initializing Atlas...
          </span>
        </div>
      </div>
    );
  }

  const signedIn = authSession.user.provider === 'google';
  const mustSignIn = authRequiredHere() && !signedIn && !guestDemo;
  if (mustSignIn || showOptionalSignIn) {
    return (
      <div className="relative">
        <AuthScreen
          required={mustSignIn}
          language={language}
          onLanguageChange={setLanguage}
          onAuthenticated={(session) => { setAuthSession(session); setGuestDemo(false); clearGuestDemo(); setShowOptionalSignIn(false); }}
          onGuestDemo={() => { chooseGuestDemo(); setGuestDemo(true); setShowOptionalSignIn(false); }}
        />
        {!mustSignIn && (
          <button type="button" onClick={() => setShowOptionalSignIn(false)} className="fixed top-4 right-4 z-20 px-3 py-2 rounded-xl bg-slate-900 text-slate-200 text-xs cursor-pointer">
            Continue without signing in
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        isElectron
          ? 'min-h-screen w-full flex flex-col items-center justify-center p-3 relative bg-transparent'
          : 'min-h-screen w-full obsidian-grid-canvas flex flex-col justify-between relative overflow-x-hidden'
      }
    >
      <a href="#atlas-message-input" className="atlas-skip-link">Skip to message box</a>
      <div aria-live="polite" className="sr-only">{workingStatus ? workingStatus.label : stateLabel}</div>
      {guestDemo && authSession.user.provider !== 'google' && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[80] px-3 py-1.5 rounded-full bg-amber-950/90 border border-amber-400/40 text-amber-200 text-[11px] font-mono flex items-center gap-2">
          <span>{t(language, 'guestBanner')}</span>
          <button type="button" onClick={() => setShowOptionalSignIn(true)} className="underline cursor-pointer">{t(language, 'signIn')}</button>
        </div>
      )}
      {updateReady && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-[80] px-3 py-1.5 rounded-full bg-cyan-950/95 border border-cyan-400/50 text-cyan-100 text-[11px] font-mono flex items-center gap-2">
          <span>A newer Atlas is ready, with the latest voice.</span>
          <button type="button" onClick={() => void clearAppCachesAndReload()} className="underline cursor-pointer">Update now</button>
        </div>
      )}
      {showTour && (
        <Suspense fallback={null}>
        <OnboardingTour
          language={language}
          onDone={() => {
            setShowTour(false);
            const next = { ...preferencesRef.current, onboardingTourDone: true };
            setPreferences(next);
            savePreferences(next);
          }}
        />
        </Suspense>
      )}
      <video ref={screenVideoRef} muted playsInline className={isScreenSharing ? 'fixed bottom-24 right-4 z-50 w-56 max-w-[60vw] rounded-2xl border border-cyan-400/50 shadow-2xl bg-black' : 'hidden'} />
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
              gesture={avatarGesture}
              reduceMotion={preferences.reduceMotion}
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
                title={voice.isMicActive ? 'Stop listening' : 'Push to talk. Alt plus Space'}
              >
                {voice.isMicActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>
              <input
                id="atlas-message-input"
                type="text"
                value={inputDirective}
                onChange={(e) => setInputDirective(e.target.value)}
                placeholder="Talk to Atlas in normal words..."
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
                {hostedMode ? (
                  <span className="whitespace-nowrap" title="CPU and RAM for your computer need Atlas running locally on that computer. This hosted copy cannot see your Chromebook.">
                    CPU/RAM: local Atlas needed · {browserInfo.cores ?? '--'} cores · Memory estimate {browserInfo.deviceMemoryGb ?? '--'} GB · Battery {browserInfo.batteryPercent ?? '--'}% · {browserInfo.online ? 'Online' : 'Offline'}{browserInfo.connection ? ` · ${browserInfo.connection}` : ''}
                  </span>
                ) : (
                  <>
                    <span className="whitespace-nowrap">
                      CPU {systemSpecs?.cpu?.usage_percent ?? '--'}%
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">
                      RAM {systemSpecs?.memory?.used_gb ?? '--'}/{systemSpecs?.memory?.total_gb ?? '--'} GB ({systemSpecs?.memory?.usage_percent ?? '--'}%)
                    </span>
                  </>
                )}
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
                onClick={() => setIsLogDrawerOpen((v) => !v)}
                className={`relative p-2 rounded-xl glass-pill-control cursor-pointer ${
                  isLogDrawerOpen ? 'text-cyan-200 border-cyan-400/50 bg-cyan-500/15' : 'text-slate-300 hover:text-cyan-200'
                }`}
                title="Execution Log Drawer"
                aria-label="Toggle Execution Log Drawer"
              >
                <Activity className="w-4 h-4" />
                {executionLogs.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-cyan-400 text-slate-950 font-mono text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {executionLogs.length > 99 ? '99+' : executionLogs.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setIsDrawerOpen((v) => !v)}
                className={`relative px-3.5 py-2 rounded-xl glass-pill-control text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  isDrawerOpen ? 'text-cyan-200 border-cyan-400/50 bg-cyan-500/15' : 'text-slate-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-cyan-300" />
                <span>Workspace</span>
              </button>

              {/* Logged-in Google User Avatar, Email & Sign Out */}
              <div className="flex items-center gap-1.5 pl-2 ml-0.5 border-l border-cyan-500/15">
                <button
                  type="button"
                  onClick={() => {
                    setIsPermissionsOnboarding(false);
                    setIsPermissionsOpen(true);
                  }}
                  className="flex items-center gap-2 px-2 py-1 rounded-xl glass-pill-control cursor-pointer"
                  title={`${authSession.user.displayName} (${authSession.user.email}). Click to manage permissions`}
                >
                  {authSession.user.avatarUrl ? (
                    <img
                      src={authSession.user.avatarUrl}
                      alt={authSession.user.displayName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-lg border border-cyan-400/40 object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                      {getUserInitials(authSession.user)}
                    </span>
                  )}
                  <span className="hidden md:inline text-[11px] font-mono text-slate-300 max-w-[140px] truncate">
                    {authSession.user.email}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => authSession.user.provider === 'google' ? void handleSignOut() : setShowOptionalSignIn(true)}
                  className="p-2 rounded-xl glass-pill-control text-slate-400 hover:text-red-300 cursor-pointer"
                  title={authSession.user.provider === 'google' ? 'Sign out' : 'Optional sign in'}
                  aria-label={authSession.user.provider === 'google' ? 'Sign out' : 'Optional sign in'}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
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
              gesture={avatarGesture}
              reduceMotion={preferences.reduceMotion}
            />

            {/* Clear working status. One pill, no button row. */}
            <div className="mt-2 px-3.5 py-1.5 rounded-xl bg-slate-950/65 border border-cyan-500/15 backdrop-blur-md text-center" role="status" aria-live="polite">
              <span className="text-[11px] font-medium text-cyan-200">
                {workingStatus ? `${workingStatus.label}...` : stateLabel}
              </span>
              <span className="text-[11px] text-slate-400"> {workingStatus ? workingStatus.detail : 'Talk or type in normal words.'}</span>
            </div>

            {/* Live Response / Subtitle Caption */}
            <div className="mt-4 w-full max-w-xl glass-surface rounded-2xl px-5 py-3.5 text-center">
              <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-cyan-300/90 mb-1">
                <span>
                  {voice.interimTranscript
                    ? 'Listening...'
                    : `Atlas`}
                </span>
                {status === 'SPEAKING' ? (
                  <button
                    type="button"
                    onClick={handleBargeIn}
                    className="text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
                  >
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      hasUserGestureRef.current = true;
                      if (isAudioMuted) setIsAudioMuted(false);
                      isAudioMutedRef.current = false;
                      void playSpeech(`replay-${Date.now()}`, latestAssistantReply);
                    }}
                    className="inline-flex items-center gap-1 text-cyan-300/80 hover:text-cyan-200 cursor-pointer"
                    title="Speak latest Atlas reply"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>Speak</span>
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

            {/* Contextual Proactive Cards (Rendered only when triggered) */}
            {(anticipatedIntent || activeAlert) && (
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
                title={voice.isMicActive ? 'Stop listening' : 'Push to talk. Alt plus Space'}
                aria-label={voice.isMicActive ? 'Stop listening' : 'Push to talk'}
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
                title='Toggle optional Hey Atlas wake word. Off by default.'
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Hey Atlas</span>
              </button>

              <input
                type="text"
                value={inputDirective}
                onChange={(e) => setInputDirective(e.target.value)}
                placeholder='Ask anything, or say make a plan, tidy my Downloads, draft an email...'
                className="flex-1 bg-transparent px-2.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />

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

            {lastFailed && (
              <div className="w-full max-w-2xl flex flex-wrap items-center justify-center gap-2 rounded-xl px-4 py-2.5 bg-amber-950/55 border border-amber-500/40 text-xs text-amber-100">
                <span>That step failed. Your context is kept.</span>
                <button type="button" onClick={() => handleSendDirective(lastFailed.text)} className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-semibold cursor-pointer">Try again</button>
                <button type="button" onClick={() => handleSendDirective('What can you do?')} className="px-3 py-1 rounded-lg border border-amber-400/50 cursor-pointer">Use local help</button>
                <button type="button" onClick={() => setLastFailed(null)} className="px-2 py-1 cursor-pointer" aria-label="Dismiss">Dismiss</button>
              </div>
            )}

            {/* Conversation first: three contextual suggestions, tools tucked away. */}
            <div className="flex flex-wrap items-center justify-center gap-2 max-w-3xl">
              {conversationSuggestions(buildConversationContext(messages, { lastIntent })).map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => handleSendDirective(suggestion)}
                  className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 cursor-pointer whitespace-nowrap shrink-0">
                  {suggestion}
                </button>
              ))}
              <button type="button" onClick={() => setShowMoreTools((v) => !v)}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-400 hover:text-cyan-200 cursor-pointer whitespace-nowrap shrink-0">
                {showMoreTools ? 'Hide tools' : 'More tools'}
              </button>
            </div>

            {/* Quick Action Triggers */}
            {showMoreTools && (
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
                onClick={() => handleSendDirective(focusEndsAt ? 'Stop focus' : 'Activate Work Protocol')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <AppWindow className="w-3.5 h-3.5 text-cyan-400" />
                <span>{focusEndsAt ? `Focus ${Math.floor(focusRemaining / 60)}:${String(focusRemaining % 60).padStart(2, '0')} Stop` : 'Work Focus'}</span>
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
                <span>{isAnalyzingVision ? 'Scanning...' : isScreenSharing ? 'Analyze Vision' : 'Computer Vision'}</span>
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
                onClick={() => handleSendDirective('Computer control status')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Monitor className="w-3.5 h-3.5 text-cyan-400" />
                <span>Computer Control</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendDirective('Preview organize Downloads')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderKanban className="w-3.5 h-3.5 text-cyan-400" />
                <span>Organize Preview</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendDirective('Data tools')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                <span>Data Tools</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendDirective('Run demo')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5 text-cyan-400" />
                <span>Run Demo</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendDirective('What can you do')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>Skills</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('beta'); setIsDrawerOpen(true); }}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-slate-200 hover:text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Beta Testers</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendDirective('Emergency stop Atlas')}
                className="px-3.5 py-1.5 rounded-xl glass-pill-control text-xs text-red-200 hover:text-red-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Power className="w-3.5 h-3.5 text-red-400" />
                <span>Emergency Stop</span>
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
            )}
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

      {/* Modals for Shell & Long-Term Memory, loaded on demand */}
      <Suspense fallback={null}>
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

      {/* Real-Time Execution Log Drawer */}
      <ExecutionLogDrawer
        isOpen={isLogDrawerOpen}
        onClose={() => setIsLogDrawerOpen(false)}
        entries={executionLogs}
        onClear={() => setExecutionLogs([])}
        bridgeModeLabel={bridgeModeLabel}
      />

      {/* Permissions Onboarding & Settings Modal */}
      <PermissionsModal
        isOpen={isPermissionsOpen}
        isOnboarding={isPermissionsOnboarding}
        permissions={permissions}
        safeMode={safeMode}
        onChangePermissions={setPermissions}
        onChangeSafeMode={setSafeMode}
        onComplete={() => handleSavePermissions(permissions, safeMode, true)}
        onClose={() => setIsPermissionsOpen(false)}
      />
      </Suspense>

      {/* Safe Mode Confirmation Gate Modal */}
      <ConfirmActionModal
        action={activeConfirmation}
        isNativeBridge={desktopBridge.isNative()}
        onApprove={(act) => void handleApproveAction(act)}
        onDeny={handleDenyAction}
      />
    </div>
  );
}
