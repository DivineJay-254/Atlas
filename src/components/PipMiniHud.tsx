import React from 'react';
import { Mic, MicOff } from 'lucide-react';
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

export const PipMiniHud: React.FC<PipMiniHudProps> = ({ voice }) => {
  return (
    <main className="flex min-h-screen w-full select-none items-center justify-center bg-[#050714] p-3">
      <button
        type="button"
        onClick={voice.toggleMic}
        aria-label={voice.isMicActive ? 'Mute microphone' : 'Arm wake-word mic'}
        className="relative flex h-full max-h-full w-full cursor-pointer items-center justify-center"
      >
        <img
          src="/assets/atlas/atlas-robot.png"
          alt="Atlas"
          className={`max-h-full max-w-full object-contain transition-[filter] duration-300 ${
            voice.isMicActive ? 'drop-shadow-[0_0_18px_rgba(34,211,238,0.5)]' : ''
          }`}
        />
        <span
          aria-hidden="true"
          className="absolute bottom-2 right-2 flex size-7 items-center justify-center rounded-full border border-cyan-500/40 bg-slate-950 text-cyan-300"
        >
          {voice.isMicActive ? (
            <Mic className="size-3.5" />
          ) : (
            <MicOff className="size-3.5 text-slate-400" />
          )}
        </span>
      </button>
    </main>
  );
};
