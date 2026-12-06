import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Mic, MicOff } from 'lucide-react';

interface FloatingRobotProps {
  isMicActive: boolean;
  isAwakeWindow: boolean;
  isBusy: boolean;
  audioLevel: number;
  isRevealed: boolean;
  onToggleMic: () => void;
  onToggleReveal: () => void;
}

const MAX_TILT_DEG = 12;

export const FloatingRobot: React.FC<FloatingRobotProps> = ({
  isMicActive,
  isAwakeWindow,
  isBusy,
  audioLevel,
  isRevealed,
  onToggleMic,
  onToggleReveal,
}) => {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const offsetX = (event.clientX - rect.left) / rect.width - 0.5;
    const offsetY = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -offsetY * MAX_TILT_DEG * 2, y: offsetX * MAX_TILT_DEG * 2 });
  };

  const resetTilt = () => setTilt({ x: 0, y: 0 });

  const levelScale = isMicActive ? 1 + audioLevel * 0.0025 : 1;

  const glowClass = isBusy
    ? 'drop-shadow-[0_0_22px_rgba(251,191,36,0.45)]'
    : 'drop-shadow-[0_0_22px_rgba(34,211,238,0.40)]';

  const micBadgeClass = isMicActive
    ? isAwakeWindow
      ? 'border-emerald-400 text-emerald-300'
      : 'border-cyan-400 text-cyan-300'
    : 'border-slate-700 text-slate-400';

  return (
    <div className="electron-drag relative z-10 flex h-44 justify-center">
      <div
        className="h-full transition-transform duration-200 ease-out will-change-transform"
        style={{
          transform: `perspective(600px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${levelScale})`,
        }}
      >
        <button
          type="button"
          onClick={onToggleMic}
          onPointerMove={handlePointerMove}
          onPointerLeave={resetTilt}
          aria-label={isMicActive ? 'Mute microphone' : 'Activate voice'}
          title={isMicActive ? 'Mic active — tap to mute or say "shut up"' : 'Tap to activate mic'}
          className="electron-no-drag relative inline-block h-full cursor-pointer rounded-[2.5rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
        >
          <img
            src="/assets/atlas/atlas-robot.png"
            alt="Atlas"
            draggable={false}
            className={`h-full w-auto aspect-[461/518] motion-safe:animate-[atlas-float_6s_ease-in-out_infinite] ${glowClass}`}
          />
          <span
            className={`absolute bottom-3 right-1 flex h-7 w-7 items-center justify-center rounded-full border bg-slate-950/90 ${micBadgeClass}`}
          >
            {isMicActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleReveal}
        aria-expanded={isRevealed}
        aria-label={isRevealed ? 'Hide Atlas panel' : 'Show Atlas panel'}
        title={isRevealed ? 'Hide Atlas panel' : 'Show Atlas panel'}
        className="electron-no-drag absolute right-2 top-4 flex h-7 w-7 items-center justify-center rounded-full border border-cyan-500/40 bg-slate-950/90 text-cyan-300 hover:border-cyan-400/70 cursor-pointer transition-colors"
      >
        {isRevealed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
};
