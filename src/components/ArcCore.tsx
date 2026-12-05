import React from 'react';
import { Mic, MicOff, Activity, Radio, Zap } from 'lucide-react';
import { VoiceEngineState } from '../hooks/useVoiceEngine';

interface ArcCoreProps {
  status: 'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING';
  commanderTitle: 'Sir' | 'Madam';
  onCommanderTitleChange: (title: 'Sir' | 'Madam') => void;
  onBargeIn: () => void;
  voicePitchHz: number;
  voice: VoiceEngineState;
}

export const ArcCore: React.FC<ArcCoreProps> = ({
  status,
  commanderTitle,
  onCommanderTitleChange,
  onBargeIn,
  voicePitchHz,
  voice,
}) => {
  const {
    isMicActive,
    alwaysOnWakeWord,
    isAwakeWindow,
    interimTranscript,
    audioLevel,
    waveformBars,
    wakeStatusNote,
    toggleMic,
    toggleAlwaysOnWakeWord,
  } = voice;

  return (
    <div className="relative flex flex-col items-center justify-center p-5 bg-slate-900/40 border border-cyan-500/20 rounded-2xl backdrop-blur-md overflow-hidden">
      {/* Background radial glow */}
      <div
        className={`absolute -inset-10 rounded-full blur-3xl opacity-20 pointer-events-none transition-all duration-700 ${
          status === 'SPEAKING'
            ? 'bg-cyan-400 opacity-40 scale-110'
            : status === 'COMPUTING'
            ? 'bg-amber-400 opacity-30 animate-pulse'
            : isMicActive || status === 'LISTENING'
            ? 'bg-emerald-400 opacity-35'
            : 'bg-cyan-600'
        }`}
      />

      {/* Holographic Header Bar */}
      <div className="w-full flex items-center justify-between mb-3 border-b border-cyan-500/10 pb-2">
        <div className="flex items-center space-x-2">
          <Activity className="w-4 h-4 text-cyan-400 animate-pulse" />
          <span className="font-mono text-xs uppercase tracking-wider text-cyan-300">
            Holographic Arc Core
          </span>
        </div>
        <div className="flex items-center space-x-2">
          <span className="font-mono text-[10px] text-slate-400">STATE:</span>
          <span
            className={`font-mono text-xs font-semibold px-2 py-0.5 rounded ${
              status === 'SPEAKING'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 glow-cyan-sm'
                : status === 'COMPUTING'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 glow-amber'
                : isMicActive || status === 'LISTENING'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}
          >
            {isMicActive && status === 'IDLE' ? (alwaysOnWakeWord ? 'WAKE-ARMED' : 'LISTENING') : status}
          </span>
        </div>
      </div>

      {/* The Central Visual Holographic Orb */}
      <div className="relative w-44 h-44 flex items-center justify-center my-2">
        <div
          className={`absolute inset-0 rounded-full border-2 border-dashed border-cyan-500/30 transition-all duration-1000 ${
            status === 'COMPUTING'
              ? 'animate-spin border-amber-400/50'
              : 'animate-[spin_20s_linear_infinite]'
          }`}
        />

        <div
          className={`absolute inset-3 rounded-full border border-cyan-400/40 transition-transform duration-300 ${
            isMicActive ? 'scale-105 border-emerald-400' : ''
          }`}
          style={{
            transform: isMicActive ? `scale(${1 + audioLevel * 0.003})` : undefined,
          }}
        />

        <div className="absolute inset-7 rounded-full border-t-2 border-b-2 border-cyan-300/60 animate-[spin_12s_linear_infinite_reverse]" />

        <button
          onClick={toggleMic}
          aria-label={isMicActive ? 'Deactivate voice standby' : 'Activate voice standby'}
          className={`relative z-10 w-24 h-24 rounded-full flex flex-col items-center justify-center transition-all duration-300 cursor-pointer ${
            isMicActive
              ? isAwakeWindow
                ? 'bg-emerald-500/25 border-2 border-emerald-400 glow-cyan text-emerald-200'
                : 'bg-cyan-500/20 border-2 border-cyan-400 glow-cyan text-cyan-200'
              : 'bg-slate-950/80 border border-cyan-500/30 text-slate-400 hover:border-cyan-400/70 hover:text-cyan-300'
          }`}
        >
          {isMicActive ? (
            <>
              <Mic className="w-7 h-7 text-cyan-300 animate-pulse mb-1" />
              <span className="font-mono text-[9px] tracking-widest text-cyan-200 uppercase font-semibold">
                {alwaysOnWakeWord ? (isAwakeWindow ? 'Awake' : 'Wake Ready') : 'Listening'}
              </span>
            </>
          ) : (
            <>
              <MicOff className="w-6 h-6 text-slate-400 mb-1" />
              <span className="font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                Tap for Voice
              </span>
            </>
          )}

          {isMicActive && (
            <div
              className="absolute -inset-2 rounded-full border border-cyan-400/40 pointer-events-none animate-ping"
              style={{ animationDuration: '2s' }}
            />
          )}
        </button>
      </div>

      {/* Live Waveform Strip */}
      <div className="flex items-end justify-center gap-1 h-4 mb-1">
        {waveformBars.map((val, idx) => (
          <div
            key={idx}
            className={`w-1 rounded-full transition-all duration-75 ${
              isMicActive || status === 'SPEAKING' ? 'bg-cyan-400/85' : 'bg-cyan-500/25'
            }`}
            style={{ height: `${Math.max(20, val)}%` }}
          />
        ))}
      </div>

      {/* Always-On Wake Word Toggle + Barge-In Indicator */}
      <div className="w-full flex items-center justify-center gap-2 my-1.5">
        <button
          onClick={toggleAlwaysOnWakeWord}
          className={`px-3 py-1.5 rounded-lg border font-mono text-[11px] flex items-center space-x-1.5 transition-all cursor-pointer ${
            alwaysOnWakeWord
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300 glow-cyan-sm'
              : 'bg-slate-950/70 border-slate-700 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-200'
          }`}
          title='Toggle continuous full-duplex listening with "Atlas" wake word and barge-in interruption'
        >
          <Radio className={`w-3.5 h-3.5 ${alwaysOnWakeWord ? 'text-emerald-400 animate-pulse' : ''}`} />
          <span>Always-On / Wake Word (&apos;Atlas&apos;)</span>
        </button>
        {status === 'SPEAKING' && isMicActive && (
          <button
            onClick={onBargeIn}
            className="px-2 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 font-mono text-[10px] flex items-center space-x-1 cursor-pointer"
            title="Interrupt speech immediately"
          >
            <Zap className="w-3 h-3" />
            <span>Interrupt</span>
          </button>
        )}
      </div>

      {/* Live Interim Transcript or Wake Status */}
      {interimTranscript ? (
        <div className="w-full bg-cyan-950/40 border border-cyan-500/40 rounded-lg p-2 my-1.5 text-center">
          <span className="font-mono text-[10px] text-cyan-400 uppercase block">
            Acoustic Stream:
          </span>
          <p className="font-sans text-xs text-cyan-100 italic truncate">
            &quot;{interimTranscript}&quot;
          </p>
        </div>
      ) : (
        <div className="text-center my-1.5 px-2">
          <p className="font-mono text-[11px] text-slate-400 truncate max-w-[260px]">
            {wakeStatusNote ||
              (isMicActive
                ? 'Full-duplex voice & barge-in active'
                : 'Hands-free voice & wake-word ready')}
          </p>
        </div>
      )}

      {/* Acoustic Frequency & Gender Classification Telemetry */}
      <div className="w-full grid grid-cols-2 gap-2 mt-1 pt-2 border-t border-slate-800 text-xs font-mono">
        <div className="bg-slate-950/50 p-2 rounded border border-slate-800 flex items-center justify-between">
          <span className="text-slate-400">PITCH (F0):</span>
          <span className="text-cyan-300 font-semibold">
            {voicePitchHz > 0 ? `${voicePitchHz} Hz` : 'Calibrated'}
          </span>
        </div>
        <div className="bg-slate-950/50 p-2 rounded border border-slate-800 flex items-center justify-between">
          <span className="text-slate-400">HONORIFIC:</span>
          <button
            onClick={() => onCommanderTitleChange(commanderTitle === 'Sir' ? 'Madam' : 'Sir')}
            className="text-cyan-300 hover:text-cyan-100 font-semibold underline underline-offset-2 cursor-pointer flex items-center space-x-1"
            title="Click to toggle Sir/Madam manually"
          >
            <span>{commanderTitle}</span>
            <span className="text-[10px] text-slate-400 font-normal">(auto)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
