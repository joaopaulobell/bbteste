import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Fish,
  Heart,
  Rocket,
  RotateCcw,
  Sparkles,
  Star,
  Sun,
  Trophy,
} from 'lucide-react';
import type { RobotMood } from '../types/assistant.ts';
import {
  checkSimonStep,
  createMemoryDeck,
  createNextSimonSequence,
  isMemoryGameWon,
  isMemoryPairMatch,
  SIMON_PADS,
  spawnStarTarget,
  type GameHighScores,
  type MemoryCard,
  type MemoryDifficulty,
  type MemorySymbolId,
  type MiniGameId,
  type SimonPadId,
  type StarTarget,
} from '../utils/miniGames.ts';
import {
  playMatchSound,
  playPopSound,
  playTone,
  playWinFanfare,
  playWrongSound,
} from '../utils/soundFx.ts';

interface AmoledGameStageProps {
  gameId: MiniGameId;
  childName: string;
  soundEnabled: boolean;
  highScores: GameHighScores;
  onExit: () => void;
  onFinishScore: (gameId: MiniGameId, value: number, celebrateMood: RobotMood, summary: string) => void;
}

function MemoryIcon({ symbol, color }: { symbol: MemorySymbolId; color: string }) {
  const cls = 'h-7 w-7 sm:h-8 sm:w-8';
  switch (symbol) {
    case 'estrela':
      return <Star className={cls} style={{ color }} fill={color} />;
    case 'foguete':
      return <Rocket className={cls} style={{ color }} />;
    case 'dino':
      return <Sparkles className={cls} style={{ color }} />;
    case 'peixe':
      return <Fish className={cls} style={{ color }} />;
    case 'girassol':
      return <Sun className={cls} style={{ color }} />;
    case 'coracao':
      return <Heart className={cls} style={{ color }} fill={color} />;
  }
}

function MemoryMiniGame({
  childName,
  soundEnabled,
  bestMoves,
  onExit,
  onWin,
}: {
  childName: string;
  soundEnabled: boolean;
  bestMoves: number | null;
  onExit: () => void;
  onWin: (moves: number) => void;
}) {
  const [difficulty, setDifficulty] = useState<MemoryDifficulty>('facil');
  const [cards, setCards] = useState<MemoryCard[]>(() => createMemoryDeck('facil'));
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [won, setWon] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  const startNew = useCallback((diff: MemoryDifficulty) => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    setDifficulty(diff);
    setCards(createMemoryDeck(diff));
    setFlippedIndices([]);
    setMoves(0);
    setLocked(false);
    setWon(false);
  }, []);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleCardClick = (idx: number) => {
    if (locked || won) return;
    const card = cards[idx];
    if (!card || card.flipped || card.matched) return;

    playTone(540 + idx * 18, 0.08, 0.06, 'sine', soundEnabled);

    const nextCards = cards.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    const nextFlipped = [...flippedIndices, idx];
    setCards(nextCards);
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length === 2) {
      const [firstIdx, secondIdx] = nextFlipped;
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      setLocked(true);

      if (isMemoryPairMatch(nextCards, firstIdx, secondIdx)) {
        playMatchSound(soundEnabled);
        timeoutRef.current = window.setTimeout(() => {
          const matchedDeck = nextCards.map((c, i) =>
            i === firstIdx || i === secondIdx ? { ...c, matched: true } : c
          );
          setCards(matchedDeck);
          setFlippedIndices([]);
          setLocked(false);

          if (isMemoryGameWon(matchedDeck)) {
            setWon(true);
            playWinFanfare(soundEnabled);
            onWin(nextMoves);
          }
        }, 320);
      } else {
        playWrongSound(soundEnabled);
        timeoutRef.current = window.setTimeout(() => {
          setCards((curr) =>
            curr.map((c, i) =>
              i === firstIdx || i === secondIdx ? { ...c, flipped: false } : c
            )
          );
          setFlippedIndices([]);
          setLocked(false);
        }, 720);
      }
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#05070B] p-3.5 text-slate-100" data-testid="game-memoria">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-8 items-center gap-1 rounded-full bg-white/10 px-2.5 text-[11px] font-medium text-white hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Rosto
        </button>

        <div className="flex items-center gap-1 rounded-full bg-white/[0.08] p-0.5 text-[10px]">
          <button
            type="button"
            onClick={() => startNew('facil')}
            className={`rounded-full px-2 py-0.5 font-medium transition-colors ${
              difficulty === 'facil' ? 'bg-emerald-500 text-[#05070B]' : 'text-slate-300'
            }`}
          >
            2×2
          </button>
          <button
            type="button"
            onClick={() => startNew('medio')}
            className={`rounded-full px-2 py-0.5 font-medium transition-colors ${
              difficulty === 'medio' ? 'bg-emerald-500 text-[#05070B]' : 'text-slate-300'
            }`}
          >
            4×3
          </button>
        </div>

        <span className="font-mono text-[11px] tabular-nums text-emerald-300">
          {moves} jog.
        </span>
      </div>

      {won ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center px-3 bip-card-pop">
          <Trophy className="mb-2 h-11 w-11 text-amber-300" />
          <p className="font-display text-xl font-bold text-white">
            Arrasou, {childName}!
          </p>
          <p className="mt-1 text-xs text-slate-300">
            Você achou todos os pares em <span className="font-mono font-semibold text-emerald-300">{moves}</span> jogadas.
            {bestMoves !== null && (
              <span className="block text-[11px] text-amber-200 mt-0.5">
                Recorde: {bestMoves} jogadas
              </span>
            )}
          </p>
          <button
            type="button"
            onClick={() => startNew(difficulty)}
            className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-emerald-400 px-5 text-xs font-bold text-[#05070B] hover:bg-emerald-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Jogar de novo
          </button>
        </div>
      ) : (
        <div
          className={`my-auto grid gap-2.5 px-1 ${
            difficulty === 'facil' ? 'grid-cols-2 max-w-[260px] mx-auto w-full' : 'grid-cols-4'
          }`}
        >
          {cards.map((card, idx) => {
            const revealed = card.flipped || card.matched;
            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleCardClick(idx)}
                aria-label={revealed ? `Carta ${card.label}` : `Virar carta ${idx + 1}`}
                data-testid={`memory-card-${idx}`}
                className={`flex items-center justify-center rounded-2xl transition-all duration-200 active:scale-95 ${
                  difficulty === 'facil' ? 'aspect-square' : 'aspect-square'
                } ${
                  card.matched
                    ? 'bg-emerald-500/20 ring-2 ring-emerald-400/70 bip-card-pop'
                    : revealed
                      ? 'bg-white/15 ring-2 ring-white/50 bip-card-pop'
                      : 'bg-white/[0.08] ring-1 ring-white/10 hover:bg-white/[0.14]'
                }`}
              >
                {revealed ? (
                  <MemoryIcon symbol={card.symbol} color={card.color} />
                ) : (
                  <span className="font-display text-lg font-bold text-slate-500">?</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between text-[10.5px] text-slate-400">
        <span>Memória do Bip</span>
        <span className="font-mono">
          {bestMoves !== null ? `Recorde: ${bestMoves}` : 'Sem recorde ainda'}
        </span>
      </div>
    </div>
  );
}

function StarPopMiniGame({
  childName,
  soundEnabled,
  bestScore,
  onExit,
  onWin,
}: {
  childName: string;
  soundEnabled: boolean;
  bestScore: number;
  onExit: () => void;
  onWin: (score: number) => void;
}) {
  const [phase, setPhase] = useState<'playing' | 'done'>('playing');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(20);
  const [combo, setCombo] = useState(0);
  const [stars, setStars] = useState<StarTarget[]>([]);
  const nextIdRef = useRef(1);
  const finishedRef = useRef(false);

  const startRound = useCallback(() => {
    finishedRef.current = false;
    setPhase('playing');
    setScore(0);
    setCombo(0);
    setTimeLeft(20);
    const now = Date.now();
    setStars([
      spawnStarTarget(nextIdRef.current++, now),
      spawnStarTarget(nextIdRef.current++, now),
    ]);
  }, []);

  useEffect(() => {
    startRound();
  }, [startRound]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase === 'playing' && timeLeft === 0 && !finishedRef.current) {
      finishedRef.current = true;
      setPhase('done');
      setStars([]);
      playWinFanfare(soundEnabled);
      onWin(score);
    }
  }, [phase, timeLeft, score, soundEnabled, onWin]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const spawner = window.setInterval(() => {
      const now = Date.now();
      setStars((curr) => {
        const alive = curr.filter((s) => s.expiresAt > now);
        if (alive.length < 4) {
          return [...alive, spawnStarTarget(nextIdRef.current++, now)];
        }
        return alive;
      });
    }, 680);
    return () => window.clearInterval(spawner);
  }, [phase]);

  const handlePop = (star: StarTarget) => {
    const nextCombo = combo + 1;
    setCombo(nextCombo);
    const bonus = nextCombo >= 4 ? 1 : 0;
    setScore((s) => s + star.points + bonus);
    playPopSound(soundEnabled, nextCombo);

    const now = Date.now();
    setStars((curr) => [
      ...curr.filter((item) => item.id !== star.id),
      spawnStarTarget(nextIdRef.current++, now),
    ]);
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#05070B] p-3.5 text-slate-100" data-testid="game-estrelas">
      <div className="relative z-10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-8 items-center gap-1 rounded-full bg-white/10 px-2.5 text-[11px] font-medium text-white hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Rosto
        </button>

        <span className="font-mono text-xs font-bold tabular-nums text-amber-300" data-testid="stars-score">
          {score} pts
        </span>
        <span className="font-mono text-xs tabular-nums text-sky-300">
          {timeLeft}s
        </span>
      </div>

      {phase === 'done' ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center px-3 bip-card-pop">
          <Trophy className="mb-2 h-11 w-11 text-amber-300" />
          <p className="font-display text-xl font-bold text-white">
            Brilhou, {childName}!
          </p>
          <p className="mt-1 text-xs text-slate-300">
            Você estourou <span className="font-mono font-semibold text-amber-300">{score}</span> pontos em 20 segundos!
            <span className="block text-[11px] text-sky-200 mt-0.5">
              Recorde: {Math.max(bestScore, score)} pts
            </span>
          </p>
          <button
            type="button"
            onClick={startRound}
            className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-amber-300 px-5 text-xs font-bold text-[#05070B] hover:bg-amber-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Jogar de novo
          </button>
        </div>
      ) : (
        <div className="relative flex-1">
          {stars.map((star) => (
            <button
              key={star.id}
              type="button"
              onClick={() => handlePop(star)}
              aria-label={`Estourar estrela de ${star.points} pontos`}
              data-testid="star-target"
              className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full bip-star-spawn active:scale-75 transition-transform focus-visible:outline-2 focus-visible:outline-white"
              style={{
                left: `${star.xPct}%`,
                top: `${star.yPct}%`,
                width: `${star.size}px`,
                height: `${star.size}px`,
                background: `radial-gradient(circle, ${star.color}38, transparent 72%)`,
              }}
            >
              <Star
                className={star.points > 1 ? 'h-9 w-9 bip-twinkle-1' : 'h-8 w-8'}
                style={{ color: star.color }}
                fill={star.color}
              />
              {star.points > 1 && (
                <span className="absolute -top-1 -right-1 font-mono text-[10px] font-bold text-white">
                  +3
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="relative z-10 flex items-center justify-between text-[10.5px] text-slate-400">
        <span>Estoura-Estrelas{combo >= 4 ? ' · Combo!' : ''}</span>
        <span className="font-mono">Recorde: {bestScore}</span>
      </div>
    </div>
  );
}

function SimonLightsMiniGame({
  childName,
  soundEnabled,
  bestLevel,
  onExit,
  onFinish,
}: {
  childName: string;
  soundEnabled: boolean;
  bestLevel: number;
  onExit: () => void;
  onFinish: (level: number) => void;
}) {
  const [sequence, setSequence] = useState<SimonPadId[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [activePad, setActivePad] = useState<SimonPadId | null>(null);
  const [status, setStatus] = useState<'showing' | 'input' | 'gameover'>('showing');
  const [level, setLevel] = useState(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const flashPad = useCallback(
    (padId: SimonPadId, durationMs = 340) => {
      const meta = SIMON_PADS.find((p) => p.id === padId);
      setActivePad(padId);
      if (meta) {
        playTone(meta.freqHz, durationMs / 1000, 0.12, 'triangle', soundEnabled);
      }
      const tid = window.setTimeout(() => setActivePad(null), durationMs);
      timersRef.current.push(tid);
    },
    [soundEnabled]
  );

  const playSequence = useCallback(
    (seq: SimonPadId[]) => {
      clearTimers();
      setStatus('showing');
      setStepIdx(0);
      seq.forEach((pad, idx) => {
        const start = 480 + idx * 540;
        const tid = window.setTimeout(() => flashPad(pad, 340), start);
        timersRef.current.push(tid);
      });
      const endTid = window.setTimeout(
        () => setStatus('input'),
        480 + seq.length * 540 + 120
      );
      timersRef.current.push(endTid);
    },
    [clearTimers, flashPad]
  );

  const startGame = useCallback(() => {
    const first = createNextSimonSequence([]);
    setSequence(first);
    setLevel(0);
    playSequence(first);
  }, [playSequence]);

  useEffect(() => {
    startGame();
    return clearTimers;
  }, [startGame, clearTimers]);

  const handlePadPress = (padId: SimonPadId) => {
    if (status !== 'input') return;
    flashPad(padId, 240);

    const outcome = checkSimonStep(sequence, stepIdx, padId);
    if (outcome === 'wrong') {
      playWrongSound(soundEnabled);
      setStatus('gameover');
      onFinish(level);
      return;
    }

    if (outcome === 'round_complete') {
      const cleared = sequence.length;
      setLevel(cleared);
      const nextSeq = createNextSimonSequence(sequence);
      setSequence(nextSeq);
      const tid = window.setTimeout(() => playSequence(nextSeq), 420);
      timersRef.current.push(tid);
    } else {
      setStepIdx((i) => i + 1);
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#05070B] p-3.5 text-slate-100" data-testid="game-luzinhas">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-8 items-center gap-1 rounded-full bg-white/10 px-2.5 text-[11px] font-medium text-white hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Rosto
        </button>

        <span className="text-[11px] font-medium text-slate-200">
          {status === 'showing'
            ? 'Observe...'
            : status === 'input'
              ? 'Sua vez!'
              : 'Fim da rodada'}
        </span>

        <span className="font-mono text-xs font-bold tabular-nums text-sky-300">
          Nível {level + 1}
        </span>
      </div>

      {status === 'gameover' ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center px-3 bip-card-pop">
          <Trophy className="mb-2 h-11 w-11 text-sky-300" />
          <p className="font-display text-xl font-bold text-white">
            Mandou bem, {childName}!
          </p>
          <p className="mt-1 text-xs text-slate-300">
            Você acertou <span className="font-mono font-semibold text-sky-300">{level}</span> {level === 1 ? 'sequência' : 'sequências'}!
            <span className="block text-[11px] text-amber-200 mt-0.5">
              Recorde: {Math.max(bestLevel, level)}
            </span>
          </p>
          <button
            type="button"
            onClick={startGame}
            className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-sky-400 px-5 text-xs font-bold text-[#05070B] hover:bg-sky-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Tentar de novo
          </button>
        </div>
      ) : (
        <div className="my-auto mx-auto grid w-full max-w-[268px] grid-cols-2 gap-3">
          {SIMON_PADS.map((pad) => {
            const lit = activePad === pad.id;
            return (
              <button
                key={pad.id}
                type="button"
                disabled={status !== 'input'}
                onClick={() => handlePadPress(pad.id)}
                aria-label={`Botão ${pad.label}`}
                data-testid={`simon-pad-${pad.id}`}
                className="aspect-square rounded-[26px] transition-all duration-150 active:scale-95 disabled:cursor-default"
                style={{
                  backgroundColor: lit ? pad.activeColor : pad.idleColor,
                  boxShadow: lit
                    ? `0 0 28px ${pad.activeColor}AA, inset 0 2px 6px rgba(255,255,255,0.65)`
                    : 'inset 0 1px 1px rgba(255,255,255,0.16)',
                  transform: lit ? 'scale(1.04)' : 'scale(1)',
                }}
              />
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between text-[10.5px] text-slate-400">
        <span>Luzinhas do Bip</span>
        <span className="font-mono">Recorde: {bestLevel}</span>
      </div>
    </div>
  );
}

export function AmoledGameStage({
  gameId,
  childName,
  soundEnabled,
  highScores,
  onExit,
  onFinishScore,
}: AmoledGameStageProps) {
  if (gameId === 'memoria') {
    return (
      <MemoryMiniGame
        childName={childName}
        soundEnabled={soundEnabled}
        bestMoves={highScores.memoriaMelhorJogadas}
        onExit={onExit}
        onWin={(moves) =>
          onFinishScore(
            'memoria',
            moves,
            'excited',
            `Uau, ${childName}! Você venceu a Memória em ${moves} jogadas!`
          )
        }
      />
    );
  }

  if (gameId === 'estrelas') {
    return (
      <StarPopMiniGame
        childName={childName}
        soundEnabled={soundEnabled}
        bestScore={highScores.estrelasRecorde}
        onExit={onExit}
        onWin={(score) =>
          onFinishScore(
            'estrelas',
            score,
            'dancing',
            `Eba, ${childName}! Você fez ${score} pontos no Estoura-Estrelas!`
          )
        }
      />
    );
  }

  return (
    <SimonLightsMiniGame
      childName={childName}
      soundEnabled={soundEnabled}
      bestLevel={highScores.luzinhasRecorde}
      onExit={onExit}
      onFinish={(level) =>
        onFinishScore(
          'luzinhas',
          level,
          level >= 3 ? 'excited' : 'wink',
          `Que legal, ${childName}! Você acertou ${level} ${level === 1 ? 'sequência' : 'sequências'} nas Luzinhas!`
        )
      }
    />
  );
}
