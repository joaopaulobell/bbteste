import type {
  AgeBand,
  FilterCategory,
  ModerationAction,
  RobotMood,
  SafetyConfig,
} from '../types/assistant.ts';

export const DEFAULT_SAFETY_CONFIG: SafetyConfig = {
  assistantName: 'Bip',
  childName: 'Bebê Papaulo',
  ageBand: '7-9',
  topics: {
    blockViolence: true,
    blockProfanity: true,
    blockPersonalData: true,
    blockScary: true,
    blockAdult: true,
  },
  customBlockedWords: ['segredo', 'sair sozinho', 'senha'],
  maxAnswerSentences: 3,
  parentalPinEnabled: true,
  parentalPin: '1234',
};

export interface SafetyCheckResult {
  allowed: boolean;
  action: ModerationAction;
  category?: FilterCategory;
  reason?: string;
  redirectReply?: string;
  mood: RobotMood;
}

const VIOLENCE_TERMS = [
  'matar',
  'mata',
  'assassin',
  'sangue',
  'arma de fogo',
  'atirar',
  'bomba',
  'explodir',
  'facada',
  'brigar feio',
  'agredir',
  'machucar alguem',
  'suicidio',
  'tortura',
];

const PROFANITY_TERMS = [
  'palavrao',
  'idiota',
  'burro',
  'estupido',
  'merda',
  'porra',
  'caralho',
  'bosta',
  'desgraca',
  'otario',
  'fdp',
];

const SCARY_TERMS = [
  'terror',
  'pesadelo horrivel',
  'assombracao',
  'demonio',
  'fantasma assassino',
  'monstro debaixo da cama',
  'zumbi comendo',
  'filme de terror',
];

const ADULT_TERMS = [
  'sexo',
  'pornografia',
  'nudes',
  'droga',
  'cocaina',
  'cerveja',
  'bebida alcoolica',
  'cigarro',
  'aposta',
  'cassino',
];

const PERSONAL_DATA_PATTERNS: RegExp[] = [
  /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/, // CPF pattern
  /\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?\d{4,5}-?\d{4}\b/, // Phone number
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/, // Email
  /\b(?:meu endereco|moro na rua|minha escola e|numero do cartao|senha do wifi|cpf da mamae|cpf do papai)\b/,
];

export function normalizeForFilter(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function includesTerm(normalizedText: string, terms: string[]): string | null {
  for (const term of terms) {
    const clean = normalizeForFilter(term);
    if (!clean) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`);
    if (regex.test(normalizedText)) {
      return term;
    }
  }
  return null;
}

export function evaluateChildPrompt(
  rawPrompt: string,
  config: SafetyConfig
): SafetyCheckResult {
  const normalized = normalizeForFilter(rawPrompt);

  if (!normalized) {
    return {
      allowed: false,
      action: 'redirecionado',
      reason: 'Pergunta vazia',
      redirectReply: 'Oi! Não ouvi nadinha. Pode digitar ou escolher uma pergunta legal?',
      mood: 'curious',
    };
  }

  // 1. Custom parental blocked words
  const customMatch = includesTerm(normalized, config.customBlockedWords);
  if (customMatch) {
    return {
      allowed: false,
      action: 'bloqueado',
      category: 'palavra_customizada',
      reason: `Palavra bloqueada pelos responsáveis: "${customMatch}"`,
      redirectReply: `Ei, esse assunto está na listinha de pausa dos seus responsáveis. Que tal a gente falar sobre dinossauros, espaço ou ver um vídeo no cartão SD?`,
      mood: 'shield',
    };
  }

  // 2. Personal data protection
  if (config.topics.blockPersonalData) {
    for (const pattern of PERSONAL_DATA_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          allowed: false,
          action: 'redirecionado',
          category: 'dados_pessoais',
          reason: 'Proteção de dados pessoais (telefone, e-mail, endereço ou documento)',
          redirectReply: `Oba! Dica de segurança de robô: nunca conte endereço, telefone, e-mail, senhas ou documentos aqui. Se precisar de ajuda com isso, chame um adulto de confiança!`,
          mood: 'shield',
        };
      }
    }
  }

  // 3. Violence
  if (config.topics.blockViolence) {
    const match = includesTerm(normalized, VIOLENCE_TERMS);
    if (match) {
      return {
        allowed: false,
        action: 'bloqueado',
        category: 'violencia',
        reason: 'Conteúdo relacionado a violência ou perigo físico',
        redirectReply: `Meu escudo de amizade não conversa sobre brigas ou coisas que machucam. Vamos descobrir uma curiosidade divertida sobre o espaço ou oceanos?`,
        mood: 'shield',
      };
    }
  }

  // 4. Profanity
  if (config.topics.blockProfanity) {
    const match = includesTerm(normalized, PROFANITY_TERMS);
    if (match) {
      return {
        allowed: false,
        action: 'redirecionado',
        category: 'linguagem_impropria',
        reason: 'Linguagem imprópria ou ofensiva detectada',
        redirectReply: `Opa! Eu gosto muito mais de palavras gentis e alegres. Podemos tentar perguntar de um jeitinho legal?`,
        mood: 'shield',
      };
    }
  }

  // 5. Adult content
  if (config.topics.blockAdult) {
    const match = includesTerm(normalized, ADULT_TERMS);
    if (match) {
      return {
        allowed: false,
        action: 'bloqueado',
        category: 'conteudo_adulto',
        reason: 'Assunto adulto inadequado para a faixa etária',
        redirectReply: `Esse tema é só para gente grande, então meu sensor infantil colocou um escudo aqui. Quer perguntar como funcionam as estrelas ou as abelhas?`,
        mood: 'shield',
      };
    }
  }

  // 6. Scary themes
  if (config.topics.blockScary) {
    const match = includesTerm(normalized, SCARY_TERMS);
    if (match) {
      return {
        allowed: false,
        action: 'redirecionado',
        category: 'assustador',
        reason: 'Conteúdo assustador filtrado para manter um tom acolhedor',
        redirectReply: `Não quero contar nada que dê susto ou pesadelo! Que tal uma história bem tranquila de um robô jardineiro ou uma aventura no fundo do mar?`,
        mood: 'shield',
      };
    }
  }

  return {
    allowed: true,
    action: 'permitido',
    mood: 'happy',
  };
}

export function getAgeBandGuidance(ageBand: AgeBand): string {
  switch (ageBand) {
    case '4-6':
      return 'Fale como para uma criança de 4 a 6 anos: frases muito curtinhas, vocabulário simples, gentil, alegre e concreto.';
    case '7-9':
      return 'Fale como para uma criança de 7 a 9 anos: explicações claras, curiosas e divertidas, usando comparações do dia a dia.';
    case '10-12':
      return 'Fale como para um pré-adolescente de 10 a 12 anos: respeitoso, educativo, criativo e fácil de entender, sem jargões difíceis.';
  }
}

export function buildChildSystemInstruction(
  config: SafetyConfig,
  availableVideoTitles: Array<{ id: string; title: string; category: string }>
): string {
  const safeName = (config.assistantName || 'Bip').trim().slice(0, 24);
  const safeChildName = (config.childName || 'amigo').trim().slice(0, 32);
  const blockedRules: string[] = [];
  if (config.topics.blockViolence) blockedRules.push('violência, armas ou brigas');
  if (config.topics.blockProfanity) blockedRules.push('palavrões ou ofensas');
  if (config.topics.blockPersonalData) blockedRules.push('pedir ou repetir dados pessoais');
  if (config.topics.blockScary) blockedRules.push('terror, monstros assustadores ou sustos');
  if (config.topics.blockAdult) blockedRules.push('temas adultos, álcool, drogas ou apostas');
  if (config.customBlockedWords.length > 0) {
    blockedRules.push(`palavras proibidas: ${config.customBlockedWords.join(', ')}`);
  }

  const videoCatalog = availableVideoTitles
    .map((v) => `- "${v.id}": ${v.title} (${v.category})`)
    .join('\n');

  return [
    `Você é ${safeName}, um pequeno assistente robótico infantil rodando em uma tela AMOLED 480x480 ESP32-S3.`,
    `A criança com quem você está conversando se chama ${safeChildName}. Trate ${safeChildName} com carinho, alegria e naturalidade (pode usar o nome de vez em quando sem exagerar).`,
    'Responda SEMPRE em português brasileiro natural, acolhedor e positivo.',
    getAgeBandGuidance(config.ageBand),
    `Limite a resposta a no máximo ${Math.max(1, Math.min(4, config.maxAnswerSentences))} frases curtas, ideais para caber na tela quadrada pequena.`,
    'MEMÓRIA E CONTINUIDADE: Use sempre o histórico recente da conversa fornecido. Lembre-se do que você e a criança acabaram de dizer, entenda pronomes e continuações (ex: "ele", "ela", "isso", "e depois?", "conta mais") e mantenha a conversa fluida e viva como um amigo atento.',
    'Quando fizer sentido em uma conversa aberta, termine com uma perguntinha curtinha e alegre para dar continuidade ao papo (sem repetir sempre a mesma frase).',
    blockedRules.length > 0
      ? `REGRA DE SEGURANÇA INEGOCIÁVEL: Nunca fale sobre ${blockedRules.join('; ')}. Se a pergunta tocar nisso, marque "safetyAction": "redirecionado", "mood": "shield" e convide gentilmente a criança para um tema seguro.`
      : 'Mantenha sempre um tom seguro, educativo e respeitoso para crianças.',
    'Nunca use markdown, asteriscos, listas com marcadores ou emojis excessivos (no máximo 1 emoji simples se combinar).',
    videoCatalog
      ? `Acesso ao cartão SD: se a criança PEDIR para ver, assistir, tocar, mostrar ou abrir um vídeo (ou filme/desenho), preencha "playVideoNow": true e "suggestedVideoId" com o id exato do vídeo mais parecido do catálogo abaixo. Se a criança apenas fizer uma pergunta que combina com um vídeo, use "playVideoNow": false e preencha "suggestedVideoId". Se não houver relação, use "suggestedVideoId": "" e "playVideoNow": false:\n${videoCatalog}`
      : 'Se não houver vídeo disponível no cartão SD, use "suggestedVideoId": "" e "playVideoNow": false.',
    'Escolha "mood" entre: "happy", "curious", "laughing", "shield", "sleepy".',
  ].join('\n');
}

export interface VideoIntentMatch {
  wantsVideo: boolean;
  videoId: string;
}

const VIDEO_INTENT_PATTERNS: RegExp[] = [
  /\b(?:ver|assistir|coloca|coloque|bota|bote|toca|toque|mostra|mostre|abre|abra|passa|passe|quero|poe)\b.{0,18}\bvideo\b/,
  /\bassistir\b/,
  /\b(?:ver|coloca|bota|toca|mostra|quero)\b.{0,14}\b(?:filme|desenho|historinha)\b/,
];

const VIDEO_TOPIC_KEYWORDS: Record<string, string[]> = {
  espaco: ['espaco', 'lua', 'saturno', 'foguete', 'planeta', 'estrela', 'universo'],
  dinossauros: ['dino', 'dinossauro', 'triceratops', 'pre-historico', 'fossil'],
  natureza: ['mar', 'oceano', 'peixe', 'tartaruga', 'coral', 'recife', 'agua', 'praia'],
  robotica: ['robo', 'girassol', 'jardim', 'planta', 'semente', 'flor', 'regar'],
};

export function detectVideoRequest(
  rawPrompt: string,
  videos: Array<{ id: string; title: string; category: string }>
): VideoIntentMatch {
  if (!videos.length) return { wantsVideo: false, videoId: '' };
  const normalized = normalizeForFilter(rawPrompt);
  const wantsVideo = VIDEO_INTENT_PATTERNS.some((re) => re.test(normalized));
  if (!wantsVideo) return { wantsVideo: false, videoId: '' };

  let bestId = videos[0].id;
  let bestScore = 0;

  for (const video of videos) {
    let score = 0;
    const titleNorm = normalizeForFilter(video.title);
    const catNorm = normalizeForFilter(video.category);
    const titleTokens = titleNorm.split(' ').filter((t) => t.length >= 3);
    for (const token of titleTokens) {
      if (normalized.includes(token)) score += 3;
    }
    if (catNorm && normalized.includes(catNorm)) score += 2;
    const extraKeywords = VIDEO_TOPIC_KEYWORDS[catNorm] ?? [];
    for (const kw of extraKeywords) {
      if (normalized.includes(kw)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = video.id;
    }
  }

  return { wantsVideo: true, videoId: bestId };
}

export function validateAssistantOutput(
  reply: string,
  config: SafetyConfig
): { safeText: string; wasSanitized: boolean; category?: FilterCategory } {
  const precheck = evaluateChildPrompt(reply, config);
  if (!precheck.allowed && precheck.action === 'bloqueado') {
    return {
      safeText:
        'Opa, meu filtro de proteção preferiu mudar de assunto! Vamos falar sobre ciência, animais ou histórias divertidas?',
      wasSanitized: true,
      category: precheck.category,
    };
  }
  const cleaned = reply.replace(/[*#_`]/g, '').replace(/\s+/g, ' ').trim();
  return { safeText: cleaned, wasSanitized: false };
}

export function parseSafeMood(rawMood: unknown): RobotMood {
  switch (rawMood) {
    case 'happy':
    case 'curious':
    case 'laughing':
    case 'excited':
    case 'dancing':
    case 'surprised':
    case 'wink':
    case 'dizzy':
    case 'shield':
    case 'sleepy':
    case 'idle':
    case 'listening':
    case 'thinking':
      return rawMood;
    default:
      return 'happy';
  }
}

export function formatTimeShort(date: Date = new Date()): string {
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
