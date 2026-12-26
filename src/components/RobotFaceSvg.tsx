import { useEffect, useRef } from 'react';
import type { RobotMood } from '../types/assistant.ts';
import {
  INITIAL_SPRING_BODY,
  stepFacePhysics,
  type GravityVector,
} from '../utils/imuPhysics.ts';

interface RobotFaceSvgProps {
  mood: RobotMood;
  speaking?: boolean;
  lookTarget?: { x: number; y: number };
  gravity?: GravityVector;
  className?: string;
}

const MOOD_PALETTE: Record<
  RobotMood,
  { primary: string; glow: string; cheek: string; mouth: string }
> = {
  idle: {
    primary: '#38BDF8',
    glow: '#0EA5E9',
    cheek: '#F472B6',
    mouth: '#67E8F9',
  },
  listening: {
    primary: '#2DD4BF',
    glow: '#14B8A6',
    cheek: '#F9A8D4',
    mouth: '#5EEAD4',
  },
  thinking: {
    primary: '#A78BFA',
    glow: '#8B5CF6',
    cheek: '#F9A8D4',
    mouth: '#C4B5FD',
  },
  happy: {
    primary: '#34D399',
    glow: '#10B981',
    cheek: '#FB7185',
    mouth: '#6EE7B7',
  },
  curious: {
    primary: '#7DD3FC',
    glow: '#38BDF8',
    cheek: '#F472B6',
    mouth: '#BAE6FD',
  },
  laughing: {
    primary: '#FDE047',
    glow: '#FACC15',
    cheek: '#FB7185',
    mouth: '#FEF08A',
  },
  excited: {
    primary: '#FBBF24',
    glow: '#F59E0B',
    cheek: '#FB7185',
    mouth: '#FDE047',
  },
  dancing: {
    primary: '#C084FC',
    glow: '#A855F7',
    cheek: '#F472B6',
    mouth: '#67E8F9',
  },
  surprised: {
    primary: '#38BDF8',
    glow: '#06B6D4',
    cheek: '#F9A8D4',
    mouth: '#7DD3FC',
  },
  wink: {
    primary: '#F472B6',
    glow: '#EC4899',
    cheek: '#FDA4AF',
    mouth: '#FBCFE8',
  },
  dizzy: {
    primary: '#FACC15',
    glow: '#FB923C',
    cheek: '#FDA4AF',
    mouth: '#FDE68A',
  },
  shield: {
    primary: '#FBBF24',
    glow: '#F59E0B',
    cheek: '#FDBA74',
    mouth: '#FDE68A',
  },
  sleepy: {
    primary: '#94A3B8',
    glow: '#64748B',
    cheek: '#94A3B8',
    mouth: '#CBD5E1',
  },
};

export function RobotFaceSvg({
  mood,
  speaking = false,
  lookTarget = { x: 0, y: 0 },
  gravity = { x: 0, y: 0 },
  className = '',
}: RobotFaceSvgProps) {
  const colors = MOOD_PALETTE[mood];
  const eyesRef = useRef<SVGGElement>(null);
  const faceRef = useRef<SVGGElement>(null);
  const targetRef = useRef(lookTarget);
  const gravityRef = useRef(gravity);
  const bodyRef = useRef({ ...INITIAL_SPRING_BODY });

  useEffect(() => {
    targetRef.current = lookTarget;
  }, [lookTarget]);

  useEffect(() => {
    gravityRef.current = gravity;
  }, [gravity]);

  // Smooth 60fps damped spring-mass physics (gravity fall + tilt + Pixar eye follow-through)
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let driftTimer = 0;
    let driftX = 0;
    let driftY = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.045, (now - lastTime) / 1000);
      lastTime = now;

      driftTimer -= dt;
      if (driftTimer <= 0) {
        driftTimer = 1.6 + Math.random() * 2.1;
        if (mood === 'thinking') {
          driftX = (Math.random() > 0.5 ? 1 : -1) * (0.55 + Math.random() * 0.25);
          driftY = -0.75;
        } else if (mood === 'sleepy') {
          driftX = 0;
          driftY = 0.35;
        } else if (mood === 'curious') {
          driftX = (Math.random() - 0.5) * 0.9;
          driftY = -0.25 + (Math.random() - 0.5) * 0.4;
        } else {
          driftX = (Math.random() - 0.5) * 0.55;
          driftY = (Math.random() - 0.5) * 0.4;
        }
      }

      const pointer = targetRef.current;
      const hasPointer = Math.abs(pointer.x) > 0.01 || Math.abs(pointer.y) > 0.01;
      const lookVec = {
        x: hasPointer ? pointer.x : driftX,
        y: hasPointer ? pointer.y : driftY,
      };

      const nextBody = stepFacePhysics(
        bodyRef.current,
        gravityRef.current,
        lookVec,
        dt,
        mood === 'dizzy'
      );
      bodyRef.current = nextBody;

      if (eyesRef.current) {
        eyesRef.current.style.transform = `translate3d(${nextBody.eyeX.toFixed(2)}px, ${nextBody.eyeY.toFixed(2)}px, 0)`;
      }
      if (faceRef.current) {
        faceRef.current.style.transform = `translate3d(${nextBody.x.toFixed(2)}px, ${nextBody.y.toFixed(2)}px, 0) rotate(${nextBody.angle.toFixed(2)}deg)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [mood]);

  return (
    <svg
      viewBox="0 0 320 220"
      className={`w-full h-full select-none overflow-visible ${className}`}
      role="img"
      aria-label={`Rosto robótico no estado ${mood}`}
      data-testid="robot-face-svg"
      data-mood={mood}
      data-speaking={speaking ? 'true' : 'false'}
    >
      <defs>
        <radialGradient id={`bip-glow-${mood}`} cx="50%" cy="46%" r="54%">
          <stop offset="0%" stopColor={colors.glow} stopOpacity="0.28" />
          <stop offset="65%" stopColor={colors.glow} stopOpacity="0.08" />
          <stop offset="100%" stopColor={colors.glow} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`bip-eye-${mood}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="26%" stopColor={colors.primary} stopOpacity="1" />
          <stop offset="100%" stopColor={colors.glow} stopOpacity="1" />
        </linearGradient>
      </defs>

      {/* Main head/face group with damped spring gravity fall, tilt & breathing */}
      <g
        ref={faceRef}
        style={{ transformOrigin: '160px 118px', willChange: 'transform' }}
        className={mood === 'sleepy' ? '' : 'bip-face-pop'}
      >
        {/* Soft breathing ambient AMOLED halo */}
        <ellipse
          className={speaking ? 'bip-halo-talk' : 'bip-halo-breathe'}
          cx="160"
          cy="108"
          rx="132"
          ry="90"
          fill={`url(#bip-glow-${mood})`}
        />

        {/* Side acoustic/ear pods that pulse warmly when talking */}
        <g>
          <rect
            x="24"
            y="76"
            width="12"
            height="56"
            rx="6"
            fill={colors.primary}
            opacity={speaking ? '0.6' : '0.24'}
            className={speaking ? 'bip-eq-bar-1' : 'bip-ear-idle'}
          />
          <rect
            x="284"
            y="76"
            width="12"
            height="56"
            rx="6"
            fill={colors.primary}
            opacity={speaking ? '0.6' : '0.24'}
            className={speaking ? 'bip-eq-bar-2' : 'bip-ear-idle'}
          />
        </g>

        {/* Antenna beacon with soft pulse ring when listening/speaking/thinking */}
        <g className={mood === 'sleepy' ? 'opacity-45' : 'bip-antenna-sway'}>
          <line
            x1="160"
            y1="23"
            x2="160"
            y2="40"
            stroke={colors.primary}
            strokeWidth="2.8"
            strokeLinecap="round"
            opacity="0.52"
          />
          {(speaking || mood === 'listening' || mood === 'thinking') && (
            <circle
              className="bip-antenna-ring"
              cx="160"
              cy="18"
              r="9"
              fill="none"
              stroke={colors.primary}
              strokeWidth="2"
            />
          )}
          <circle cx="160" cy="18" r="5.5" fill={colors.primary} opacity="0.92" />
          <circle cx="158.3" cy="16.2" r="1.8" fill="#FFFFFF" opacity="0.85" />
        </g>
        <g
          className={
            mood === 'sleepy'
              ? 'bip-sleep-breathe'
              : mood === 'laughing'
                ? 'bip-giggle'
                : mood === 'excited'
                  ? 'bip-bounce-joy'
                  : mood === 'dancing'
                    ? 'bip-dance-groove'
                    : mood === 'surprised'
                      ? 'bip-surprise-pop'
                      : mood === 'dizzy'
                        ? 'bip-dizzy-wobble'
                        : 'bip-float'
          }
        >
          {/* Soft blushing cheeks */}
          {mood !== 'sleepy' && (
            <g
              className="bip-cheek-pulse"
              opacity={
                mood === 'happy' ||
                mood === 'laughing' ||
                mood === 'excited' ||
                mood === 'dancing' ||
                mood === 'wink' ||
                speaking
                  ? '0.58'
                  : '0.24'
              }
            >
              <ellipse cx="68" cy="134" rx="20" ry="11" fill={colors.cheek} />
              <ellipse cx="252" cy="134" rx="20" ry="11" fill={colors.cheek} />
            </g>
          )}

          {/* Eye container driven by smooth spring-damped gaze */}
          <g ref={eyesRef} style={{ willChange: 'transform' }}>
            {mood === 'laughing' ? (
              <g stroke={colors.primary} strokeWidth="14" strokeLinecap="round" fill="none">
                <path d="M 74 104 Q 104 62 134 104" />
                <path d="M 186 104 Q 216 62 246 104" />
              </g>
            ) : mood === 'excited' ? (
              <g>
                {/* Twinkling golden star eyes */}
                <path
                  className="bip-twinkle-1"
                  d="M 104 54 L 114 80 L 142 82 L 120 100 L 127 128 L 104 112 L 81 128 L 88 100 L 66 82 L 94 80 Z"
                  fill="#FDE047"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <path
                  className="bip-twinkle-2"
                  d="M 216 54 L 226 80 L 254 82 L 232 100 L 239 128 L 216 112 L 193 128 L 200 100 L 178 82 L 206 80 Z"
                  fill="#FDE047"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <circle className="bip-twinkle-3" cx="50" cy="56" r="5" fill="#FEF08A" />
                <circle className="bip-twinkle-1" cx="272" cy="52" r="6" fill="#38BDF8" />
                <circle className="bip-twinkle-2" cx="266" cy="118" r="4" fill="#FB7185" />
              </g>
            ) : mood === 'dancing' ? (
              <g>
                <g stroke={colors.primary} strokeWidth="13" strokeLinecap="round" fill="none">
                  <path d="M 74 102 Q 104 64 134 102" />
                  <path d="M 186 102 Q 216 64 246 102" />
                </g>
                <text
                  className="bip-note-1"
                  x="44"
                  y="74"
                  fill="#67E8F9"
                  fontSize="26"
                  fontWeight="700"
                >
                  ♪
                </text>
                <text
                  className="bip-note-2"
                  x="252"
                  y="68"
                  fill="#FDE047"
                  fontSize="24"
                  fontWeight="700"
                >
                  ♫
                </text>
              </g>
            ) : mood === 'surprised' ? (
              <g>
                <ellipse cx="104" cy="92" rx="34" ry="44" fill={`url(#bip-eye-${mood})`} />
                <ellipse cx="216" cy="92" rx="34" ry="44" fill={`url(#bip-eye-${mood})`} />
                <circle cx="94" cy="74" r="11" fill="#FFFFFF" opacity="0.96" />
                <circle cx="114" cy="106" r="5" fill="#FFFFFF" opacity="0.72" />
                <circle cx="206" cy="74" r="11" fill="#FFFFFF" opacity="0.96" />
                <circle cx="226" cy="106" r="5" fill="#FFFFFF" opacity="0.72" />
              </g>
            ) : mood === 'wink' ? (
              <g>
                {/* Playful winking left eye */}
                <path
                  d="M 72 98 Q 104 72 134 100"
                  stroke={colors.primary}
                  strokeWidth="12"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Bright right eye */}
                <rect x="180" y="54" width="72" height="82" rx="36" fill={`url(#bip-eye-${mood})`} />
                <circle cx="206" cy="78" r="12" fill="#FFFFFF" opacity="0.95" />
                <circle cx="229" cy="96" r="5" fill="#FFFFFF" opacity="0.7" />
                {/* Cute floating heart */}
                <path
                  className="bip-heart-float"
                  d="M 272 56 C 272 48 260 44 256 54 C 252 44 240 48 240 56 C 240 66 256 76 256 76 C 256 76 272 66 272 56 Z"
                  fill="#FB7185"
                />
              </g>
            ) : mood === 'dizzy' ? (
              <g>
                {/* Orbiting dizzy golden stars above head */}
                <g className="bip-dizzy-orbit-1">
                  <path
                    d="M 114 26 L 117 34 L 125 35 L 119 40 L 121 48 L 114 43 L 107 48 L 109 40 L 103 35 L 111 34 Z"
                    fill="#FDE047"
                  />
                </g>
                <g className="bip-dizzy-orbit-2">
                  <path
                    d="M 114 28 L 116.5 34 L 123 35 L 118 39 L 119.5 45 L 114 41 L 108.5 45 L 110 39 L 105 35 L 111.5 34 Z"
                    fill="#38BDF8"
                  />
                </g>
                {/* Left spinning spiral eye */}
                <circle cx="104" cy="94" r="36" fill="rgba(250, 204, 21, 0.14)" stroke={colors.primary} strokeWidth="5" />
                <g className="bip-dizzy-spin">
                  <path
                    d="M 104 94 C 104 86 114 86 114 94 C 114 106 92 106 92 94 C 92 78 122 76 126 94 C 129 114 84 120 79 94"
                    fill="none"
                    stroke={colors.primary}
                    strokeWidth="6.5"
                    strokeLinecap="round"
                  />
                </g>
                {/* Right spinning spiral eye (counter-rotating) */}
                <circle cx="216" cy="94" r="36" fill="rgba(251, 146, 60, 0.14)" stroke={colors.primary} strokeWidth="5" />
                <g className="bip-dizzy-spin-rev">
                  <path
                    d="M 216 94 C 216 86 226 86 226 94 C 226 106 204 106 204 94 C 204 78 234 76 238 94 C 241 114 196 120 191 94"
                    fill="none"
                    stroke={colors.primary}
                    strokeWidth="6.5"
                    strokeLinecap="round"
                  />
                </g>
              </g>
            ) : mood === 'happy' ? (
              <g className="bip-blink-smooth">
                <rect x="68" y="54" width="72" height="82" rx="36" fill={`url(#bip-eye-${mood})`} />
                <rect x="180" y="54" width="72" height="82" rx="36" fill={`url(#bip-eye-${mood})`} />
                <circle cx="94" cy="78" r="12" fill="#FFFFFF" opacity="0.94" />
                <circle cx="117" cy="96" r="5" fill="#FFFFFF" opacity="0.68" />
                <circle cx="206" cy="78" r="12" fill="#FFFFFF" opacity="0.94" />
                <circle cx="229" cy="96" r="5" fill="#FFFFFF" opacity="0.68" />
              </g>
            ) : mood === 'sleepy' ? (
              <g>
                <g stroke={colors.primary} strokeWidth="10" strokeLinecap="round" fill="none">
                  <path d="M 76 104 Q 104 118 132 104" />
                  <path d="M 188 104 Q 216 118 244 104" />
                </g>
                <text
                  className="bip-zzz-1"
                  x="240"
                  y="66"
                  fill="#CBD5E1"
                  fontSize="22"
                  fontWeight="700"
                  fontFamily="Bricolage Grotesque, sans-serif"
                >
                  z
                </text>
                <text
                  className="bip-zzz-2"
                  x="262"
                  y="44"
                  fill="#94A3B8"
                  fontSize="16"
                  fontWeight="700"
                  fontFamily="Bricolage Grotesque, sans-serif"
                >
                  z
                </text>
              </g>
            ) : mood === 'curious' ? (
              <g className="bip-blink-smooth">
                <path
                  d="M 74 50 Q 104 34 134 46"
                  stroke={colors.primary}
                  strokeWidth="6"
                  strokeLinecap="round"
                  fill="none"
                  opacity="0.78"
                />
                <rect x="68" y="62" width="68" height="72" rx="34" fill={`url(#bip-eye-${mood})`} />
                <rect x="182" y="48" width="74" height="90" rx="37" fill={`url(#bip-eye-${mood})`} />
                <circle cx="92" cy="82" r="9.5" fill="#FFFFFF" opacity="0.92" />
                <circle cx="208" cy="74" r="12.5" fill="#FFFFFF" opacity="0.95" />
                <circle cx="230" cy="96" r="5" fill="#FFFFFF" opacity="0.68" />
              </g>
            ) : mood === 'thinking' ? (
              <g>
                <rect x="70" y="72" width="68" height="54" rx="27" fill={`url(#bip-eye-${mood})`} />
                <rect x="182" y="72" width="68" height="54" rx="27" fill={`url(#bip-eye-${mood})`} />
                <circle cx="114" cy="90" r="8.5" fill="#FFFFFF" opacity="0.92" />
                <circle cx="226" cy="90" r="8.5" fill="#FFFFFF" opacity="0.92" />
                <circle className="bip-dot-1" cx="252" cy="52" r="5" fill="#C4B5FD" />
                <circle className="bip-dot-2" cx="268" cy="43" r="6" fill="#A78BFA" />
                <circle className="bip-dot-3" cx="286" cy="34" r="7" fill="#DDD6FE" />
              </g>
            ) : mood === 'shield' ? (
              <g>
                <rect x="70" y="66" width="68" height="66" rx="30" fill={`url(#bip-eye-${mood})`} />
                <rect x="182" y="66" width="68" height="66" rx="30" fill={`url(#bip-eye-${mood})`} />
                <circle cx="94" cy="88" r="9.5" fill="#FFFFFF" opacity="0.92" />
                <circle cx="206" cy="88" r="9.5" fill="#FFFFFF" opacity="0.92" />
                <g className="bip-shield-pop">
                  <path
                    d="M 160 112 L 176 118 V 131 C 176 142 169 150 160 154 C 151 150 144 142 144 131 V 118 Z"
                    fill="#05070B"
                    stroke="#FDE68A"
                    strokeWidth="3.5"
                  />
                  <path
                    d="M 154 132 L 158.5 136.5 L 167 128"
                    stroke="#FDE68A"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </g>
              </g>
            ) : mood === 'listening' ? (
              <g className="bip-blink-smooth">
                <rect x="66" y="54" width="76" height="86" rx="38" fill={`url(#bip-eye-${mood})`} />
                <rect x="178" y="54" width="76" height="86" rx="38" fill={`url(#bip-eye-${mood})`} />
                <circle cx="94" cy="78" r="12.5" fill="#FFFFFF" opacity="0.94" />
                <circle cx="206" cy="78" r="12.5" fill="#FFFFFF" opacity="0.94" />
              </g>
            ) : (
              <g className="bip-blink-smooth">
                <rect x="70" y="56" width="70" height="80" rx="35" fill={`url(#bip-eye-${mood})`} />
                <rect x="180" y="56" width="70" height="80" rx="35" fill={`url(#bip-eye-${mood})`} />
                <circle cx="94" cy="80" r="11.5" fill="#FFFFFF" opacity="0.92" />
                <circle cx="114" cy="98" r="4.5" fill="#FFFFFF" opacity="0.62" />
                <circle cx="204" cy="80" r="11.5" fill="#FFFFFF" opacity="0.92" />
                <circle cx="224" cy="98" r="4.5" fill="#FFFFFF" opacity="0.62" />
              </g>
            )}
          </g>

          {/* Expressive mouth / fluid audio-reactive lip-sync wave */}
          {speaking && mood !== 'sleepy' ? (
            <g className="bip-voice-bars" fill={colors.mouth}>
              <rect className="bip-talk-bar-1" x="122" y="156" width="10" height="22" rx="5" />
              <rect className="bip-talk-bar-2" x="139" y="150" width="10" height="34" rx="5" />
              <rect className="bip-talk-bar-3" x="155" y="146" width="10" height="42" rx="5" />
              <rect className="bip-talk-bar-4" x="171" y="150" width="10" height="34" rx="5" />
              <rect className="bip-talk-bar-5" x="188" y="156" width="10" height="22" rx="5" />
            </g>
          ) : mood === 'shield' ? (
            <path
              d="M 136 172 Q 160 182 184 172"
              stroke={colors.mouth}
              strokeWidth="8"
              strokeLinecap="round"
              fill="none"
            />
          ) : mood === 'laughing' || mood === 'excited' ? (
            <path
              d="M 118 148 Q 160 204 202 148 Z"
              fill={colors.mouth}
              stroke={colors.primary}
              strokeWidth="4"
              strokeLinejoin="round"
            />
          ) : mood === 'dancing' ? (
            <path
              d="M 122 154 Q 160 194 198 154"
              stroke={colors.mouth}
              strokeWidth="9.5"
              strokeLinecap="round"
              fill="none"
            />
          ) : mood === 'surprised' ? (
            <ellipse
              cx="160"
              cy="168"
              rx="15"
              ry="18"
              fill="#05070B"
              stroke={colors.mouth}
              strokeWidth="7"
            />
          ) : mood === 'wink' ? (
            <path
              d="M 128 158 Q 162 188 194 152"
              stroke={colors.mouth}
              strokeWidth="8.5"
              strokeLinecap="round"
              fill="none"
            />
          ) : mood === 'dizzy' ? (
            <path
              d="M 122 168 Q 138 154 150 168 T 178 168 T 198 162"
              stroke={colors.mouth}
              strokeWidth="8"
              strokeLinecap="round"
              fill="none"
            />
          ) : mood === 'thinking' ? (
            <circle cx="160" cy="166" r="9" fill={colors.mouth} className="bip-halo-breathe" />
          ) : mood === 'sleepy' ? (
            <path
              d="M 146 164 Q 160 172 174 164"
              stroke={colors.mouth}
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
            />
          ) : mood === 'curious' ? (
            <path
              d="M 134 166 Q 158 158 184 168"
              stroke={colors.mouth}
              strokeWidth="8"
              strokeLinecap="round"
              fill="none"
            />
          ) : mood === 'happy' ? (
            <path
              d="M 124 156 Q 160 190 196 156"
              stroke={colors.mouth}
              strokeWidth="9"
              strokeLinecap="round"
              fill="none"
            />
          ) : mood === 'listening' ? (
            <ellipse cx="160" cy="166" rx="18" ry="12" fill={colors.mouth} className="bip-halo-breathe" />
          ) : (
            <path
              d="M 130 160 Q 160 180 190 160"
              stroke={colors.mouth}
              strokeWidth="8"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </g>
      </g>
    </svg>
  );
}
