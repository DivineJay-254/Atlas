import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Send,
  Shield,
  Terminal,
  Layers,
  Volume2,
  VolumeX,
  Sparkles,
  Command,
  Clock,
  Eye,
  EyeOff,
  Brain,
  Upload,
  Monitor,
  AlertTriangle,
  X,
  Mail,
  CheckCircle,
  PlugZap,
  Minimize2,
  Maximize2,
  ArrowRight,
  Cpu,
  Zap,
} from 'lucide-react';
import { ArcCore } from './components/ArcCore';
import { TelemetryPanel } from './components/TelemetryPanel';
import { WeatherWidget } from './components/WeatherWidget';
import { DirectivesFeed } from './components/DirectivesFeed';
import { TerminalDrawer } from './components/TerminalDrawer';
import { CodebaseModal } from './components/CodebaseModal';
import { MemoryModal } from './components/MemoryModal';
import { AmbientHud } from './components/AmbientHud';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { safeFetchJson } from './utils/safeFetchJson';
import {
  AgentBridgeStatus,
  MemoryPreferences,
  MemoryState,
  Message,
  PendingEmailDraft,
  PredictiveIntent,
  ProactiveAlert,
  SubAgentStatus,
  SystemSpecs,
  WeatherData,
} from './types';

export default function App() {
  const [commanderTitle, setCommanderTitle] = useState<'Sir' | 'Madam'>('Sir');
  const [voicePitchHz, setVoicePitchHz] = useState<number>(128);
  const [status, setStatus] = useState<'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING'>('IDLE');
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [isAmbientMode, setIsAmbientMode] = useState(false);
  const [isExecutingTools, setIsExecutingTools] = useState(false);

  const [inputDirective, setInputDirective] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'init-1',
      role: 'assistant',
      content:
        'Atlas online, sir. Real-time telemetry, predictive intent engine, self-healing skill synthesizer, and full-duplex voice control are armed.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      commanderTitle: 'Sir',
      modelUsed: 'gemini-4-hydrogen',
    },
  ]);

  const [systemSpecs, setSystemSpecs] = useState<SystemSpecs | null>(null);
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [isLoadingSpecs, setIsLoadingSpecs] = useState(false);
  const [isLoadingWeather, setIsLoadingWeather] = useState(false);
  const [deviceCoords, setDeviceCoords] = useState<{ lat?: number; lon?: number }>({});

  const [memoryState, setMemoryState] = useState<MemoryState | null>(null);
  const [thresholds, setThresholds] = useState<MemoryPreferences['watchThresholds']>({
    cpu: 85,
    memory: 85,
    battery: 20,
  });

  const [activeAlert, setActiveAlert] = useState<ProactiveAlert | null>(null);
  const [pendingDrafts, setPendingDrafts] = useState<PendingEmailDraft[]>([]);
  const [anticipatedIntent, setAnticipatedIntent] = useState<PredictiveIntent | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<AgentBridgeStatus>({
    connected: false,
    url: 'http://localhost:8765',
    lastChecked: '',
  });

  // Screen Vision State
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [autoVisionWatch, setAutoVisionWatch] = useState(false);
  const [latestSnapshotPreview, setLatestSnapshotPreview] = useState<string | null>(null);
  const [visionStatusNote, setVisionStatusNote] = useState<string>('');
  const [isAnalyzingVision, setIsAnalyzingVision] = useState(false);

  // Modals
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isCodebaseOpen, setIsCodebaseOpen] = useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);

  const [currentTime, setCurrentTime] = useState<string>('');

  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isAudioMutedRef = useRef(isAudioMuted);
  isAudioMutedRef.current = isAudioMuted;

  // Real-time clock
  useEffect(() => {
    const updateTime = () => {
      setCurrentTime(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Full-duplex Barge-In Interruption
  const handleBargeIn = useCallback(() => {
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current.currentTime = 0;
      currentAudioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingAudioId(null);
    setStatus('LISTENING');
  }, []);

  const fallbackWebSpeech = useCallback(
    (text: string) => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const cleanText = text.replace(/[*#`_]/g, '').slice(0, 320);
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.rate = 1.05;
        utterance.pitch = commanderTitle === 'Madam' ? 1.05 : 0.9;

        utterance.onend = () => {
          setPlayingAudioId(null);
          setStatus('IDLE');
        };
        utterance.onerror = () => {
          setPlayingAudioId(null);
          setStatus('IDLE');
        };

        window.speechSynthesis.speak(utterance);
      } else {
        setPlayingAudioId(null);
        setStatus('IDLE');
      }
    },
    [commanderTitle]
  );

  const playSpeech = useCallback(
    async (msgId: string, text: string) => {
      if (isAudioMutedRef.current) return;

      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
        currentAudioRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }

      setPlayingAudioId(msgId);
      setStatus('SPEAKING');

      try {
        const res = await fetch('/api/tts/elevenlabs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && contentType.includes('audio')) {
          const audioBlob = await res.blob();
          const audioUrl = URL.createObjectURL(audioBlob);
          const audio = new Audio(audioUrl);
          currentAudioRef.current = audio;

          audio.onended = () => {
            setPlayingAudioId(null);
            setStatus('IDLE');
            URL.revokeObjectURL(audioUrl);
          };

          audio.onerror = () => {
            fallbackWebSpeech(text);
          };

          await audio.play();
          return;
        }
      } catch {
        // Fallback to browser TTS
      }

      fallbackWebSpeech(text);
    },
    [fallbackWebSpeech]
  );

  const fetchMemory = useCallback(async () => {
    const res = await safeFetchJson<MemoryState>('/api/memory');
    if (res.ok && res.data) {
      setMemoryState(res.data);
      if (res.data.preferences?.commanderTitle) {
        setCommanderTitle(res.data.preferences.commanderTitle);
      }
      if (res.data.preferences?.watchThresholds) {
        setThresholds(res.data.preferences.watchThresholds);
      }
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

  // Probe both server-side bridge and browser-local localhost:8765 bridge safely
  const checkLocalAgentBridge = useCallback(async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const localRes = await safeFetchJson<any>('http://localhost:8765/health', {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (localRes.ok && localRes.data) {
        setBridgeStatus({
          connected: true,
          url: 'http://localhost:8765',
          platform: localRes.data?.platform || 'Windows',
          capabilities: localRes.data?.capabilities || [],
          lastChecked: new Date().toLocaleTimeString(),
        });
        return;
      }
    } catch {
      // Fall back to server check
    }

    const res = await safeFetchJson<AgentBridgeStatus>('/api/agent/status');
    if (res.ok && res.data) {
      setBridgeStatus(res.data);
    } else {
      setBridgeStatus((prev) => ({
        ...prev,
        connected: false,
        lastChecked: new Date().toLocaleTimeString(),
      }));
    }
  }, []);

  const fetchTelemetry = useCallback(async (quiet = false) => {
    if (!quiet) setIsLoadingSpecs(true);
    try {
      const res = await safeFetchJson<{ status: string; specs: SystemSpecs }>('/api/telemetry/live');
      if (res.ok && res.data?.status === 'success' && res.data.specs) {
        setSystemSpecs(res.data.specs);
      } else if (!quiet && res.error) {
        console.warn('Telemetry fetch error:', res.error);
      }
    } finally {
      if (!quiet) setIsLoadingSpecs(false);
    }
  }, []);

  const fetchWeather = useCallback(async (coords?: { lat?: number; lon?: number }) => {
    setIsLoadingWeather(true);
    try {
      const q = coords?.lat && coords?.lon ? `?lat=${coords.lat}&lon=${coords.lon}` : '';
      const res = await safeFetchJson<WeatherData & { error?: string }>(`/api/weather${q}`);
      if (res.ok && res.data && !res.data.error) {
        setWeatherData(res.data);
      }
    } finally {
      setIsLoadingWeather(false);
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
        () => {
          fetchWeather();
        },
        { timeout: 4000 }
      );
    } else {
      fetchWeather();
    }

    fetchMemory();
    fetchTelemetry();
    fetchPendingDrafts();
    fetchPredictiveIntent();
    checkLocalAgentBridge();

    const telemetryInterval = setInterval(() => {
      fetchTelemetry(true);
    }, 5000);

    const predictiveInterval = setInterval(() => {
      fetchPredictiveIntent();
    }, 30_000);

    const bridgeInterval = setInterval(() => {
      checkLocalAgentBridge();
    }, 15_000);

    const evtSource = new EventSource('/api/alerts/stream');
    evtSource.onmessage = (event) => {
      try {
        const alert: ProactiveAlert = JSON.parse(event.data);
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

    return () => {
      clearInterval(telemetryInterval);
      clearInterval(predictiveInterval);
      clearInterval(bridgeInterval);
      evtSource.close();
    };
  }, [
    fetchMemory,
    fetchTelemetry,
    fetchWeather,
    fetchPendingDrafts,
    fetchPredictiveIntent,
    checkLocalAgentBridge,
    playSpeech,
    commanderTitle,
  ]);

  const handleCommanderTitleChange = useCallback(async (nextTitle: 'Sir' | 'Madam') => {
    setCommanderTitle(nextTitle);
    await safeFetchJson('/api/memory/preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commanderTitle: nextTitle }),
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

  const handleTestAlert = async () => {
    await safeFetchJson('/api/alerts/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'cpu' }),
    });
  };

  // Email Confirmation Gate Handlers
  const handleAuthorizeEmail = async (draft: PendingEmailDraft) => {
    const res = await safeFetchJson<any>('/api/email/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId: draft.id }),
    });

    if (bridgeStatus.connected) {
      fetch(`${bridgeStatus.url}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toolName: 'email_assistant',
          args: {
            action: 'send',
            to: draft.to,
            subject: draft.subject,
            body: draft.body,
            confirmed: true,
          },
        }),
      }).catch(() => {});
    }

    await fetchPendingDrafts();
    await fetchPredictiveIntent();

    const msg: Message = {
      id: `mail-ok-${Date.now()}`,
      role: 'assistant',
      content:
        res.data?.message || `Email to ${draft.to} authorized and dispatched, ${commanderTitle}.`,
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
      setVisionStatusNote('Display capture blocked by browser policy — use Upload Frame.');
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
      stream.getVideoTracks()[0].onended = () => {
        stopScreenShare();
      };
      setIsScreenSharing(true);
      setVisionStatusNote('Live screen vision feed active.');
      setTimeout(() => captureFrameFromVideo(), 400);
    } catch {
      setVisionStatusNote('Screen share cancelled or restricted — you can upload a frame instead.');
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
          if (!autoMode) {
            setVisionStatusNote(res.error || 'Vision analysis failed.');
          }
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
      if (frame) {
        analyzeScreenFrame(frame, true);
      }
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
        setVisionStatusNote(`Uploaded frame "${file.name}" — running Gemini Vision...`);
        analyzeScreenFrame(result, false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Relay queued desktop tool calls to browser-local localhost:8765 bridge when connected
  const relayToolCallsToLocalBridge = useCallback(
    async (toolCalls: any[]) => {
      if (!bridgeStatus.connected || !Array.isArray(toolCalls)) return;
      const bridgeTools = new Set([
        'browser_control',
        'play_youtube_music',
        'media_control',
        'os_control',
        'run_protocol',
        'skill_synthesizer',
        'click_screen_coordinates',
        'type_text',
        'focus_window',
        'get_active_windows',
        'open_application',
      ]);

      for (const tc of toolCalls) {
        if (bridgeTools.has(tc.name) && tc.result?.action_id) {
          fetch(`${bridgeStatus.url}/execute`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ toolName: tc.name, args: tc.args || {} }),
          }).catch(() => {});
        }
      }
    },
    [bridgeStatus]
  );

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

    // Voice shortcut for Email Safety Gate confirmation/cancellation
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

    // Voice confirmation for Predictive Intent ("Proceed")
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
    setIsExecutingTools(true);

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
        relayToolCallsToLocalBridge(data.toolCalls);
        for (const tc of data.toolCalls) {
          if (tc.name === 'get_system_specs' && tc.result?.cpu) {
            setSystemSpecs(tc.result);
          } else if (tc.name === 'get_weather' && tc.result?.temp !== undefined) {
            setWeatherData(tc.result);
          } else if (tc.name === 'email_assistant') {
            fetchPendingDrafts();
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
          `Subsystem alert: Exception occurred during directive execution, ${commanderTitle}.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        commanderTitle,
        isProactiveAlert: true,
      };
      setMessages((prev) => [...prev, errMsg]);
      setStatus('IDLE');
    } finally {
      setIsExecutingTools(false);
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

  // Compute Active Sub-Agent Status (Orchestrator / Sentinel / Executor)
  const subAgents: SubAgentStatus = useMemo(() => {
    const sentinelAlert = Boolean(activeAlert || isAnalyzingVision);
    return {
      orchestrator: status === 'COMPUTING' || status === 'SPEAKING' || Boolean(anticipatedIntent) ? 'active' : 'standby',
      sentinel: sentinelAlert ? 'alert' : isScreenSharing || systemSpecs ? 'active' : 'standby',
      executor: isExecutingTools || bridgeStatus.connected ? 'active' : 'standby',
    };
  }, [status, anticipatedIntent, activeAlert, isAnalyzingVision, isScreenSharing, systemSpecs, isExecutingTools, bridgeStatus.connected]);

  const latestAssistantReply = useMemo(() => {
    const last = [...messages].reverse().find((m) => m.role === 'assistant');
    return last?.content || 'Standing by.';
  }, [messages]);

  return (
    <div className="min-h-screen bg-[#050714] text-slate-100 flex flex-col cyber-grid relative overflow-x-hidden">
      <video ref={screenVideoRef} className="hidden" muted playsInline />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleUploadScreenshot}
        className="hidden"
      />

      <div className="fixed inset-0 pointer-events-none scanline opacity-60 z-30" />

      {/* Top Holographic Navigation Bar */}
      <header className="sticky top-0 z-40 bg-slate-950/80 border-b border-cyan-500/20 backdrop-blur-md px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-400/40 flex items-center justify-center glow-cyan-sm">
              <Shield className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="font-cyber text-xl font-bold tracking-wider text-slate-100 text-glow-cyan">
                  ATLAS COMMAND CENTER
                </h1>
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 rounded">
                  v2.5 CO-PILOT
                </span>
              </div>
              <p className="font-mono text-[10px] text-slate-400 hidden sm:block">
                Predictive Intent · Self-Healing Skill Synthesizer · Ambient Orb · Local Bridge
              </p>
            </div>
          </div>

          {/* Sub-Agent & Bridge Indicators */}
          <div className="hidden xl:flex items-center space-x-2 font-mono text-xs">
            <div className="flex items-center space-x-1 bg-slate-900/70 px-2.5 py-1 rounded-lg border border-slate-800 text-[10px]">
              <span
                className={`flex items-center space-x-1 px-1.5 py-0.5 rounded ${
                  subAgents.orchestrator === 'active' ? 'text-cyan-300 bg-cyan-500/15' : 'text-slate-400'
                }`}
                title="Orchestrator Sub-Agent (Reasoning & Predictive Intent)"
              >
                <Cpu className="w-3 h-3" />
                <span>ORCH</span>
              </span>
              <span
                className={`flex items-center space-x-1 px-1.5 py-0.5 rounded ${
                  subAgents.sentinel === 'alert'
                    ? 'text-amber-300 bg-amber-500/20'
                    : subAgents.sentinel === 'active'
                    ? 'text-emerald-300 bg-emerald-500/15'
                    : 'text-slate-400'
                }`}
                title="Sentinel Sub-Agent (Proactive Watcher & Screen Vision)"
              >
                <Shield className="w-3 h-3" />
                <span>SENT</span>
              </span>
              <span
                className={`flex items-center space-x-1 px-1.5 py-0.5 rounded ${
                  subAgents.executor === 'active' ? 'text-purple-300 bg-purple-500/15' : 'text-slate-400'
                }`}
                title="Executor Sub-Agent (Desktop Bridge & Skill Synthesizer)"
              >
                <Zap className="w-3 h-3" />
                <span>EXEC</span>
              </span>
            </div>

            <button
              onClick={checkLocalAgentBridge}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                bridgeStatus.connected
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:border-cyan-500/40'
              }`}
              title={`Local Windows Agent Bridge (${bridgeStatus.url}) — click to re-ping`}
            >
              <PlugZap className={`w-3.5 h-3.5 ${bridgeStatus.connected ? 'text-emerald-400' : 'text-slate-400'}`} />
              <span className="font-semibold">
                {bridgeStatus.connected ? 'LINKED (8765)' : 'CLOUD QUEUE'}
              </span>
            </button>

            <div className="flex items-center space-x-1.5 bg-slate-900/60 px-2.5 py-1.5 rounded-lg border border-slate-800">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-200">{currentTime || '00:00:00'}</span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Compact / Ambient Orb Toggle */}
            <button
              onClick={() => setIsAmbientMode(!isAmbientMode)}
              className={`px-2.5 py-1.5 rounded-lg border font-mono text-xs flex items-center space-x-1.5 transition-colors cursor-pointer ${
                isAmbientMode
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200 glow-cyan-sm'
                  : 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border-cyan-500/30'
              }`}
              title="Toggle Compact Ambient Orb HUD Mode"
            >
              {isAmbientMode ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{isAmbientMode ? 'Full HUD' : 'Ambient Orb'}</span>
            </button>

            <button
              onClick={() => {
                const next = !isAudioMuted;
                setIsAudioMuted(next);
                if (next) handleBargeIn();
              }}
              className={`p-2 rounded-lg border transition-all cursor-pointer ${
                isAudioMuted
                  ? 'bg-red-950/40 border-red-500/30 text-red-400'
                  : 'bg-slate-900 border-cyan-500/30 text-cyan-300 hover:border-cyan-400'
              }`}
              title={isAudioMuted ? 'Neural Audio Muted' : 'Neural Audio Active'}
            >
              {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              onClick={toggleScreenShare}
              className={`px-2.5 py-1.5 rounded-lg border font-mono text-xs flex items-center space-x-1.5 transition-colors cursor-pointer ${
                isScreenSharing
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border-cyan-500/30'
              }`}
              title="Toggle Live Screen Vision Stream"
            >
              {isScreenSharing ? <Eye className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{isScreenSharing ? 'Vision Live' : 'Vision'}</span>
            </button>

            <button
              onClick={() => setIsMemoryOpen(true)}
              className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/30 rounded-lg font-mono text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
              title="Inspect Persistent Long-Term Memory"
            >
              <Brain className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Memory</span>
            </button>

            <button
              onClick={() => setIsTerminalOpen(true)}
              className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/30 rounded-lg font-mono text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Shell</span>
            </button>

            <button
              onClick={() => setIsCodebaseOpen(true)}
              className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-mono text-xs font-semibold rounded-lg flex items-center space-x-1.5 transition-colors cursor-pointer glow-cyan-sm"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Python Codebase</span>
            </button>
          </div>
        </div>
      </header>

      {/* Ambient Compact HUD Mode OR Full Workstation Dashboard */}
      {isAmbientMode ? (
        <AmbientHud
          status={status}
          commanderTitle={commanderTitle}
          voice={voice}
          subAgents={subAgents}
          anticipatedIntent={anticipatedIntent}
          onProceedIntent={handleProceedIntent}
          onDismissIntent={dismissPredictiveIntent}
          inputDirective={inputDirective}
          onInputChange={setInputDirective}
          onSendDirective={handleSendDirective}
          latestReply={latestAssistantReply}
          bridgeConnected={bridgeStatus.connected}
          onExpandFull={() => setIsAmbientMode(false)}
        />
      ) : (
        <main className="max-w-7xl mx-auto w-full p-4 md:p-6 flex-1 flex flex-col gap-5">
          {/* Anticipated Action Pill (Predictive Intent & Briefing Engine) */}
          {anticipatedIntent && (
            <div className="rounded-xl px-4 py-2.5 border border-cyan-400/40 bg-cyan-950/35 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 glow-cyan-sm">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300 flex items-center space-x-1 shrink-0">
                  <Sparkles className="w-3 h-3" />
                  <span>Anticipated Action</span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {anticipatedIntent.headline}{' '}
                    <span className="font-mono text-[10px] text-cyan-300 ml-1">
                      ({Math.round(anticipatedIntent.confidence * 100)}% · {anticipatedIntent.timeContext})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate">{anticipatedIntent.rationale}</p>
                </div>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <button
                  onClick={() => handleProceedIntent(anticipatedIntent)}
                  className="px-3 py-1 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-xs font-bold rounded-lg flex items-center space-x-1 cursor-pointer transition-colors"
                  title='Approve predicted workflow (or say "Proceed")'
                >
                  <span>Proceed</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => dismissPredictiveIntent(anticipatedIntent.id)}
                  className="p-1 text-slate-400 hover:text-slate-200 rounded cursor-pointer"
                  title="Dismiss anticipated action"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Email Confirmation Safety Gate Banner */}
          {pendingDrafts.map((draft) => (
            <div
              key={draft.id}
              className="rounded-xl px-4 py-3 border border-amber-400/60 bg-amber-950/60 text-amber-100 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 glow-amber"
            >
              <div className="flex items-start space-x-3">
                <Mail className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-mono text-xs font-bold uppercase tracking-wider text-amber-300">
                    Email Authorization Gate · Say &quot;Confirm send&quot; or Click Authorize
                  </div>
                  <div className="text-xs font-mono">
                    To: <span className="text-white font-semibold">{draft.to}</span> · Subject:{' '}
                    <span className="text-white font-semibold">{draft.subject}</span>
                  </div>
                  <p className="text-xs text-amber-100/80 line-clamp-2">{draft.body}</p>
                </div>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <button
                  onClick={() => handleAuthorizeEmail(draft)}
                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold rounded-lg flex items-center space-x-1 cursor-pointer"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Authorize &amp; Send</span>
                </button>
                <button
                  onClick={() => handleCancelEmail(draft.id)}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-red-950/60 text-red-300 border border-red-500/30 font-mono text-xs rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ))}

          {/* Proactive Alert HUD Banner */}
          {activeAlert && (
            <div
              className={`rounded-xl px-4 py-3 border backdrop-blur-md flex items-center justify-between gap-3 ${
                activeAlert.severity === 'critical'
                  ? 'bg-red-950/60 border-red-500/50 text-red-100 glow-red'
                  : 'bg-amber-950/60 border-amber-500/50 text-amber-100 glow-amber'
              }`}
            >
              <div className="flex items-center space-x-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 animate-pulse" />
                <div>
                  <div className="font-mono text-xs font-bold uppercase tracking-wider">
                    {activeAlert.title} · {activeAlert.timestamp}
                  </div>
                  <p className="text-xs opacity-90">{activeAlert.message}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveAlert(null)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer shrink-0"
                title="Dismiss alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Top Operational Telemetry Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <ArcCore
              status={status}
              commanderTitle={commanderTitle}
              onCommanderTitleChange={handleCommanderTitleChange}
              onBargeIn={handleBargeIn}
              voicePitchHz={voicePitchHz}
              voice={voice}
            />

            <TelemetryPanel
              specs={systemSpecs}
              isLoading={isLoadingSpecs}
              onRefresh={() => fetchTelemetry(false)}
              thresholds={thresholds}
              onUpdateThresholds={handleUpdateThresholds}
              onTestAlert={handleTestAlert}
            />

            <WeatherWidget
              weather={weatherData}
              isLoading={isLoadingWeather}
              onRefresh={() => fetchWeather(deviceCoords)}
            />
          </div>

          {/* Tactical Directive Console & Message Feed */}
          <div className="flex-1 bg-slate-900/40 border border-cyan-500/20 rounded-2xl p-4 md:p-6 backdrop-blur-md flex flex-col justify-between min-h-[460px]">
            <div className="border-b border-cyan-500/10 pb-3 mb-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <Command className="w-4 h-4 text-cyan-400" />
                  <h2 className="font-mono text-xs uppercase tracking-wider text-cyan-300 font-semibold">
                    Autonomous Directives &amp; Multi-Step Subsystems Log
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  <button
                    onClick={() => {
                      const frame = isScreenSharing ? captureFrameFromVideo() : latestSnapshotPreview;
                      if (frame) {
                        analyzeScreenFrame(frame, false);
                      } else {
                        toggleScreenShare();
                      }
                    }}
                    disabled={isAnalyzingVision}
                    className="px-2.5 py-1 bg-cyan-950/60 hover:bg-cyan-900/70 text-cyan-200 border border-cyan-500/40 rounded-lg flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isAnalyzingVision ? 'Analyzing...' : 'Analyze Screen'}</span>
                  </button>

                  {isScreenSharing && (
                    <button
                      onClick={() => setAutoVisionWatch(!autoVisionWatch)}
                      className={`px-2.5 py-1 rounded-lg border flex items-center space-x-1 cursor-pointer ${
                        autoVisionWatch
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                          : 'bg-slate-950/70 border-slate-700 text-slate-400 hover:text-cyan-200'
                      }`}
                    >
                      {autoVisionWatch ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>Auto-Watch</span>
                    </button>
                  )}

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 bg-slate-950/70 hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg flex items-center space-x-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Frame</span>
                  </button>
                </div>
              </div>

              {(visionStatusNote || latestSnapshotPreview) && (
                <div className="flex items-center justify-between bg-slate-950/60 border border-cyan-500/20 rounded-lg px-3 py-1.5 text-[11px] font-mono">
                  <span className="text-cyan-300 truncate">
                    {visionStatusNote || 'Screen frame buffered for multimodal inspection.'}
                  </span>
                  {latestSnapshotPreview && (
                    <button
                      onClick={() => setLatestSnapshotPreview(null)}
                      className="text-slate-400 hover:text-red-400 ml-2 cursor-pointer shrink-0"
                    >
                      Clear Frame
                    </button>
                  )}
                </div>
              )}

              {/* Quick Protocol & Subsystem Triggers */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => handleSendDirective('Run predictive_engine for a proactive tactical briefing')}
                  className="px-2.5 py-1 bg-cyan-950/50 hover:bg-cyan-900/60 text-cyan-200 border border-cyan-500/40 rounded-lg text-xs font-mono transition-colors cursor-pointer"
                >
                  Predictive Briefing
                </button>
                <button
                  onClick={() => handleSendDirective('Activate Work Protocol')}
                  className="px-2.5 py-1 bg-purple-950/50 hover:bg-purple-900/60 text-purple-200 border border-purple-500/40 rounded-lg text-xs font-mono transition-colors cursor-pointer"
                >
                  Work Protocol
                </button>
                <button
                  onClick={() => handleSendDirective('Activate Standby Protocol')}
                  className="px-2.5 py-1 bg-slate-950/70 hover:bg-cyan-950/60 text-slate-300 hover:text-cyan-200 border border-slate-800 hover:border-cyan-500/40 rounded-lg text-xs font-mono transition-colors cursor-pointer"
                >
                  Standby Protocol
                </button>
                <button
                  onClick={() => handleSendDirective('Play lofi coding music on YouTube')}
                  className="px-2.5 py-1 bg-slate-950/70 hover:bg-emerald-950/60 text-slate-300 hover:text-emerald-200 border border-slate-800 hover:border-emerald-500/40 rounded-lg text-xs font-mono transition-colors cursor-pointer"
                >
                  Play YouTube Music
                </button>
                <button
                  onClick={() => handleSendDirective('Check my unread emails and summarize urgent messages')}
                  className="px-2.5 py-1 bg-slate-950/70 hover:bg-amber-950/60 text-slate-300 hover:text-amber-200 border border-slate-800 hover:border-amber-500/40 rounded-lg text-xs font-mono transition-colors cursor-pointer"
                >
                  Check Unread Emails
                </button>
                <button
                  onClick={() =>
                    handleSendDirective(
                      'Synthesize a reusable custom Python skill named workspace_uptime_summary to summarize workstation uptime and memory health, then list registered custom skills.'
                    )
                  }
                  className="px-2.5 py-1 bg-slate-950/70 hover:bg-emerald-950/60 text-slate-300 hover:text-emerald-200 border border-slate-800 hover:border-emerald-500/40 rounded-lg text-xs font-mono transition-colors cursor-pointer"
                >
                  Synthesize Skill
                </button>
              </div>
            </div>

            <DirectivesFeed
              messages={messages}
              onPlaySpeech={playSpeech}
              playingAudioId={playingAudioId}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendDirective();
              }}
              className="mt-4 pt-3 border-t border-cyan-500/10 flex items-center space-x-2"
            >
              <div className="relative flex-1">
                <input
                  type="text"
                  value={inputDirective}
                  onChange={(e) => setInputDirective(e.target.value)}
                  placeholder='Issue directive (e.g. "Activate Work Protocol", "Synthesize a custom skill...", or "Proceed")...'
                  className="w-full bg-slate-950/80 border border-cyan-500/30 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 font-sans transition-all"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 hidden sm:inline">
                  ENTER TO TRANSMIT
                </span>
              </div>

              <button
                type="submit"
                disabled={!inputDirective.trim() || status === 'COMPUTING'}
                className="p-3 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-slate-950 font-semibold rounded-xl flex items-center justify-center transition-all cursor-pointer glow-cyan-sm"
                title="Transmit directive"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
          </div>
        </main>
      )}

      <TerminalDrawer
        isOpen={isTerminalOpen}
        onClose={() => setIsTerminalOpen(false)}
        onRunCommand={handleRunTerminalDirectly}
      />

      <CodebaseModal isOpen={isCodebaseOpen} onClose={() => setIsCodebaseOpen(false)} />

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
          if (res.ok && res.data?.memory) {
            setMemoryState(res.data.memory);
          }
        }}
        onDeleteContext={async (id) => {
          const res = await safeFetchJson<{ memory: MemoryState }>(
            `/api/memory/context/${encodeURIComponent(id)}`,
            { method: 'DELETE' }
          );
          if (res.ok && res.data?.memory) {
            setMemoryState(res.data.memory);
          }
        }}
        onClearMemory={async () => {
          const res = await safeFetchJson<{ memory: MemoryState }>('/api/memory', {
            method: 'DELETE',
          });
          if (res.ok && res.data?.memory) {
            setMemoryState(res.data.memory);
          }
        }}
      />
    </div>
  );
}
