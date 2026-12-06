import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

interface FloatingRobotProps {
  isMicActive: boolean;
  isAwakeWindow: boolean;
  isBusy: boolean;
  isSpeaking: boolean;
  audioLevel: number;
  onToggleMic: () => void;
}

const MAX_TILT_DEG = 12;

const JUMP_FRAMES: Keyframe[] = [
  { transform: 'translateY(0) scale(1, 1)' },
  { transform: 'translateY(0) scale(1.06, 0.92)', offset: 0.12 },
  { transform: 'translateY(-52px) scale(0.97, 1.05)', offset: 0.45 },
  { transform: 'translateY(0) scale(1.08, 0.9)', offset: 0.74 },
  { transform: 'translateY(-8px) scale(1, 1)', offset: 0.88 },
  { transform: 'translateY(0) scale(1, 1)' },
];

const SHADOW_FRAMES: Keyframe[] = [
  { transform: 'scale(1)', opacity: 1 },
  { transform: 'scale(0.55)', opacity: 0.4, offset: 0.45 },
  { transform: 'scale(1)', opacity: 1 },
];

const JUMP_TIMING: KeyframeAnimationOptions = { duration: 900, easing: 'ease-out' };

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const playJump = (body: HTMLElement | null, shadow: HTMLElement | null) => {
  if (prefersReducedMotion()) return;
  body?.animate(JUMP_FRAMES, JUMP_TIMING);
  shadow?.animate(SHADOW_FRAMES, JUMP_TIMING);
};

export const FloatingRobot: React.FC<FloatingRobotProps> = ({
  isMicActive,
  isAwakeWindow,
  isBusy,
  isSpeaking,
  audioLevel,
  onToggleMic,
}) => {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const bodyRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLSpanElement>(null);
  const wasBusy = useRef(isBusy);

  useEffect(() => {
    if (wasBusy.current && !isBusy) playJump(bodyRef.current, shadowRef.current);
    wasBusy.current = isBusy;
  }, [isBusy]);

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const offsetX = (event.clientX - rect.left) / rect.width - 0.5;
    const offsetY = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -offsetY * MAX_TILT_DEG * 2, y: offsetX * MAX_TILT_DEG * 2 });
  };

  const resetTilt = () => setTilt({ x: 0, y: 0 });

  const handleClick = () => {
    playJump(bodyRef.current, shadowRef.current);
    onToggleMic();
  };

  const levelScale = isMicActive ? 1 + audioLevel * 0.0025 : 1;

  const roamClass = isBusy
    ? 'motion-safe:animate-[atlas-spin_2.4s_linear_infinite]'
    : 'motion-safe:animate-[atlas-roam_9s_ease-in-out_infinite]';

  const talkClass = isSpeaking ? 'motion-safe:animate-[atlas-talk_0.42s_ease-in-out_infinite]' : '';

  const glowClass = isBusy
    ? 'drop-shadow-[0_0_22px_rgba(251,191,36,0.45)]'
    : isSpeaking
      ? 'drop-shadow-[0_0_30px_rgba(103,232,249,0.6)]'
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
        <div className={`relative h-full ${roamClass}`}>
          <span
            ref={shadowRef}
            aria-hidden="true"
            className="absolute inset-x-[20%] -bottom-1 h-3 rounded-[50%] bg-cyan-400/35 blur-md"
          />
          <div ref={bodyRef} className="relative h-full">
            <div className={`relative h-full ${talkClass}`}>
              {isSpeaking && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-[12%] top-[6%] bottom-[38%] rounded-full border-2 border-cyan-300/70 motion-safe:animate-[atlas-halo_1.2s_ease-out_infinite]"
                />
              )}
              <button
                type="button"
                onClick={handleClick}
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
                  className={`relative h-full w-auto aspect-[461/518] motion-safe:animate-[atlas-float_6s_ease-in-out_infinite] ${glowClass}`}
                />
                <span
                  className={`absolute bottom-3 right-1 flex h-7 w-7 items-center justify-center rounded-full border bg-slate-950/90 ${micBadgeClass}`}
                >
                  {isMicActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
