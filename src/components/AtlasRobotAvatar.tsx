import React, { useEffect, useState, useRef } from 'react';
import { motion } from 'motion/react';

export type AtlasVisualState = 'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING';
export type AtlasGesture = 'idle' | 'wave' | 'listening' | 'thinking' | 'speaking' | 'celebrate' | 'concerned' | 'waiting';

interface AtlasRobotAvatarProps {
  status: 'IDLE' | 'LISTENING' | 'COMPUTING' | 'SPEAKING';
  isMicActive: boolean;
  isAwakeWindow: boolean;
  audioLevel: number;
  waveformBars: number[];
  onClick?: () => void;
  compact?: boolean;
  gesture?: AtlasGesture;
  reduceMotion?: boolean;
}

export const AtlasRobotAvatar: React.FC<AtlasRobotAvatarProps> = ({
  status,
  isMicActive,
  isAwakeWindow,
  audioLevel,
  waveformBars,
  onClick,
  compact = false,
  gesture,
  reduceMotion,
}) => {
  const effectiveState: AtlasVisualState =
    status === 'SPEAKING'
      ? 'SPEAKING'
      : status === 'COMPUTING'
      ? 'COMPUTING'
      : status === 'LISTENING' || (isMicActive && isAwakeWindow)
      ? 'LISTENING'
      : 'IDLE';

  const [systemReduceMotion, setSystemReduceMotion] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return;
    const update = () => setSystemReduceMotion(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  const motionReduced = reduceMotion ?? systemReduceMotion;
  const activeGesture: AtlasGesture = gesture || (effectiveState === 'SPEAKING' ? 'speaking' : effectiveState === 'COMPUTING' ? 'thinking' : effectiveState === 'LISTENING' ? 'listening' : 'idle');
  const [isBlinking, setIsBlinking] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [speechPhase, setSpeechPhase] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (effectiveState !== 'SPEAKING' || motionReduced) return;
    const timer = setInterval(() => {
      setSpeechPhase((p) => p + 0.55);
    }, 85);
    return () => clearInterval(timer);
  }, [effectiveState, motionReduced]);

  // Natural periodic eye blink
  useEffect(() => {
    if (effectiveState === 'COMPUTING' || motionReduced) {
      setIsBlinking(false);
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout>;
    let blinkResetId: ReturnType<typeof setTimeout>;

    const scheduleBlink = () => {
      const delay = 3200 + Math.random() * 2400;
      timeoutId = setTimeout(() => {
        setIsBlinking(true);
        blinkResetId = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, delay);
    };

    scheduleBlink();
    return () => {
      clearTimeout(timeoutId);
      clearTimeout(blinkResetId);
    };
  }, [effectiveState, motionReduced]);

  // Subtle pointer-tracking head/eye parallax
  useEffect(() => {
    if (compact || motionReduced) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 480));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 360));
      setGaze({ x: dx, y: dy });
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [compact, motionReduced]);

  const headTiltDeg = motionReduced ? 0 :
    activeGesture === 'listening' ? -4 + gaze.x * 2
    : activeGesture === 'thinking' ? 5
    : activeGesture === 'wave' ? -3
    : activeGesture === 'celebrate' ? -2
    : activeGesture === 'waiting' ? 3
    : activeGesture === 'speaking' ? gaze.x * 2.5 + Math.sin(speechPhase) * 1.4
    : gaze.x * 3;
  const eyeOffsetX = motionReduced ? 0 : gaze.x * 4.5;
  const eyeOffsetY = motionReduced ? 0 : gaze.y * 2.5 + (activeGesture === 'thinking' ? -2 : activeGesture === 'listening' ? 1 : 0);

  const rimGlowColor =
    effectiveState === 'SPEAKING'
      ? 'rgba(34, 211, 238, 0.55)'
      : effectiveState === 'COMPUTING'
      ? 'rgba(56, 189, 248, 0.5)'
      : effectiveState === 'LISTENING'
      ? 'rgba(103, 232, 249, 0.5)'
      : 'rgba(34, 211, 238, 0.28)';

  const ambientScale =
    effectiveState === 'SPEAKING'
      ? 1.14
      : effectiveState === 'LISTENING'
      ? 1.06 + Math.min(0.14, audioLevel * 0.002)
      : effectiveState === 'COMPUTING'
      ? 1.08
      : 1;

  // Build 9 balanced mouth waveform bars combining real audio bars and smooth vocal envelope
  const mouthBars = Array.from({ length: 9 }, (_, i) => {
    const srcIdx = Math.min(waveformBars.length - 1, Math.floor((i / 9) * waveformBars.length));
    const liveVal = waveformBars[srcIdx] ?? 20;
    const centerWeight = 1 - Math.abs(i - 4) * 0.13;
    const harmonic = 28 + Math.abs(Math.sin(speechPhase + i * 0.72)) * 68 * centerWeight;
    const blended = effectiveState === 'SPEAKING' ? Math.max(liveVal, harmonic) : liveVal;
    return Math.max(18, Math.min(100, Math.round(blended)));
  });

  const sizeClass = compact ? 'w-36 h-44' : 'w-64 h-76 sm:w-72 sm:h-84';

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col items-center justify-center select-none ${sizeClass}`}
    >
      {/* Ambient Cyan Rim Aura Behind Robot */}
      <motion.div
        aria-hidden="true"
        animate={{
          scale: motionReduced ? 1 : ambientScale,
          opacity: motionReduced ? 0.3 :
            effectiveState === 'IDLE'
              ? [0.22, 0.34, 0.22]
              : effectiveState === 'COMPUTING'
              ? [0.28, 0.48, 0.28]
              : [0.35, 0.55, 0.35],
        }}
        transition={{
          duration: effectiveState === 'SPEAKING' ? 0.9 : effectiveState === 'COMPUTING' ? 1.4 : 3.6,
          repeat: motionReduced ? 0 : Infinity,
          ease: 'easeInOut',
        }}
        className="absolute inset-6 rounded-full blur-3xl pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, rgba(34,211,238,0.42) 0%, rgba(14,165,233,0.18) 45%, transparent 72%)',
        }}
      />

      {/* Interactive Clickable Character Body */}
      <motion.button
        type="button"
        onClick={onClick}
        aria-label={
          activeGesture === 'waiting' ? 'Atlas is waiting for your approval' : activeGesture === 'concerned' ? 'Atlas needs your attention' : effectiveState === 'SPEAKING'
            ? 'Atlas is speaking. Click to interrupt'
            : isMicActive
            ? 'Atlas is listening. Click to toggle microphone'
            : 'Atlas is idle. Click to activate voice'
        }
        animate={motionReduced ? { y: 0, x: 0, rotate: 0, scale: 1 } : {
          y: activeGesture === 'celebrate' ? [0, -14, 0, -8, 0] : activeGesture === 'speaking' ? [-3, 3, -3] : activeGesture === 'listening' ? [-2, 2, -2] : [-6, 6, -6],
          x: activeGesture === 'concerned' ? [0, -5, 5, -4, 4, 0] : 0,
          rotate: activeGesture === 'listening' ? [-1, 1, -1] : activeGesture === 'celebrate' ? [-2, 2, -2] : 0,
          scale: activeGesture === 'celebrate' ? [1, 1.04, 1] : 1,
        }}
        transition={{
          duration: activeGesture === 'celebrate' ? 0.9 : activeGesture === 'concerned' ? 0.45 : activeGesture === 'speaking' ? 2.2 : 4.2,
          repeat: motionReduced || activeGesture === 'celebrate' || activeGesture === 'concerned' ? 0 : Infinity,
          ease: 'easeInOut',
        }}
        whileHover={motionReduced ? undefined : { scale: 1.02 }}
        whileTap={motionReduced ? undefined : { scale: 0.98 }}
        className="relative z-10 w-full h-full flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 rounded-full"
        title={
          effectiveState === 'SPEAKING'
            ? 'Click to interrupt speech'
            : isMicActive
            ? 'Click to mute microphone'
            : 'Click to activate microphone'
        }
      >
        <svg
          viewBox="0 0 280 330"
          className="w-full h-full overflow-visible"
          style={{
            filter: `drop-shadow(0 18px 34px rgba(0, 0, 0, 0.72)) drop-shadow(0 0 22px ${rimGlowColor})`,
          }}
        >
          <defs>
            {/* Glossy White 3D Shell Gradients */}
            <radialGradient id="atlasHeadShell" cx="38%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="38%" stopColor="#EFF5FB" />
              <stop offset="72%" stopColor="#C8D6E6" />
              <stop offset="93%" stopColor="#859AB3" />
              <stop offset="100%" stopColor="#5D748E" />
            </radialGradient>

            <radialGradient id="atlasTorsoShell" cx="36%" cy="22%" r="76%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="32%" stopColor="#ECF3FA" />
              <stop offset="68%" stopColor="#C1D1E3" />
              <stop offset="92%" stopColor="#7C92AC" />
              <stop offset="100%" stopColor="#4F6580" />
            </radialGradient>

            <linearGradient id="atlasArmShell" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="45%" stopColor="#DCE6F2" />
              <stop offset="100%" stopColor="#7B91AB" />
            </linearGradient>

            {/* Dark Obsidian Visor Screen */}
            <linearGradient id="atlasVisorGlass" x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#09101E" />
              <stop offset="55%" stopColor="#050811" />
              <stop offset="100%" stopColor="#0C172A" />
            </linearGradient>

            {/* Subtle Cyan Ambient Rim Highlight */}
            <linearGradient id="atlasCyanRim" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#A5F3FC" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#22D3EE" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0.7" />
            </linearGradient>

            {/* Glowing Eye & Accent Filter */}
            <filter id="cyanGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <radialGradient id="thrusterGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.75" />
              <stop offset="45%" stopColor="#06B6D4" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#06B6D4" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Anti-Gravity Hover Thruster Glow Under Torso */}
          <ellipse cx="140" cy="296" rx="46" ry="11" fill="url(#thrusterGlow)" />

          {/* Floating Left Arm */}
          <motion.g
            animate={motionReduced ? { y: 0, rotate: activeGesture === 'celebrate' ? 18 : 0 } : {
              y: activeGesture === 'speaking' ? [-4, 3, -4] : activeGesture === 'celebrate' ? [0, -10, 0] : [-2, 3, -2],
              rotate: activeGesture === 'celebrate' ? [8, 28, 8] : activeGesture === 'speaking' ? [2, 14, 2] : activeGesture === 'listening' ? 7 : activeGesture === 'thinking' ? 4 : 0,
            }}
            transition={{ duration: activeGesture === 'celebrate' ? 0.8 : 2.4, repeat: motionReduced ? 0 : Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '62px 190px' }}
          >
            <path
              d="M 65 174 C 46 184, 38 220, 48 250 C 52 260, 65 262, 68 249 C 72 232, 74 202, 75 184 Z"
              fill="url(#atlasArmShell)"
              stroke="url(#atlasCyanRim)"
              strokeWidth="1.2"
            />
            <path
              d="M 52 192 C 47 206, 46 226, 51 242"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.65"
            />
          </motion.g>

          {/* Floating Right Arm */}
          <motion.g
            animate={motionReduced ? { y: 0, rotate: activeGesture === 'wave' || activeGesture === 'waiting' ? -34 : activeGesture === 'celebrate' ? -18 : 0 } : {
              y: activeGesture === 'wave' ? [-18, -24, -18] : activeGesture === 'waiting' ? [-14, -18, -14] : activeGesture === 'speaking' ? [3, -4, 3] : activeGesture === 'celebrate' ? [0, -10, 0] : [2, -2, 2],
              rotate: activeGesture === 'wave' ? [-38, -58, -38, -58, -38] : activeGesture === 'waiting' ? [-34, -42, -34] : activeGesture === 'celebrate' ? [-8, -28, -8] : activeGesture === 'speaking' ? [-2, -14, -2] : activeGesture === 'listening' ? -7 : activeGesture === 'thinking' ? -4 : 0,
            }}
            transition={{ duration: activeGesture === 'wave' ? 1.1 : activeGesture === 'celebrate' ? 0.8 : 2.4, repeat: motionReduced ? 0 : Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '218px 190px' }}
          >
            <path
              d="M 215 174 C 234 184, 242 220, 232 250 C 228 260, 215 262, 212 249 C 208 232, 206 202, 205 184 Z"
              fill="url(#atlasArmShell)"
              stroke="url(#atlasCyanRim)"
              strokeWidth="1.2"
            />
            <path
              d="M 228 192 C 233 206, 234 226, 229 242"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.4"
            />
          </motion.g>

          {(activeGesture === 'wave' || activeGesture === 'waiting' || activeGesture === 'celebrate') && (
            <g aria-hidden="true">
              <circle cx="238" cy="150" r="13" fill="url(#atlasArmShell)" stroke="url(#atlasCyanRim)" strokeWidth="1.4" />
              {[226, 234, 242, 250].map((x) => <path key={x} d={`M ${x} 140 Q ${x + 2} 126 ${x + 5} 140`} fill="none" stroke="#DCE6F2" strokeWidth="4" strokeLinecap="round" />)}
            </g>
          )}
          {activeGesture === 'celebrate' && !motionReduced && [52, 92, 188, 228].map((x, i) => (
            <motion.path key={x} d={`M ${x} ${62 + i * 8} l 3 8 l 8 3 l -8 3 l -3 8 l -3 -8 l -8 -3 l 8 -3 Z`} fill="#67E8F9" animate={{ opacity: [0.2, 1, 0.2], scale: [0.7, 1.15, 0.7] }} transition={{ duration: 0.9, delay: i * 0.12, repeat: Infinity }} style={{ transformOrigin: `${x}px ${70 + i * 8}px` }} />
          ))}

          {/* Tapered Glossy White Ovoid Torso */}
          <g>
            <path
              d="M 80 166 C 80 156, 200 156, 200 166 C 203 222, 178 278, 140 282 C 102 278, 77 222, 80 166 Z"
              fill="url(#atlasTorsoShell)"
              stroke="url(#atlasCyanRim)"
              strokeWidth="1.5"
            />
            {/* Top Collar Shadow Recess */}
            <ellipse cx="140" cy="166" rx="46" ry="8" fill="#1E293B" opacity="0.55" />
            {/* Glossy Crescent Specular Highlight on Torso */}
            <path
              d="M 96 184 C 95 212, 102 240, 117 258"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="6"
              strokeLinecap="round"
              opacity="0.65"
            />
            {/* Subtle Chest Panel Seam */}
            <path
              d="M 96 196 Q 140 206 184 196"
              fill="none"
              stroke="#64748B"
              strokeWidth="1"
              opacity="0.32"
            />
            {/* Chest Core Cyan Pulse Indicator */}
            <motion.rect
              x="126"
              y="214"
              width="28"
              height="5"
              rx="2.5"
              fill={effectiveState === 'COMPUTING' ? '#38BDF8' : '#22D3EE'}
              filter="url(#cyanGlow)"
              animate={{
                opacity:
                  effectiveState === 'SPEAKING'
                    ? [0.65, 1, 0.65]
                    : effectiveState === 'COMPUTING'
                    ? [0.4, 1, 0.4]
                    : [0.45, 0.8, 0.45],
              }}
              transition={{
                duration: effectiveState === 'IDLE' ? 2.8 : 0.85,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            />
          </g>

          {/* Floating Head Group with Gentle Tilt */}
          <motion.g
            animate={motionReduced ? { rotate: 0, y: 0, x: 0 } : {
              rotate: headTiltDeg,
              y: activeGesture === 'listening' ? [-2, 2, -2] : activeGesture === 'speaking' ? [0, 2, 0] : 0,
              x: activeGesture === 'listening' ? 3 : activeGesture === 'concerned' ? [0, -3, 3, 0] : 0,
            }}
            transition={motionReduced ? { duration: 0 } : activeGesture === 'listening' || activeGesture === 'speaking' ? { duration: 1.6, repeat: Infinity, ease: 'easeInOut' } : { type: 'spring', stiffness: 120, damping: 16 }}
            style={{ transformOrigin: '140px 104px' }}
          >
            {/* Left Circular Ear Accent */}
            <g transform="translate(56, 98)">
              {effectiveState === 'LISTENING' && (
                <motion.circle
                  cx="0"
                  cy="0"
                  r="20"
                  fill="none"
                  stroke="#22D3EE"
                  strokeWidth="1.5"
                  animate={{ r: [16, 28], opacity: [0.65, 0] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
                />
              )}
              <circle cx="0" cy="0" r="15" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />
              <motion.circle
                cx="0"
                cy="0"
                r="10.5"
                fill="none"
                stroke="#22D3EE"
                strokeWidth="3"
                filter="url(#cyanGlow)"
                animate={{
                  opacity: effectiveState === 'IDLE' ? [0.65, 0.95, 0.65] : [0.8, 1, 0.8],
                  scale: effectiveState === 'SPEAKING' ? [1, 1.08, 1] : 1,
                }}
                transition={{ duration: effectiveState === 'IDLE' ? 2.6 : 0.7, repeat: Infinity }}
              />
              <circle cx="0" cy="0" r="4.5" fill="#A5F3FC" filter="url(#cyanGlow)" />
            </g>

            {/* Right Circular Ear Accent */}
            <g transform="translate(224, 98)">
              {effectiveState === 'LISTENING' && (
                <motion.circle
                  cx="0"
                  cy="0"
                  r="20"
                  fill="none"
                  stroke="#22D3EE"
                  strokeWidth="1.5"
                  animate={{ r: [16, 28], opacity: [0.65, 0] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
                />
              )}
              <circle cx="0" cy="0" r="15" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />
              <motion.circle
                cx="0"
                cy="0"
                r="10.5"
                fill="none"
                stroke="#22D3EE"
                strokeWidth="3"
                filter="url(#cyanGlow)"
                animate={{
                  opacity: effectiveState === 'IDLE' ? [0.65, 0.95, 0.65] : [0.8, 1, 0.8],
                  scale: effectiveState === 'SPEAKING' ? [1, 1.08, 1] : 1,
                }}
                transition={{ duration: effectiveState === 'IDLE' ? 2.6 : 0.7, repeat: Infinity }}
              />
              <circle cx="0" cy="0" r="4.5" fill="#A5F3FC" filter="url(#cyanGlow)" />
            </g>

            {/* Glossy White Rounded Head Shell */}
            <rect
              x="58"
              y="34"
              width="164"
              height="122"
              rx="61"
              fill="url(#atlasHeadShell)"
              stroke="url(#atlasCyanRim)"
              strokeWidth="1.8"
            />

            {/* Head Crown Specular Reflection */}
            <path
              d="M 88 52 C 110 40, 152 40, 178 48"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="6"
              strokeLinecap="round"
              opacity="0.72"
            />

            {/* Dark Obsidian Visor Bezel & Screen */}
            <rect
              x="74"
              y="54"
              width="132"
              height="84"
              rx="42"
              fill="#1E293B"
              opacity="0.65"
            />
            <rect
              x="77"
              y="57"
              width="126"
              height="78"
              rx="39"
              fill="url(#atlasVisorGlass)"
              stroke="rgba(56, 189, 248, 0.32)"
              strokeWidth="1.2"
            />

            {/* Visor Facial Expressions (Eyes + Thinking/Speaking Feedback) */}
            <g transform={`translate(${eyeOffsetX}, ${eyeOffsetY})`}>
              {activeGesture === 'concerned' ? (<><path d="M 102 80 Q 114 88 126 82" fill="none" stroke="#FBBF24" strokeWidth="4" strokeLinecap="round" /><path d="M 154 82 Q 166 88 178 80" fill="none" stroke="#FBBF24" strokeWidth="4" strokeLinecap="round" /><ellipse cx="114" cy="96" rx="9" ry="11" fill="#FDE68A" filter="url(#cyanGlow)" /><ellipse cx="166" cy="96" rx="9" ry="11" fill="#FDE68A" filter="url(#cyanGlow)" /><path d="M 130 121 Q 140 114 150 121" fill="none" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" /></>) : effectiveState === 'SPEAKING' || activeGesture === 'celebrate' || activeGesture === 'wave' ? (
                <>
                  {/* Happy Expressive Arched Cyan Eyes when Speaking */}
                  <path
                    d="M 103 89 Q 114 77 125 89"
                    fill="none"
                    stroke="#67E8F9"
                    strokeWidth="5.2"
                    strokeLinecap="round"
                    filter="url(#cyanGlow)"
                  />
                  <path
                    d="M 155 89 Q 166 77 177 89"
                    fill="none"
                    stroke="#67E8F9"
                    strokeWidth="5.2"
                    strokeLinecap="round"
                    filter="url(#cyanGlow)"
                  />

                  {/* Live Animated Waveform Mouth inside Visor */}
                  {effectiveState === 'SPEAKING' ? <g transform="translate(107, 104)">
                    {mouthBars.map((val, idx) => {
                      const barH = Math.max(3, (val / 100) * 16);
                      const x = idx * 7.5;
                      const y = 8 - barH / 2;
                      return (
                        <rect
                          key={idx}
                          x={x}
                          y={y}
                          width="4"
                          height={barH}
                          rx="2"
                          fill="#22D3EE"
                          filter="url(#cyanGlow)"
                        />
                      );
                    })}
                  </g> : <path d="M 124 108 Q 140 124 156 108" fill="none" stroke="#67E8F9" strokeWidth="4" strokeLinecap="round" filter="url(#cyanGlow)" />}
                </>
              ) : effectiveState === 'COMPUTING' || activeGesture === 'thinking' || activeGesture === 'waiting' ? (
                <>
                  {/* Focused Analytical Eyes + Scanning Dots */}
                  <motion.rect
                    x="103"
                    y="82"
                    width="22"
                    height="10"
                    rx="5"
                    fill="#38BDF8"
                    filter="url(#cyanGlow)"
                    animate={{ opacity: [0.55, 1, 0.55] }}
                    transition={{ duration: 0.9, repeat: Infinity }}
                  />
                  <motion.rect
                    x="155"
                    y="82"
                    width="22"
                    height="10"
                    rx="5"
                    fill="#38BDF8"
                    filter="url(#cyanGlow)"
                    animate={{ opacity: [1, 0.55, 1] }}
                    transition={{ duration: 0.9, repeat: Infinity }}
                  />
                  {/* Three Thinking Pulse Nodes */}
                  {[0, 1, 2].map((idx) => (
                    <motion.circle
                      key={idx}
                      cx={126 + idx * 14}
                      cy="112"
                      r="3"
                      fill="#67E8F9"
                      filter="url(#cyanGlow)"
                      animate={{
                        opacity: [0.25, 1, 0.25],
                        y: [0, -3, 0],
                      }}
                      transition={{
                        duration: 0.8,
                        delay: idx * 0.18,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                    />
                  ))}
                </>
              ) : (
                <>
                  {/* Friendly Glowing Cyan EVE-Style Oval Eyes (Idle / Listening) */}
                  <motion.g
                    animate={{
                      scaleY: isBlinking ? 0.12 : effectiveState === 'LISTENING' ? 1.12 : 1,
                      scaleX: effectiveState === 'LISTENING' ? 1.06 : 1,
                    }}
                    transition={{ duration: 0.1 }}
                    style={{ transformOrigin: '140px 92px' }}
                  >
                    <ellipse
                      cx="114"
                      cy="92"
                      rx="11"
                      ry="14.5"
                      fill={effectiveState === 'LISTENING' ? '#67E8F9' : '#22D3EE'}
                      filter="url(#cyanGlow)"
                    />
                    <ellipse
                      cx="166"
                      cy="92"
                      rx="11"
                      ry="14.5"
                      fill={effectiveState === 'LISTENING' ? '#67E8F9' : '#22D3EE'}
                      filter="url(#cyanGlow)"
                    />
                    {/* Crisp White-Cyan Inner Eye Catchlights */}
                    <circle cx="110.5" cy="86.5" r="3" fill="#ECFEFF" opacity="0.9" />
                    <circle cx="162.5" cy="86.5" r="3" fill="#ECFEFF" opacity="0.9" />
                  </motion.g>

                  {/* Subtle Friendly Visor Smile / Listening Indicator */}
                  {effectiveState === 'LISTENING' ? (
                    <motion.ellipse
                      cx="140"
                      cy="117"
                      rx="6"
                      ry="3.2"
                      fill="#67E8F9"
                      opacity="0.75"
                      animate={{ scale: [0.9, 1.2, 0.9] }}
                      transition={{ duration: 1.1, repeat: Infinity }}
                      style={{ transformOrigin: '140px 117px' }}
                    />
                  ) : (
                    <path
                      d="M 131 115 Q 140 120 149 115"
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      opacity="0.55"
                    />
                  )}
                </>
              )}
            </g>

            {/* Visor Subtle Diagonal Glass Reflection */}
            <path
              d="M 92 66 C 110 60, 134 60, 152 63 C 128 73, 105 84, 86 102 C 83 88, 84 74, 92 66 Z"
              fill="#FFFFFF"
              opacity="0.09"
              pointerEvents="none"
            />
          </motion.g>
        </svg>
      </motion.button>

      {/* Soft Elliptical Floor Shadow Below Floating Character */}
      <motion.div
        aria-hidden="true"
        animate={{
          scaleX: motionReduced ? 1 : effectiveState === 'SPEAKING' ? [0.92, 1.04, 0.92] : [0.88, 1.02, 0.88],
          opacity: motionReduced ? 0.45 : [0.35, 0.55, 0.35],
        }}
        transition={{
          duration: effectiveState === 'SPEAKING' ? 2.2 : 4.2,
          repeat: motionReduced ? 0 : Infinity,
          ease: 'easeInOut',
        }}
        className="w-28 h-4 rounded-full bg-cyan-950/60 blur-md -mt-2 pointer-events-none"
      />
    </div>
  );
};
