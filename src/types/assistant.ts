export type RobotMood =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'happy'
  | 'curious'
  | 'laughing'
  | 'excited'
  | 'dancing'
  | 'surprised'
  | 'wink'
  | 'dizzy'
  | 'shield'
  | 'sleepy';

export type AgeBand = '4-6' | '7-9' | '10-12';

export type FilterCategory =
  | 'violencia'
  | 'linguagem_impropria'
  | 'dados_pessoais'
  | 'assustador'
  | 'conteudo_adulto'
  | 'palavra_customizada';

export type ModerationAction = 'permitido' | 'redirecionado' | 'bloqueado';

export type AppTab = 'prototipo' | 'jogos' | 'sdcard' | 'filtro' | 'firmware';

export interface SafetyTopicsConfig {
  blockViolence: boolean;
  blockProfanity: boolean;
  blockPersonalData: boolean;
  blockScary: boolean;
  blockAdult: boolean;
}

export interface SafetyConfig {
  assistantName: string;
  childName: string;
  ageBand: AgeBand;
  topics: SafetyTopicsConfig;
  customBlockedWords: string[];
  maxAnswerSentences: number;
  parentalPinEnabled: boolean;
  parentalPin: string;
}

export interface ChatMessage {
  id: string;
  role: 'child' | 'assistant';
  text: string;
  timestamp: string;
  mood?: RobotMood;
  moderation: ModerationAction;
  filterReason?: string;
  suggestedVideoId?: string;
  playVideoNow?: boolean;
  source?: 'gemini' | 'filtro_local';
}

export interface ModerationLogEntry {
  id: string;
  timestamp: string;
  promptPreview: string;
  action: ModerationAction;
  category?: FilterCategory;
  detail: string;
}

export interface SdVideo {
  id: string;
  title: string;
  filename: string;
  path: string;
  category: 'Espaço' | 'Natureza' | 'Dinossauros' | 'Robótica' | 'Histórias';
  durationSec: number;
  sizeMB: number;
  fps: number;
  resolution: string;
  description: string;
  subtitles: string[];
  thumbnailUrl?: string;
  accentColor: string;
}
