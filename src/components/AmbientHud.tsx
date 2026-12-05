import React from 'react';
import {
  Mic,
  MicOff,
  Radio,
  Send,
  Sparkles,
  Maximize2,
  Cpu,
  Shield,
  Zap,
  ArrowRight,
  X,
} from 'lucide-react';
import { PredictiveIntent, SubAgentStatus } from '../types';
import { VoiceEngineState } from '../hooks/useVoiceEngine';

interface AmbientHudProps {
  status: 'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING';
  commanderTitle: 'Sir' | 'Madam';
  voice: VoiceEngineState;
  subAgents: SubAgentStatus;
  anticipatedIntent: PredictiveIntent | null;
  onProceedIntent: (intent: PredictiveIntent) => void;
  onDismissIntent: (id: string) => void;
  inputDirective: string;
  onInputChange: (val: string) => void;
  onSendDirective: (text?: string) => void;
  latestReply: string;
  bridgeConnected: boolean;
  onExpandFull: () => void;
}

export const AmbientHud: React.FC<AmbientHudProps> = ({
  status,
  commanderTitle,
  voice,
  subAgents,
  anticipatedIntent,
  onProceedIntent,
  onDismissIntent,
  inputDirective,
  onInputChange,
  onSendDirective,
  latestReply,
  bridgeConnected,
  onExpandFull,
}) => {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 relative">
      {/* Subtle Ambient Aura */}
      <div
        className={`w-72 h-72 rounded-full blur-3xl opacity-20 pointer-events-none absolute transition-all duration-700 ${
          status === 'SPEAKING'
            ? 'bg-cyan-400 scale-125 opacity-35'
            : status === 'COMPUTING'
            ? 'bg-amber-400 animate-pulse'
            : voice.isMicActive
            ? 'bg-emerald-400 opacity-30'
            : 'bg-cyan-600'
        }`}
      />

      {/* Minimalist Floating Ambient Card */}
      <div className="w-full max-w-2xl bg-slate-950/75 border border-cyan-500/30 rounded-3xl backdrop-blur-xl p-6 shadow-2xl glow-cyan relative z-10 flex flex-col items-center space-y-5">
        {/* Top Micro Status Strip */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
          <div className="flex items-center space-x-2 font-mono text-[11px]">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="text-cyan-300 font-semibold tracking-wider">ATLAS AMBIENT ORB</span>
            <span className="text-slate-500">·</span>
            <span className={bridgeConnected ? 'text-emerald-400' : 'text-slate-400'}>
              {bridgeConnected ? 'BRIDGE :8765' : 'CLOUD CORE'}
            </span>
          </div>

          <button
            onClick={onExpandFull}
            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/30 rounded-lg font-mono text-[11px] flex items-center space-x-1.5 cursor-pointer transition-colors"
            title="Expand to full workstation command center"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Full HUD</span>
          </button>
        </div>

        {/* Floating Holographic Orb + Live Voice Waveform */}
        <div className="flex flex-col items-center space-y-4 w-full">
          <div className="relative w-36 h-36 flex items-center justify-center">
            <div
              className={`absolute inset-0 rounded-full border-2 border-dashed border-cyan-500/35 ${
                status === 'COMPUTING'
                  ? 'animate-spin border-amber-400/60'
                  : 'animate-[spin_18s_linear_infinite]'
              }`}
            />
            <div
              className="absolute inset-2.5 rounded-full border border-cyan-400/40 transition-transform duration-150"
              style={{
                transform: voice.isMicActive ? `scale(${1 + voice.audioLevel * 0.003})` : undefined,
              }}
            />
            <button
              onClick={voice.toggleMic}
              className={`relative z-10 w-20 h-20 rounded-full flex flex-col items-center justify-center transition-all cursor-pointer ${
                voice.isMicActive
                  ? 'bg-cyan-500/20 border-2 border-cyan-400 glow-cyan text-cyan-200'
                  : 'bg-slate-900/90 border border-cyan-500/35 text-slate-300 hover:border-cyan-400'
              }`}
              title={voice.isMicActive ? 'Stop voice capture' : 'Tap to speak'}
            >
              {voice.isMicActive ? (
                <Mic className="w-6 h-6 text-cyan-300 animate-pulse" />
              ) : (
                <MicOff className="w-6 h-6 text-slate-400" />
              )}
              <span className="font-mono text-[9px] uppercase tracking-wider mt-1">
                {voice.isMicActive
                  ? voice.alwaysOnWakeWord
                    ? voice.isAwakeWindow
                      ? 'Awake'
                      : 'Wake'
                    : 'Live'
                  : status}
              </span>
            </button>
          </div>

          {/* Live Voice Waveform */}
          <div className="flex items-end justify-center gap-1 h-9 px-4">
            {voice.waveformBars.map((val, idx) => (
              <div
                key={idx}
                className={`w-1.5 rounded-full transition-all duration-75 ${
                  status === 'COMPUTING'
                    ? 'bg-amber-400/80'
                    : voice.isMicActive || status === 'SPEAKING'
                    ? 'bg-cyan-400'
                    : 'bg-cyan-500/35'
                }`}
                style={{ height: `${Math.max(14, val)}%` }}
              />
            ))}
          </div>

          {/* Wake Word + Sub-Agent Status Strip */}
          <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2 font-mono text-[10px]">
            <button
              onClick={voice.toggleAlwaysOnWakeWord}
              className={`px-2 py-1 rounded-md border flex items-center space-x-1 cursor-pointer transition-colors ${
                voice.alwaysOnWakeWord
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-cyan-300'
              }`}
            >
              <Radio className={`w-3 h-3 ${voice.alwaysOnWakeWord ? 'animate-pulse' : ''}`} />
              <span>Wake (&apos;Atlas&apos;)</span>
            </button>

            <div className="flex items-center space-x-2">
              <span
                className={`flex items-center space-x-1 px-2 py-0.5 rounded border ${
                  subAgents.orchestrator === 'active'
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                <Cpu className="w-3 h-3" />
                <span>Orchestrator</span>
              </span>
              <span
                className={`flex items-center space-x-1 px-2 py-0.5 rounded border ${
                  subAgents.sentinel === 'alert'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : subAgents.sentinel === 'active'
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                <Shield className="w-3 h-3" />
                <span>Sentinel</span>
              </span>
              <span
                className={`flex items-center space-x-1 px-2 py-0.5 rounded border ${
                  subAgents.executor === 'active'
                    ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>Executor</span>
              </span>
            </div>
          </div>
        </div>

        {/* Anticipated Action Pill inside Ambient Mode */}
        {anticipatedIntent && (
          <div className="w-full flex items-center justify-between gap-2 bg-cyan-950/40 border border-cyan-400/40 rounded-xl px-3.5 py-2 text-xs">
            <div className="flex items-center space-x-2 min-w-0">
              <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
              <div className="min-w-0">
                <span className="font-mono text-[10px] uppercase text-cyan-400 block">
                  Anticipated Action · {Math.round(anticipatedIntent.confidence * 100)}%
                </span>
                <p className="text-slate-100 truncate font-medium">{anticipatedIntent.headline}</p>
              </div>
            </div>
            <div className="flex items-center space-x-1.5 shrink-0">
              <button
                onClick={() => onProceedIntent(anticipatedIntent)}
                className="px-2.5 py-1 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-[11px] font-bold rounded-lg flex items-center space-x-1 cursor-pointer"
              >
                <span>Proceed</span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                onClick={() => onDismissIntent(anticipatedIntent.id)}
                className="p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                title="Dismiss prediction"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Latest Spoken / Tactical Response Ticker */}
        <div className="w-full bg-slate-900/50 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-300 font-sans">
          <span className="font-mono text-[10px] uppercase text-cyan-400 block mb-0.5">
            {voice.interimTranscript ? 'Listening...' : `Atlas (${commanderTitle})`}
          </span>
          <p className="line-clamp-2 leading-relaxed">
            {voice.interimTranscript ? `"${voice.interimTranscript}"` : latestReply}
          </p>
        </div>

        {/* Instant Directive Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSendDirective();
          }}
          className="w-full flex items-center space-x-2"
        >
          <input
            type="text"
            value={inputDirective}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder='Instant directive (or say "Atlas..." / "Proceed")...'
            className="flex-1 bg-slate-900/90 border border-cyan-500/35 rounded-xl px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={!inputDirective.trim() || status === 'COMPUTING'}
            className="p-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-slate-950 rounded-xl cursor-pointer transition-colors"
            title="Transmit directive"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
