import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  HardDrive,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RobotMood, SdVideo } from '../types/assistant.ts';
import { gravityToBezelTransform, type GravityVector } from '../utils/imuPhysics.ts';
import type { GameHighScores, MiniGameId } from '../utils/miniGames.ts';
import { formatDuration, getSubtitleForProgress } from '../utils/sdLibrary.ts';
import { playTapSparkleSound } from '../utils/soundFx.ts';
import { AmoledGameStage } from './AmoledGameStage.tsx';
import { RobotFaceSvg } from './RobotFaceSvg.tsx';

interface AmoledSimulatorProps {
  assistantName: string;
  childName: string;
  mood: RobotMood;
  caption: string;
  isLoading: boolean;
  isListening?: boolean;
  isFollowUpListening?: boolean;
  micLevel?: number;
  isTranscribing?: boolean;
  isSpeaking: boolean;
  isTtsLoading?: boolean;
  sdMounted: boolean;
  activeVideo: SdVideo | null;
  activeGame: MiniGameId | null;
  highScores: GameHighScores;
  gravity?: GravityVector;
  isShaking?: boolean;
  onStopVideo: () => void;
  onStopGame: () => void;
  onOpenSdLibrary: () => void;
  onOpenGames: () => void;
  onFinishGameScore: (gameId: MiniGameId, value: number, mood: RobotMood, summary: string) => void;
  onTapFaceToTalk: () => void;
  onQuickSleep: () => void;
  onFilterTap: () => void;
  brightness: number;
  onChangeBrightness: (value: number) => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
}

const MOOD_LABEL_PT: Record<RobotMood, string> = {
  idle: 'Pronto',
  listening: 'Ouvindo',
  thinking: 'Pensando',
  happy: 'Feliz',
  curious: 'Curioso',
  laughing: 'Rindo',
  excited: 'Estrelado',
  dancing: 'Dançando',
  surprised: 'Surpreso',
  wink: 'Piscando',
  dizzy: 'Tontinho',
  shield: 'Escudo ativo',
  sleepy: 'Descansando',
};

interface SparkleBurst {
  id: number;
  xPct: number;
  yPct: number;
  dx: number;
  dy: number;
  color: string;
}

const SPARKLE_COLORS = ['#FDE047', '#38BDF8', '#34D399', '#FB7185', '#C4B5FD'];

export function AmoledSimulator({
  assistantName,
  childName,
  mood,
  caption,
  isLoading,
  isListening = false,
  isFollowUpListening = false,
  micLevel = 0,
  isTranscribing = false,
  isSpeaking,
  isTtsLoading = false,
  sdMounted,
  activeVideo,
  activeGame,
  highScores,
  gravity = { x: 0, y: 0 },
  isShaking = false,
  onStopVideo,
  onStopGame,
  onOpenSdLibrary,
  onOpenGames,
  onFinishGameScore,
  onTapFaceToTalk,
  onQuickSleep,
  onFilterTap,
  brightness,
  onChangeBrightness,
  voiceEnabled,
  onToggleVoice,
}: AmoledSimulatorProps) {
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [videoProgress, setVideoProgress] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [lookTarget, setLookTarget] = useState({ x: 0, y: 0 });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [sparkles, setSparkles] = useState<SparkleBurst[]>([]);
  const sparkleIdRef = useRef(1);
  const swipeStartYRef = useRef<number | null>(null);
  const swipeModeRef = useRef<'open' | 'close' | null>(null);

  const triggerSparkleBurst = (xPct = 50, yPct = 46) => {
    const batch: SparkleBurst[] = Array.from({ length: 6 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 6 + (Math.random() - 0.5) * 0.4;
      const dist = 34 + Math.random() * 26;
      return {
        id: sparkleIdRef.current++,
        xPct,
        yPct,
        dx: Math.round(Math.cos(angle) * dist),
        dy: Math.round(Math.sin(angle) * dist),
        color: SPARKLE_COLORS[i % SPARKLE_COLORS.length],
      };
    });
    setSparkles((prev) => [...prev.slice(-12), ...batch]);
    window.setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setSparkles((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 680);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width && rect.height) {
      const x = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
      const y = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
      setLookTarget({ x, y });
    }

    if (swipeStartYRef.current !== null && swipeModeRef.current) {
      const deltaY = e.clientY - swipeStartYRef.current;
      if (swipeModeRef.current === 'open') {
        setDragOffset(Math.max(0, Math.min(260, deltaY)));
      } else {
        setDragOffset(Math.min(0, Math.max(-260, deltaY)));
      }
    }
  };

  const handlePointerLeave = () => {
    setLookTarget({ x: 0, y: 0 });
    if (swipeStartYRef.current !== null) {
      swipeStartYRef.current = null;
      swipeModeRef.current = null;
      setDragOffset(0);
    }
  };

  const handleScreenPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const localY = e.clientY - rect.top;
    if (!drawerOpen && localY <= 58) {
      swipeStartYRef.current = e.clientY;
      swipeModeRef.current = 'open';
    } else if (drawerOpen && localY >= 160) {
      swipeStartYRef.current = e.clientY;
      swipeModeRef.current = 'close';
    }
  };

  const handleScreenPointerUp = () => {
    if (swipeStartYRef.current !== null && swipeModeRef.current) {
      if (swipeModeRef.current === 'open' && dragOffset > 52) {
        setDrawerOpen(true);
      } else if (swipeModeRef.current === 'close' && dragOffset < -46) {
        setDrawerOpen(false);
      }
    }
    swipeStartYRef.current = null;
    swipeModeRef.current = null;
    setDragOffset(0);
  };

  useEffect(() => {
    setVideoProgress(0);
    setVideoPlaying(true);
    setImgError(false);
    if (activeVideo) setDrawerOpen(false);
  }, [activeVideo?.id]);

  useEffect(() => {
    if (activeGame) setDrawerOpen(false);
  }, [activeGame]);

  useEffect(() => {
    if (!activeVideo || !videoPlaying) return;
    const timer = window.setInterval(() => {
      setVideoProgress((prev) => {
        if (prev + 1 >= activeVideo.durationSec) {
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeVideo, videoPlaying]);

  const nowTime = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const currentSubtitle = activeVideo
    ? getSubtitleForProgress(activeVideo.subtitles, videoProgress, activeVideo.durationSec)
    : '';

  // Compute live drawer translation for buttery drag feedback
  const drawerTransform = drawerOpen
    ? `translateY(${Math.min(0, dragOffset)}px)`
    : dragOffset > 0
      ? `translateY(calc(-100% + ${dragOffset}px))`
      : 'translateY(-100%)';

  const bezelTilt = gravityToBezelTransform(gravity);
  const tiltMagnitude = Math.min(1, Math.hypot(gravity.x, gravity.y));
  const bezelScale = 1 - tiltMagnitude * 0.08;

  return (
    <div className="flex flex-col items-center pt-2 pb-1">
      {/* Realistic physical bezel of Waveshare ESP32-S3-Touch-AMOLED-2.16 with live 3D gyro tilt */}
      <div
        className={`w-full max-w-[440px] ${isShaking ? 'bip-bezel-shake' : ''}`}
        style={{
          transform: isShaking
            ? undefined
            : `perspective(920px) scale(${bezelScale.toFixed(3)}) rotateY(${bezelTilt.rotateY.toFixed(2)}deg) rotateX(${bezelTilt.rotateX.toFixed(2)}deg) rotateZ(${bezelTilt.rotateZ.toFixed(2)}deg)`,
          transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        }}
        data-testid="amoled-bezel-tilt"
        data-tilt-x={gravity.x.toFixed(2)}
        data-tilt-y={gravity.y.toFixed(2)}
      >
        <div className="relative w-full rounded-[36px] sm:rounded-[46px] bg-gradient-to-b from-[#2A2F38] via-[#1C2028] to-[#13161C] p-3.5 sm:p-5 shadow-[0_28px_60px_-18px_rgba(15,23,42,0.45),inset_0_1px_1px_rgba(255,255,255,0.22)]">
        {/* Side physical button cues (Power/KEY3) */}
        <div
          aria-hidden="true"
          className="absolute -right-[5px] top-28 h-14 w-[5px] rounded-r-sm bg-[#3A414E] shadow-sm"
        />
        <div
          aria-hidden="true"
          className="absolute -right-[5px] top-48 h-10 w-[5px] rounded-r-sm bg-[#323845] shadow-sm"
        />

        {/* Inner true-black 1:1 (480x480) AMOLED canvas */}
        <div
          className="relative aspect-square w-full overflow-hidden rounded-[26px] sm:rounded-[32px] bg-[#05070B] ring-1 ring-white/10 touch-none"
          style={{ filter: `brightness(${Math.max(0.55, Math.min(1.12, brightness / 100))})` }}
          onPointerDown={handleScreenPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handleScreenPointerUp}
          onPointerCancel={handlePointerLeave}
          onPointerLeave={handlePointerLeave}
          data-testid="amoled-screen"
        >
          {activeGame ? (
            <AmoledGameStage
              gameId={activeGame}
              childName={childName}
              soundEnabled={voiceEnabled}
              highScores={highScores}
              onExit={onStopGame}
              onFinishScore={onFinishGameScore}
            />
          ) : activeVideo ? (
            <div className="relative flex h-full w-full flex-col bg-[#05070B]">
              {!imgError && activeVideo.thumbnailUrl ? (
                <img
                  src={activeVideo.thumbnailUrl}
                  alt={activeVideo.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className={`absolute inset-0 h-full w-full object-cover ${videoPlaying ? 'bip-kenburns' : ''}`}
                />
              ) : (
                <div
                  className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center"
                  style={{
                    background: `radial-gradient(circle at 50% 40%, ${activeVideo.accentColor}44, #05070B 72%)`,
                  }}
                >
                  <HardDrive className="mb-3 h-12 w-12 text-white/80" />
                  <p className="font-display text-lg font-semibold text-white">
                    {activeVideo.title}
                  </p>
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/80 via-black/40 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/90 via-black/65 to-transparent" />

              <div className="relative z-10 flex items-center justify-between px-4 pt-3.5 text-white">
                <button
                  type="button"
                  onClick={onStopVideo}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-black/55 px-3 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  aria-label="Voltar para o rosto do robô"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Rosto
                </button>
                <span className="font-mono text-[11px] tabular-nums text-white/90">
                  SD · {activeVideo.resolution} · {activeVideo.fps} fps
                </span>
              </div>

              <div className="relative z-10 mt-auto px-4 pb-4">
                <p className="mb-1 text-center text-xs font-medium text-teal-200">
                  {activeVideo.title}
                </p>
                <p
                  className="mb-3 text-center text-[13px] font-medium leading-snug text-white"
                  data-testid="video-subtitle"
                >
                  {currentSubtitle}
                </p>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setVideoPlaying((p) => !p)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#05070B] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    aria-label={videoPlaying ? 'Pausar vídeo' : 'Reproduzir vídeo'}
                  >
                    {videoPlaying ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                    )}
                  </button>

                  <label className="sr-only" htmlFor="amoled-video-seek">
                    Progresso do vídeo
                  </label>
                  <input
                    id="amoled-video-seek"
                    type="range"
                    min={0}
                    max={activeVideo.durationSec}
                    value={videoProgress}
                    onChange={(e) => setVideoProgress(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer accent-teal-400"
                  />

                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/90">
                    {formatDuration(videoProgress)} / {formatDuration(activeVideo.durationSec)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative flex h-full w-full flex-col px-3.5 pt-2.5 pb-4 sm:px-4 sm:pt-3 sm:pb-5 text-slate-100">
              {/* Minimal top edge pull-down trigger (swipe down or click) */}
              <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-medium text-slate-200">{assistantName}</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen((o) => !o)}
                  className="group inline-flex flex-col items-center justify-center px-3 py-1 rounded-full hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-teal-400"
                  aria-expanded={drawerOpen}
                  aria-label="Abrir configurações deslizando para baixo"
                  title="Deslize do topo para baixo ou clique para abrir configurações"
                >
                  <span className="h-1 w-10 rounded-full bg-white/30 transition-colors group-hover:bg-teal-300" />
                  <ChevronDown className="mt-0.5 h-3 w-3 text-white/35 transition-colors group-hover:text-teal-300" />
                </button>
                <span className="font-mono tabular-nums text-slate-300">{nowTime}</span>
              </div>

              {/* Clean full-screen expressive face — tap face to listen, send, or pause! */}
              <button
                type="button"
                onClick={(e) => {
                  if (drawerOpen) {
                    setDrawerOpen(false);
                    return;
                  }
                  const rect = e.currentTarget.getBoundingClientRect();
                  const xPct = rect.width ? ((e.clientX - rect.left) / rect.width) * 100 : 50;
                  const yPct = rect.height ? ((e.clientY - rect.top) / rect.height) * 100 : 46;
                  triggerSparkleBurst(
                    Number.isFinite(xPct) && xPct > 0 ? xPct : 50,
                    Number.isFinite(yPct) && yPct > 0 ? yPct : 46
                  );
                  playTapSparkleSound(voiceEnabled);
                  onTapFaceToTalk();
                }}
                disabled={isLoading || isTranscribing}
                className={`group relative my-1 flex flex-1 w-full items-center justify-center rounded-2xl transition-shadow duration-150 focus-visible:outline-2 focus-visible:outline-teal-400 ${
                  isListening
                    ? isFollowUpListening
                      ? 'ring-2 ring-cyan-400/80'
                      : 'ring-2 ring-teal-400/80'
                    : ''
                }`}
                style={
                  isListening
                    ? {
                        boxShadow: `0 0 ${Math.round(20 + micLevel * 38)}px rgba(${isFollowUpListening ? '34,211,238' : '45,212,191'},${(0.22 + micLevel * 0.42).toFixed(2)})`,
                      }
                    : undefined
                }
                aria-label={
                  isListening
                    ? `Parar de ouvir ${childName} e responder`
                    : isTranscribing
                      ? 'Entendendo a pergunta'
                      : isSpeaking
                        ? 'Tocar no rosto para pausar a fala'
                        : `Tocar no rosto do ${assistantName} para falar`
                }
                aria-pressed={isListening}
                data-testid="tap-face-button"
              >
                <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                  {sparkles.map((sp) => (
                    <span
                      key={sp.id}
                      className="bip-tap-particle absolute h-2.5 w-2.5 rounded-full"
                      style={{
                        left: `${sp.xPct}%`,
                        top: `${sp.yPct}%`,
                        backgroundColor: sp.color,
                        boxShadow: `0 0 8px ${sp.color}`,
                        ['--dx' as string]: `${sp.dx}px`,
                        ['--dy' as string]: `${sp.dy}px`,
                      }}
                    />
                  ))}
                </div>
                <div className="w-[88%] sm:w-[92%] max-w-[332px] transition-transform duration-200 group-active:scale-95">
                  <RobotFaceSvg
                    mood={
                      isLoading || isTranscribing
                        ? 'thinking'
                        : isListening
                          ? 'listening'
                          : mood
                    }
                    speaking={isSpeaking}
                    lookTarget={lookTarget}
                    gravity={gravity}
                  />
                </div>
              </button>

              {/* Soft readable subtitle caption (no button dock clutter!) */}
              <div className="px-2 text-center">
                {isListening && (
                  <div
                    className="mb-1.5 flex items-end justify-center gap-1 h-4"
                    aria-hidden="true"
                    data-testid="live-mic-bars"
                  >
                    {[0.55, 1, 0.85, 0.45].map((weight, idx) => {
                      const heightPct = Math.max(22, Math.min(100, Math.round(22 + micLevel * weight * 78)));
                      return (
                        <span
                          key={idx}
                          className={`w-1 rounded-full transition-all duration-100 ${
                            isFollowUpListening ? 'bg-cyan-300' : 'bg-teal-300'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      );
                    })}
                  </div>
                )}
                <p
                  className="line-clamp-3 text-xs sm:text-[13.5px] leading-snug text-slate-100/95"
                  data-testid="amoled-caption"
                >
                  {isListening
                    ? isFollowUpListening
                      ? `Sua vez, ${childName}! Pode responder...`
                      : `Estou ouvindo, ${childName}! Pode falar que eu respondo quando você parar.`
                    : isTranscribing
                      ? 'Entendendo a sua pergunta...'
                      : isLoading
                        ? `${assistantName} está pensando...`
                        : caption}
                </p>
                <p className="mt-1.5 text-[10.5px] text-slate-400/90" data-testid="amoled-hint">
                  {isListening
                    ? isFollowUpListening
                      ? 'Aguardando resposta · silêncio encerra'
                      : 'Ouvindo · para sozinho no silêncio'
                    : isTranscribing
                      ? 'Entendendo áudio...'
                      : isTtsLoading
                        ? 'Preparando a voz...'
                        : isSpeaking
                          ? 'Falando · depois vou te ouvir'
                          : `${MOOD_LABEL_PT[isLoading ? 'thinking' : mood]} · Toque no rosto para falar`}
                </p>
              </div>
            </div>
          )}

          {/* Swipe-down translucent settings & tools shade (hidden until dragged/tapped from top) */}
          <div
            className={`absolute inset-x-0 top-0 z-20 flex flex-col justify-between rounded-b-[28px] bg-[#0B111B]/95 px-4 pt-3.5 pb-4 text-slate-100 backdrop-blur-md ring-1 ring-white/10 ${
              swipeStartYRef.current !== null ? '' : 'transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
            }`}
            style={{ transform: drawerTransform }}
            aria-hidden={!drawerOpen}
            data-testid="amoled-quick-drawer"
          >
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-medium text-white">Ajustes rápidos</span>
              <span className="font-mono text-[11px] text-slate-400">
                {sdMounted ? 'SD pronto' : 'Sem SD'} · {nowTime}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                tabIndex={drawerOpen ? 0 : -1}
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenGames();
                }}
                className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-500/20 px-3 text-xs font-semibold text-teal-200 ring-1 ring-teal-400/30 transition-colors hover:bg-teal-500/30"
              >
                <Gamepad2 className="h-4 w-4 shrink-0" />
                <span>Mini jogos do {assistantName}</span>
              </button>

              <button
                type="button"
                tabIndex={drawerOpen ? 0 : -1}
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenSdLibrary();
                }}
                className="flex h-11 items-center gap-2.5 rounded-xl bg-white/[0.08] px-3 text-left text-xs font-medium text-white transition-colors hover:bg-white/[0.15]"
              >
                <HardDrive className="h-4 w-4 text-sky-300 shrink-0" />
                <span>Vídeos SD</span>
              </button>

              <button
                type="button"
                tabIndex={drawerOpen ? 0 : -1}
                onClick={() => {
                  setDrawerOpen(false);
                  onFilterTap();
                }}
                className="flex h-11 items-center gap-2.5 rounded-xl bg-white/[0.08] px-3 text-left text-xs font-medium text-white transition-colors hover:bg-white/[0.15]"
              >
                <ShieldCheck className="h-4 w-4 text-amber-300 shrink-0" />
                <span>Filtro parental</span>
              </button>

              <button
                type="button"
                tabIndex={drawerOpen ? 0 : -1}
                onClick={() => {
                  setDrawerOpen(false);
                  onQuickSleep();
                }}
                className="flex h-11 items-center gap-2.5 rounded-xl bg-white/[0.08] px-3 text-left text-xs font-medium text-white transition-colors hover:bg-white/[0.15]"
              >
                <Sparkles className="h-4 w-4 text-purple-300 shrink-0" />
                <span>{mood === 'sleepy' ? 'Acordar' : 'Modo soneca'}</span>
              </button>

              <button
                type="button"
                tabIndex={drawerOpen ? 0 : -1}
                onClick={onToggleVoice}
                className="flex h-12 items-center gap-2.5 rounded-xl bg-white/[0.08] px-3 text-left text-xs font-medium text-white transition-colors hover:bg-white/[0.15]"
              >
                {voiceEnabled ? (
                  <>
                    <Volume2 className="h-4 w-4 text-teal-300 shrink-0" />
                    <span>Voz ligada</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-4 w-4 text-slate-400 shrink-0" />
                    <span>Voz muda</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-3.5 flex items-center gap-2.5 rounded-xl bg-white/[0.06] px-3 py-2">
              <Sun className="h-4 w-4 text-amber-200 shrink-0" />
              <label htmlFor="drawer-brightness" className="sr-only">
                Brilho da tela
              </label>
              <input
                id="drawer-brightness"
                type="range"
                tabIndex={drawerOpen ? 0 : -1}
                min={55}
                max={110}
                value={brightness}
                onChange={(e) => onChangeBrightness(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-teal-400"
              />
              <span className="w-9 text-right font-mono text-[11px] tabular-nums text-slate-200">
                {brightness}%
              </span>
            </div>

            <button
              type="button"
              tabIndex={drawerOpen ? 0 : -1}
              onClick={() => setDrawerOpen(false)}
              className="mt-3 flex h-7 w-full items-center justify-center gap-1 rounded-full text-[11px] text-slate-400 hover:bg-white/[0.06] hover:text-white"
              aria-label="Fechar configurações"
            >
              <ChevronUp className="h-3.5 w-3.5" />
              Deslize para cima para fechar
            </button>
          </div>
        </div>
        </div>
      </div>

      {/* Quiet hardware caption below the bezel */}
      <div className="mt-4 flex w-full max-w-[440px] items-center justify-between px-1 text-xs text-slate-500">
        <span>Waveshare ESP32-S3 AMOLED 2.16" · 480×480</span>
        <span>Deslize do topo p/ ajustes</span>
      </div>
    </div>
  );
}
