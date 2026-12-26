export type MiniGameId = 'memoria' | 'estrelas' | 'luzinhas';

export type MemoryDifficulty = 'facil' | 'medio';

export type MemorySymbolId =
  | 'estrela'
  | 'foguete'
  | 'dino'
  | 'peixe'
  | 'girassol'
  | 'coracao';

export interface MemoryCard {
  uid: string;
  symbol: MemorySymbolId;
  label: string;
  color: string;
  flipped: boolean;
  matched: boolean;
}

export interface MemorySymbolMeta {
  id: MemorySymbolId;
  label: string;
  color: string;
  bg: string;
}

export const MEMORY_SYMBOLS: MemorySymbolMeta[] = [
  { id: 'estrela', label: 'Estrela', color: '#FDE047', bg: 'rgba(253, 224, 71, 0.16)' },
  { id: 'foguete', label: 'Foguete', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.16)' },
  { id: 'dino', label: 'Dino', color: '#34D399', bg: 'rgba(52, 211, 153, 0.16)' },
  { id: 'peixe', label: 'Peixe', color: '#22D3EE', bg: 'rgba(34, 211, 238, 0.16)' },
  { id: 'girassol', label: 'Sol', color: '#FDBA74', bg: 'rgba(253, 186, 116, 0.16)' },
  { id: 'coracao', label: 'Coração', color: '#FB7185', bg: 'rgba(251, 113, 133, 0.16)' },
];

export type SimonPadId = 'verde' | 'azul' | 'amarelo' | 'rosa';

export interface SimonPadMeta {
  id: SimonPadId;
  label: string;
  idleColor: string;
  activeColor: string;
  freqHz: number;
}

export const SIMON_PADS: SimonPadMeta[] = [
  {
    id: 'verde',
    label: 'Verde',
    idleColor: '#065F46',
    activeColor: '#34D399',
    freqHz: 329.63, // E4
  },
  {
    id: 'azul',
    label: 'Azul',
    idleColor: '#075985',
    activeColor: '#38BDF8',
    freqHz: 392.0, // G4
  },
  {
    id: 'amarelo',
    label: 'Amarelo',
    idleColor: '#854D0E',
    activeColor: '#FDE047',
    freqHz: 440.0, // A4
  },
  {
    id: 'rosa',
    label: 'Rosa',
    idleColor: '#9D174D',
    activeColor: '#FB7185',
    freqHz: 523.25, // C5
  },
];

export interface StarTarget {
  id: number;
  xPct: number;
  yPct: number;
  size: number;
  color: string;
  points: number;
  expiresAt: number;
}

export interface GameHighScores {
  memoriaMelhorJogadas: number | null;
  estrelasRecorde: number;
  luzinhasRecorde: number;
}

export const DEFAULT_HIGH_SCORES: GameHighScores = {
  memoriaMelhorJogadas: null,
  estrelasRecorde: 0,
  luzinhasRecorde: 0,
};

export interface MiniGameCatalogItem {
  id: MiniGameId;
  title: string;
  subtitle: string;
  description: string;
  accentColor: string;
  durationHint: string;
}

export const MINI_GAME_CATALOG: MiniGameCatalogItem[] = [
  {
    id: 'memoria',
    title: 'Memória do Bip',
    subtitle: 'Ache os pares escondidos',
    description: 'Cartas grandes e coloridas com foguetes, estrelas, dinos e corações. Modo fácil (2×2) ou desafio (4×3).',
    accentColor: '#34D399',
    durationHint: 'Sem pressa',
  },
  {
    id: 'estrelas',
    title: 'Estoura-Estrelas',
    subtitle: 'Toque nas estrelas brilhantes',
    description: 'Estrelas coloridas aparecem na tela preta AMOLED durante 20 segundos. Estoure rápido para fazer combos!',
    accentColor: '#FDE047',
    durationHint: '20 segundos',
  },
  {
    id: 'luzinhas',
    title: 'Luzinhas do Bip',
    subtitle: 'Repita a sequência musical',
    description: 'Quatro luzinhas musicais acendem em ordem com notas suaves. Observe com atenção e repita igual ao Bip!',
    accentColor: '#38BDF8',
    durationHint: 'Sequência',
  },
];

const STAR_COLORS = ['#FDE047', '#38BDF8', '#34D399', '#FB7185', '#C4B5FD'];

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createMemoryDeck(
  difficulty: MemoryDifficulty,
  rng: () => number = Math.random
): MemoryCard[] {
  const pairCount = difficulty === 'facil' ? 2 : 6;
  const chosen = MEMORY_SYMBOLS.slice(0, pairCount);
  const deck: MemoryCard[] = [];
  for (const sym of chosen) {
    deck.push(
      {
        uid: `${sym.id}-a`,
        symbol: sym.id,
        label: sym.label,
        color: sym.color,
        flipped: false,
        matched: false,
      },
      {
        uid: `${sym.id}-b`,
        symbol: sym.id,
        label: sym.label,
        color: sym.color,
        flipped: false,
        matched: false,
      }
    );
  }
  return shuffleArray(deck, rng);
}

export function isMemoryPairMatch(cards: MemoryCard[], firstIdx: number, secondIdx: number): boolean {
  if (firstIdx === secondIdx) return false;
  const a = cards[firstIdx];
  const b = cards[secondIdx];
  if (!a || !b) return false;
  return a.symbol === b.symbol;
}

export function isMemoryGameWon(cards: MemoryCard[]): boolean {
  return cards.length > 0 && cards.every((c) => c.matched);
}

export function createNextSimonSequence(
  prev: SimonPadId[],
  rng: () => number = Math.random
): SimonPadId[] {
  const idx = Math.floor(rng() * SIMON_PADS.length) % SIMON_PADS.length;
  return [...prev, SIMON_PADS[idx].id];
}

export function checkSimonStep(
  sequence: SimonPadId[],
  stepIndex: number,
  chosen: SimonPadId
): 'correct' | 'round_complete' | 'wrong' {
  if (sequence[stepIndex] !== chosen) {
    return 'wrong';
  }
  if (stepIndex + 1 >= sequence.length) {
    return 'round_complete';
  }
  return 'correct';
}

export function spawnStarTarget(
  id: number,
  nowMs: number,
  rng: () => number = Math.random
): StarTarget {
  const isBonus = rng() > 0.78;
  const colorIdx = Math.floor(rng() * STAR_COLORS.length) % STAR_COLORS.length;
  return {
    id,
    xPct: 16 + Math.round(rng() * 68),
    yPct: 22 + Math.round(rng() * 56),
    size: isBonus ? 44 : 52 + Math.round(rng() * 14),
    color: isBonus ? '#FDE047' : STAR_COLORS[colorIdx],
    points: isBonus ? 3 : 1,
    expiresAt: nowMs + (isBonus ? 2100 : 2800),
  };
}

export function updateHighScores(
  scores: GameHighScores,
  gameId: MiniGameId,
  value: number
): { next: GameHighScores; isNewRecord: boolean } {
  if (gameId === 'memoria') {
    const isNewRecord =
      value > 0 &&
      (scores.memoriaMelhorJogadas === null || value < scores.memoriaMelhorJogadas);
    return {
      next: isNewRecord ? { ...scores, memoriaMelhorJogadas: value } : scores,
      isNewRecord,
    };
  }
  if (gameId === 'estrelas') {
    const isNewRecord = value > scores.estrelasRecorde;
    return {
      next: isNewRecord ? { ...scores, estrelasRecorde: value } : scores,
      isNewRecord,
    };
  }
  const isNewRecord = value > scores.luzinhasRecorde;
  return {
    next: isNewRecord ? { ...scores, luzinhasRecorde: value } : scores,
    isNewRecord,
  };
}
