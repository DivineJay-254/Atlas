import React from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  ArrowUpRight,
  Lock,
  Unlock,
} from 'lucide-react';
import type { VoiceEngineState } from '../hooks/useVoiceEngine';

interface PipMiniHudProps {
  status: 'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING';
  osLabel: string;
  commanderTitle: 'Sir' | 'Madam';
  voice: VoiceEngineState;
  isAudioMuted: boolean;
  onToggleAudioMute: () => void;
  securityLocked: boolean;
  latestReply: string;
  inputDirective: string;
  onInputChange: (val: string) => void;
  onSendDirective: (text?: string) => void;
  onClosePip: () => void;
}

export const PipMiniHud: React.FC<PipMiniHudProps> = ({
  status,
  osLabel,
  commanderTitle,
  voice,
  isAudioMuted,
  onToggleAudioMute,
  securityLocked,
  latestReply,
  inputDirective,
  onInputChange,
  onSendDirective,
  onClosePip,
}) => {
  return (
    <div className="min-h-screen w-full bg-[#050714] text-slate-100 p-3 flex flex-col justify-between gap-2.5 select-none">
      {/* Top Mini Header */}
      <div className="flex items-center justify-between gap-2 border-b border-cyan-500/20 pb-2">
        <div className="flex items-center space-x-2 min-w-0">
          <span className="font-cyber text-xs font-bold tracking-wider text-cyan-300 truncate">
            ATLAS MINI
          </span>
          <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[9px] text-slate-300 truncate">
            {osLabel}
          </span>
        </div>

        <div className="flex items-center space-x-1 shrink-0">
          <span
            className={`p-1 rounded border ${
              securityLocked
                ? 'bg-amber-950/60 border-amber-400/40 text-amber-300'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
            title={securityLocked ? 'PIN Lock Armed' : 'Unlocked'}
          >
            {securityLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
          </span>
          <button
            onClick={onToggleAudioMute}
            className={`p-1 rounded border cursor-pointer ${
              isAudioMuted
                ? 'bg-red-950/40 border-red-500/30 text-red-400'
                : 'bg-slate-900 border-cyan-500/30 text-cyan-300'
            }`}
            title={isAudioMuted ? 'Unmute Voice Output' : 'Mute Voice Output'}
          >
            {isAudioMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
          </button>
          <button
            onClick={onClosePip}
            className="px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[9px] flex items-center space-x-0.5 cursor-pointer"
            title="Return to Floating HUD"
          >
            <ArrowUpRight className="w-3 h-3" />
            <span>Dock</span>
          </button>
        </div>
      </div>

      {/* Orb + Waveform + Status */}
      <div className="flex items-center gap-3 bg-slate-900/55 border border-cyan-500/20 rounded-2xl p-2.5">
        <button
          onClick={voice.toggleMic}
          className={`relative w-12 h-12 rounded-full shrink-0 cursor-pointer transition-all ${
            voice.isMicActive
              ? 'border-2 border-cyan-400 glow-cyan-sm'
              : 'border border-slate-700'
          }`}
          title={voice.isMicActive ? 'Mute microphone' : 'Arm wake-word mic'}
        >
          <span className="absolute inset-0 overflow-hidden rounded-full bg-slate-950">
            <img
              src="/assets/atlas/atlas-face.jpg"
              alt="Atlas"
              className="w-full h-full object-cover object-[50%_30%] scale-125"
            />
          </span>
          <span className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center w-4 h-4 rounded-full bg-slate-950 border border-cyan-500/40 text-cyan-300">
            {voice.isMicActive ? <Mic className="w-2.5 h-2.5" /> : <MicOff className="w-2.5 h-2.5 text-slate-400" />}
          </span>
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between text-[10px] font-mono mb-1">
            <span className="text-cyan-300 font-semibold">
              {status === 'SPEAKING'
                ? 'SPEAKING'
                : status === 'COMPUTING'
                ? 'COMPUTING'
                : voice.isMicActive
                ? voice.isAwakeWindow
                  ? 'AWAKE'
                  : 'WAKE: ATLAS'
                : 'STANDBY'}
            </span>
            <span className="text-slate-400">{commanderTitle}</span>
          </div>

          <div className="flex items-end gap-0.5 h-5">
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
                style={{ height: `${Math.max(18, val)}%` }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Response / Interim Transcript */}
      <div className="flex-1 bg-slate-900/45 border border-slate-800 rounded-xl px-2.5 py-2 overflow-y-auto">
        <p className="text-[11px] text-slate-200 leading-snug line-clamp-3">
          {voice.interimTranscript ? `"${voice.interimTranscript}"` : latestReply}
        </p>
      </div>

      {/* Quick Command Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSendDirective();
        }}
        className="flex items-center gap-1.5"
      >
        <input
          type="text"
          value={inputDirective}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder='Command Atlas...'
          className="flex-1 bg-slate-950 border border-cyan-500/30 rounded-xl px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          disabled={!inputDirective.trim() || status === 'COMPUTING'}
          className="p-2 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 rounded-xl cursor-pointer"
          title="Send"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
