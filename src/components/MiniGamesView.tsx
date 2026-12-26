import { Gamepad2, Grid2X2, Music, Play, Sparkles, Star, Trophy } from 'lucide-react';
import type { RobotMood } from '../types/assistant.ts';
import {
  MINI_GAME_CATALOG,
  type GameHighScores,
  type MiniGameId,
} from '../utils/miniGames.ts';
import { RobotFaceSvg } from './RobotFaceSvg.tsx';

interface MiniGamesViewProps {
  childName: string;
  highScores: GameHighScores;
  onStartGame: (gameId: MiniGameId) => void;
  onPreviewAnimation: (mood: RobotMood, caption: string) => void;
}

const ANIMATION_SHOWCASE: Array<{ mood: RobotMood; label: string; caption: string }> = [
  { mood: 'excited', label: 'Olhos de estrela', caption: 'Uau! Que legal, Bebê Papaulo!' },
  { mood: 'dancing', label: 'Dancinha musical', caption: 'Lá lá lá! Vamos dançar juntos!' },
  { mood: 'surprised', label: 'Surpresa', caption: 'Ooh! Essa eu não esperava!' },
  { mood: 'wink', label: 'Piscadinha', caption: 'Pisquei para você, amigo!' },
  { mood: 'laughing', label: 'Risada', caption: 'Hahaha! Essa foi muito boa!' },
  { mood: 'dizzy', label: 'Tontinho', caption: 'Uaaau! Minha cabeça ficou girando!' },
];

function GameGlyph({ id, color }: { id: MiniGameId; color: string }) {
  if (id === 'memoria') return <Grid2X2 className="h-6 w-6" style={{ color }} />;
  if (id === 'estrelas') return <Star className="h-6 w-6" style={{ color }} fill={color} />;
  return <Music className="h-6 w-6" style={{ color }} />;
}

export function MiniGamesView({
  childName,
  highScores,
  onStartGame,
  onPreviewAnimation,
}: MiniGamesViewProps) {
  const getRecordLabel = (id: MiniGameId) => {
    if (id === 'memoria') {
      return highScores.memoriaMelhorJogadas !== null
        ? `Recorde: ${highScores.memoriaMelhorJogadas} jogadas`
        : 'Ainda sem recorde';
    }
    if (id === 'estrelas') {
      return highScores.estrelasRecorde > 0
        ? `Recorde: ${highScores.estrelasRecorde} pts`
        : 'Ainda sem recorde';
    }
    return highScores.luzinhasRecorde > 0
      ? `Recorde: ${highScores.luzinhasRecorde} rodadas`
      : 'Ainda sem recorde';
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Mini jogos e animações
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Brincadeiras leves feitas para a tela quadrada 480×480 AMOLED de {childName}.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
          <Gamepad2 className="h-4 w-4 text-teal-600" />
          <span>Sem internet · 100% toque</span>
        </div>
      </div>

      {/* 3 Mini-Game Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {MINI_GAME_CATALOG.map((game) => (
          <article
            key={game.id}
            className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950"
                style={{ boxShadow: `0 8px 20px -6px ${game.accentColor}66` }}
              >
                <GameGlyph id={game.id} color={game.accentColor} />
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                {game.durationHint}
              </span>
            </div>

            <h2 className="mt-4 font-display text-lg font-bold text-slate-900">
              {game.title}
            </h2>
            <p className="text-xs font-medium text-teal-700">{game.subtitle}</p>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
              {game.description}
            </p>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                {getRecordLabel(game.id)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onStartGame(game.id)}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-xs font-semibold text-white transition-colors hover:bg-teal-700"
              data-testid={`launch-game-${game.id}`}
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Jogar na tela do Bip
            </button>
          </article>
        ))}
      </div>

      {/* Interactive Animations Showcase */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-teal-600" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Novas animações e expressões do Bip
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Clique em qualquer cartão para testar no rostinho
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {ANIMATION_SHOWCASE.map((item) => (
            <button
              key={item.mood}
              type="button"
              onClick={() =>
                onPreviewAnimation(
                  item.mood,
                  item.caption.replaceAll('Bebê Papaulo', childName)
                )
              }
              className="group flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-950 p-3 text-center transition-transform hover:-translate-y-0.5 hover:border-teal-400 focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              <div className="h-20 w-full">
                <RobotFaceSvg mood={item.mood} />
              </div>
              <span className="mt-1.5 text-xs font-medium text-slate-100 group-hover:text-teal-300">
                {item.label}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
