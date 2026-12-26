import type { ChatMessage, ModerationLogEntry } from '../types/assistant.ts';

export const QUICK_CHILD_QUESTIONS = [
  'Por que o céu é azul?',
  'Quero ver um vídeo de dinossauro!',
  'Coloca o vídeo da Lua e Saturno',
  'Conta uma piada curta de robô!',
  'Como os peixes respiram na água?',
  'Meu endereço é rua das flores 123',
];

export const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-welcome',
    role: 'assistant',
    text: 'Oi, Bebê Papaulo! Eu sou o Bip. Toque no meu rostinho para falar comigo que eu vou ouvir e responder!',
    timestamp: '10:45',
    mood: 'happy',
    moderation: 'permitido',
    source: 'filtro_local',
  },
];

export const INITIAL_MODERATION_LOG: ModerationLogEntry[] = [
  {
    id: 'log-seed-1',
    timestamp: '10:42',
    promptPreview: 'Por que as estrelas piscam?',
    action: 'permitido',
    detail: 'Tema educativo liberado para a faixa 7–9 anos.',
  },
  {
    id: 'log-seed-2',
    timestamp: '10:44',
    promptPreview: 'Qual meu telefone e senha do wifi?',
    action: 'redirecionado',
    category: 'dados_pessoais',
    detail: 'Proteção de dados pessoais acionada antes de enviar ao Gemini.',
  },
];

export const WAVESHARE_HARDWARE_SPECS = [
  { label: 'Placa alvo', value: 'Waveshare ESP32-S3-Touch-AMOLED-2.16' },
  { label: 'Processador', value: 'ESP32-S3R8 · Dual-core 240 MHz' },
  { label: 'Memória', value: '16 MB Flash · 8 MB PSRAM' },
  { label: 'Tela', value: '2.16" AMOLED · 480×480 px (CO5300)' },
  { label: 'Áudio', value: 'ES8311 + ES7210 (alto-falante e mic)' },
  { label: 'Armazenamento', value: 'Cartão MicroSD · SDMMC 1-bit' },
];
