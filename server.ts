import 'dotenv/config';
import { spawn } from 'child_process';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  buildChildSystemInstruction,
  DEFAULT_SAFETY_CONFIG,
  detectVideoRequest,
  evaluateChildPrompt,
  parseSafeMood,
  validateAssistantOutput,
} from './src/utils/safetyFilter.ts';
import {
  formatHistoryContextPrompt,
  sanitizeConversationHistory,
} from './src/utils/conversationMemory.ts';
import type { SafetyConfig } from './src/types/assistant.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Audio TTS requires v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const FAST_CHAT_MODEL = 'gemini-3.5-flash-lite';
const ALLOWED_VOICES = new Set(['Puck', 'Zephyr', 'Kore', 'Fenrir', 'Charon']);

function parseVideosPayload(raw: unknown): Array<{ id: string; title: string; category: string }> {
  return Array.isArray(raw)
    ? raw
        .filter(
          (v: unknown): v is { id: string; title: string; category: string } =>
            Boolean(v && typeof v === 'object' && 'id' in v && 'title' in v)
        )
        .slice(0, 20)
    : [];
}

/**
 * Normalizes any browser recording (webm/opus, ogg, mp4, wav) to clean 16kHz mono PCM16 WAV
 * with gentle dynamic normalization so quiet laptop/child voices transcribe accurately.
 */
function normalizeAudioToWavBase64(
  audioBase64: string,
  mimeType: string
): Promise<{ data: string; mimeType: string }> {
  return new Promise((resolve) => {
    let inputBuffer: Buffer;
    try {
      inputBuffer = Buffer.from(audioBase64, 'base64');
    } catch {
      resolve({ data: audioBase64, mimeType });
      return;
    }

    if (inputBuffer.length < 64 || inputBuffer.length > 8 * 1024 * 1024) {
      resolve({ data: audioBase64, mimeType });
      return;
    }

    const args = [
      '-loglevel',
      'error',
      '-i',
      'pipe:0',
      '-ar',
      '16000',
      '-ac',
      '1',
      '-af',
      'highpass=f=80,dynaudnorm=f=150:g=15:m=8',
      '-acodec',
      'pcm_s16le',
      '-f',
      'wav',
      'pipe:1',
    ];

    const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'pipe', 'ignore'] });
    const chunks: Buffer[] = [];
    let settled = false;

    const finish = (useOriginal: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (useOriginal) {
        resolve({ data: audioBase64, mimeType });
      } else {
        resolve({ data: Buffer.concat(chunks).toString('base64'), mimeType: 'audio/wav' });
      }
    };

    const timer = setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore
      }
      finish(true);
    }, 3000);

    proc.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    proc.on('error', () => finish(true));
    proc.on('close', (code) => {
      const total = chunks.reduce((sum, c) => sum + c.length, 0);
      finish(code !== 0 || total < 128);
    });

    proc.stdin.on('error', () => {
      // ffmpeg may close stdin early on malformed bytes
    });
    proc.stdin.end(inputBuffer);
  });
}

function getVoiceStyleForMood(mood: string): string {
  switch (mood) {
    case 'laughing':
      return 'Cheerful, playful, smiling Brazilian Portuguese storyteller talking warmly to a child with light joy';
    case 'shield':
      return 'Calm, gentle, caring and reassuring Brazilian Portuguese friend speaking kindly to a child';
    case 'sleepy':
      return 'Soft, sleepy, cozy bedtime voice in Brazilian Portuguese speaking slowly and warmly';
    case 'curious':
      return 'Warm, curious, friendly Brazilian Portuguese companion full of wonder talking to a child';
    default:
      return 'Friendly, warm, expressive, smiling Brazilian Portuguese companion voice for children — never robotic or monotone';
  }
}

function sanitizeConfig(raw: unknown): SafetyConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_SAFETY_CONFIG;
  const obj = raw as Partial<SafetyConfig>;
  const topics = obj.topics ?? DEFAULT_SAFETY_CONFIG.topics;
  return {
    assistantName:
      typeof obj.assistantName === 'string' && obj.assistantName.trim()
        ? obj.assistantName.trim().slice(0, 24)
        : DEFAULT_SAFETY_CONFIG.assistantName,
    childName:
      typeof obj.childName === 'string' && obj.childName.trim()
        ? obj.childName.trim().slice(0, 32)
        : DEFAULT_SAFETY_CONFIG.childName,
    ageBand:
      obj.ageBand === '4-6' || obj.ageBand === '7-9' || obj.ageBand === '10-12'
        ? obj.ageBand
        : DEFAULT_SAFETY_CONFIG.ageBand,
    topics: {
      blockViolence: Boolean(topics.blockViolence),
      blockProfanity: Boolean(topics.blockProfanity),
      blockPersonalData: Boolean(topics.blockPersonalData),
      blockScary: Boolean(topics.blockScary),
      blockAdult: Boolean(topics.blockAdult),
    },
    customBlockedWords: Array.isArray(obj.customBlockedWords)
      ? obj.customBlockedWords
          .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
          .slice(0, 40)
      : DEFAULT_SAFETY_CONFIG.customBlockedWords,
    maxAnswerSentences:
      typeof obj.maxAnswerSentences === 'number'
        ? Math.max(1, Math.min(4, Math.round(obj.maxAnswerSentences)))
        : DEFAULT_SAFETY_CONFIG.maxAnswerSentences,
    parentalPinEnabled: Boolean(obj.parentalPinEnabled),
    parentalPin:
      typeof obj.parentalPin === 'string' && /^\d{4}$/.test(obj.parentalPin)
        ? obj.parentalPin
        : DEFAULT_SAFETY_CONFIG.parentalPin,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/assistant/ask', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const config = sanitizeConfig(req.body?.config);
    const videos = parseVideosPayload(req.body?.videos);
    const history = sanitizeConversationHistory(req.body?.history);

    if (!prompt || prompt.length > 400) {
      res.status(400).json({
        error: 'Digite uma pergunta curta (até 400 caracteres).',
      });
      return;
    }

    // Layer 1: Deterministic kid-safety pre-filter before calling Gemini
    const preCheck = evaluateChildPrompt(prompt, config);
    if (!preCheck.allowed) {
      res.json({
        reply: preCheck.redirectReply,
        mood: preCheck.mood,
        moderation: preCheck.action,
        category: preCheck.category,
        reason: preCheck.reason,
        suggestedVideoId: '',
        source: 'filtro_local',
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'A chave GEMINI_API_KEY não está configurada no servidor.',
      });
      return;
    }

    try {
      const historyBlock = formatHistoryContextPrompt(
        history,
        config.childName,
        config.assistantName
      );
      const baseSystem = buildChildSystemInstruction(config, videos);
      const fullSystem = historyBlock
        ? `${baseSystem}\n\n[MEMÓRIA DA CONVERSA — USE ESTES FATOS PARA RESPONDER CONTINUAÇÕES]\n${historyBlock}`
        : baseSystem;
      const contextualPrompt = historyBlock
        ? `Mensagem atual de ${config.childName}: ${prompt}\n(Responda diretamente a esta mensagem considerando o que acabamos de conversar em [MEMÓRIA DA CONVERSA].)`
        : prompt;

      const interaction = await ai.interactions.create({
        model: FAST_CHAT_MODEL,
        input: contextualPrompt,
        system_instruction: fullSystem,
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Resposta infantil curta em português brasileiro.',
              },
              mood: {
                type: 'string',
                description: 'Expressão facial do robô: happy, curious, laughing, shield ou sleepy.',
              },
              safetyAction: {
                type: 'string',
                description: 'Resultado do filtro: permitido, redirecionado ou bloqueado.',
              },
              safetyReason: {
                type: 'string',
                description: 'Explicação curta para o registro parental, se redirecionado ou bloqueado.',
              },
              suggestedVideoId: {
                type: 'string',
                description: 'ID de vídeo do cartão SD relacionado ou string vazia.',
              },
              playVideoNow: {
                type: 'boolean',
                description: 'Verdadeiro se a criança pediu para assistir, ver ou tocar um vídeo agora.',
              },
            },
            required: ['reply', 'mood', 'safetyAction', 'suggestedVideoId', 'playVideoNow'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Resposta vazia recebida do modelo.');
      }

      const parsed = JSON.parse(rawText) as {
        reply?: string;
        mood?: string;
        safetyAction?: string;
        safetyReason?: string;
        suggestedVideoId?: string;
        playVideoNow?: boolean;
      };

      const candidateReply = typeof parsed.reply === 'string' ? parsed.reply : '';
      const outputCheck = validateAssistantOutput(candidateReply, config);
      const mood = outputCheck.wasSanitized ? 'shield' : parseSafeMood(parsed.mood);
      const moderation = outputCheck.wasSanitized
        ? 'bloqueado'
        : parsed.safetyAction === 'bloqueado'
          ? 'bloqueado'
          : parsed.safetyAction === 'redirecionado'
            ? 'redirecionado'
            : 'permitido';

      const intent = detectVideoRequest(prompt, videos);
      const geminiVideoId =
        typeof parsed.suggestedVideoId === 'string' &&
        videos.some((v) => v.id === parsed.suggestedVideoId)
          ? parsed.suggestedVideoId
          : '';
      const validVideoId =
        moderation === 'permitido'
          ? geminiVideoId || (intent.wantsVideo ? intent.videoId : '')
          : '';
      const playVideoNow =
        moderation === 'permitido' &&
        Boolean(validVideoId) &&
        Boolean(parsed.playVideoNow || intent.wantsVideo);

      res.json({
        reply: outputCheck.safeText || 'Hmm, pensei tanto que esqueci! Pode perguntar de novo?',
        mood,
        moderation,
        category: outputCheck.category,
        reason: outputCheck.wasSanitized
          ? 'Resposta filtrada pela camada de segurança de saída.'
          : parsed.safetyReason || undefined,
        suggestedVideoId: validVideoId,
        playVideoNow,
        source: 'gemini',
      });
    } catch (err) {
      console.error('Erro na chamada Gemini:', err);
      const message =
        err instanceof Error ? err.message : 'Falha ao consultar o assistente Gemini.';
      res.status(502).json({
        error: `Não consegui conversar com o Gemini agora: ${message}`,
      });
    }
  });

  app.post('/api/assistant/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const mood = typeof req.body?.mood === 'string' ? req.body.mood : 'happy';
    const requestedVoice =
      typeof req.body?.voice === 'string' && ALLOWED_VOICES.has(req.body.voice)
        ? req.body.voice
        : 'Puck';

    if (!rawText) {
      res.status(400).json({ error: 'Nenhum texto informado para leitura.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'A chave GEMINI_API_KEY não está configurada para gerar a voz natural.',
      });
      return;
    }

    const textToSpeak = rawText.slice(0, 420);

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: textToSpeak,
            annotations: [
              {
                type: 'speech_metadata',
                style: getVoiceStyleForMood(mood),
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'pt-BR',
              voice: requestedVoice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('O serviço de voz não retornou áudio.');
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        voice: requestedVoice,
      });
    } catch (err) {
      console.error('Erro na chamada Gemini TTS:', err);
      const message =
        err instanceof Error ? err.message : 'Falha ao gerar a voz natural.';
      res.status(502).json({
        error: `Não consegui gerar a voz simpática agora: ${message}`,
      });
    }
  });

  app.post('/api/assistant/transcribe', async (req, res) => {
    const audioBase64 =
      typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const rawMime =
      typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'audio/webm';
    const mimeType = rawMime.split(';')[0] || 'audio/webm';

    if (!audioBase64) {
      res.status(400).json({ error: 'Nenhum áudio captado do microfone.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'A chave GEMINI_API_KEY não está configurada para ouvir pelo microfone.',
      });
      return;
    }

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: 'Transcreva apenas o que a criança falou em português brasileiro, sem comentários extras.',
          },
        ],
        store: false,
      });

      const transcript = (interaction.output_text ?? '').trim();
      res.json({ transcript });
    } catch (err) {
      console.error('Erro na transcrição Gemini:', err);
      const message =
        err instanceof Error ? err.message : 'Falha ao entender o áudio do microfone.';
      res.status(502).json({
        error: `Não consegui ouvir direitinho agora: ${message}`,
      });
    }
  });

  // Low-latency 2-step voice turn:
  // 1) Dedicated gemini-3.5-transcribe (ZERO chat history -> zero hallucination/repeat on quiet audio)
  // 2) Safety filter + fast gemini-3.5-flash-lite reply with full conversation memory
  app.post('/api/assistant/voice-turn', async (req, res) => {
    const audioBase64 =
      typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const rawMime =
      typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'audio/webm';
    const mimeType = rawMime.split(';')[0] || 'audio/webm';
    const config = sanitizeConfig(req.body?.config);
    const videos = parseVideosPayload(req.body?.videos);
    const history = sanitizeConversationHistory(req.body?.history);

    if (!audioBase64) {
      res.status(400).json({ error: 'Nenhum áudio captado do microfone.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'A chave GEMINI_API_KEY não está configurada para ouvir pelo microfone.',
      });
      return;
    }

    try {
      const tStt = Date.now();
      const normalized = await normalizeAudioToWavBase64(audioBase64, mimeType);

      // Step 1: Pure, history-free speech recognition on clean 16kHz mono WAV (~500ms)
      const sttInteraction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: normalized.data,
            mime_type: normalized.mimeType,
          },
          {
            type: 'text',
            text: 'Transcreva apenas o que foi falado em português brasileiro. Se não houver nenhuma voz humana, retorne vazio.',
          },
        ],
        store: false,
      });

      const rawTranscript = (sttInteraction.output_text ?? '').trim();
      const emptySentinel =
        /^["'`]*\s*(string\s+vazia|vazio|sil[eê]ncio|nenhuma\s+fala|sem\s+fala|\[?\s*sil[eê]ncio\s*\]?|\[?\s*ru[ií]do\s*\]?|\[?\s*inaud[ií]vel\s*\]?)\s*["'`]*\.?$/i;
      const transcript =
        !rawTranscript || emptySentinel.test(rawTranscript) ? '' : rawTranscript;

      console.log(
        `[voice-turn] in=${mimeType} b64=${audioBase64.length} norm=${normalized.mimeType} sttMs=${Date.now() - tStt} transcript=${JSON.stringify(transcript)}`
      );

      if (!transcript) {
        res.json({ transcript: '', empty: true });
        return;
      }

      // Layer 1: Deterministic kid-safety filter on the recognized speech BEFORE calling chat model
      const preCheck = evaluateChildPrompt(transcript, config);
      if (!preCheck.allowed) {
        res.json({
          transcript,
          reply: preCheck.redirectReply,
          mood: preCheck.mood,
          moderation: preCheck.action,
          category: preCheck.category,
          reason: preCheck.reason,
          suggestedVideoId: '',
          playVideoNow: false,
          source: 'filtro_local',
        });
        return;
      }

      // Step 2: Fast child-safe reply with full conversation memory (~700ms)
      const historyBlock = formatHistoryContextPrompt(
        history,
        config.childName,
        config.assistantName
      );
      const baseSystem = buildChildSystemInstruction(config, videos);
      const fullSystem = historyBlock
        ? `${baseSystem}\n\n[MEMÓRIA DA CONVERSA — USE ESTES FATOS PARA RESPONDER CONTINUAÇÕES]\n${historyBlock}`
        : baseSystem;
      const contextualPrompt = historyBlock
        ? `Mensagem atual de ${config.childName}: ${transcript}\n(Responda diretamente a esta mensagem considerando o que acabamos de conversar em [MEMÓRIA DA CONVERSA].)`
        : transcript;

      const interaction = await ai.interactions.create({
        model: FAST_CHAT_MODEL,
        system_instruction: fullSystem,
        input: contextualPrompt,
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Resposta infantil curta em português brasileiro.',
              },
              mood: {
                type: 'string',
                description: 'Expressão facial: happy, curious, laughing, shield ou sleepy.',
              },
              safetyAction: {
                type: 'string',
                description: 'Resultado do filtro: permitido, redirecionado ou bloqueado.',
              },
              safetyReason: {
                type: 'string',
                description: 'Explicação curta se redirecionado ou bloqueado.',
              },
              suggestedVideoId: {
                type: 'string',
                description: 'ID de vídeo do cartão SD relacionado ou string vazia.',
              },
              playVideoNow: {
                type: 'boolean',
                description: 'Verdadeiro se a criança pediu para assistir, ver ou tocar um vídeo agora.',
              },
            },
            required: ['reply', 'mood', 'safetyAction', 'suggestedVideoId', 'playVideoNow'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Resposta vazia recebida do modelo.');
      }

      const parsed = JSON.parse(rawText) as {
        reply?: string;
        mood?: string;
        safetyAction?: string;
        safetyReason?: string;
        suggestedVideoId?: string;
        playVideoNow?: boolean;
      };

      const candidateReply = typeof parsed.reply === 'string' ? parsed.reply : '';
      const outputCheck = validateAssistantOutput(candidateReply, config);
      const mood = outputCheck.wasSanitized ? 'shield' : parseSafeMood(parsed.mood);
      const moderation = outputCheck.wasSanitized
        ? 'bloqueado'
        : parsed.safetyAction === 'bloqueado'
          ? 'bloqueado'
          : parsed.safetyAction === 'redirecionado'
            ? 'redirecionado'
            : 'permitido';

      const intent = detectVideoRequest(transcript, videos);
      const geminiVideoId =
        typeof parsed.suggestedVideoId === 'string' &&
        videos.some((v) => v.id === parsed.suggestedVideoId)
          ? parsed.suggestedVideoId
          : '';
      const validVideoId =
        moderation === 'permitido'
          ? geminiVideoId || (intent.wantsVideo ? intent.videoId : '')
          : '';
      const playVideoNow =
        moderation === 'permitido' &&
        Boolean(validVideoId) &&
        Boolean(parsed.playVideoNow || intent.wantsVideo);

      res.json({
        transcript,
        reply: outputCheck.safeText || 'Hmm, pensei tanto que esqueci! Pode perguntar de novo?',
        mood,
        moderation,
        category: outputCheck.category,
        reason: outputCheck.wasSanitized
          ? 'Resposta filtrada pela camada de segurança de saída.'
          : parsed.safetyReason || undefined,
        suggestedVideoId: validVideoId,
        playVideoNow,
        source: 'gemini',
      });
    } catch (err) {
      console.error('Erro no turno de voz Gemini:', err);
      const message =
        err instanceof Error ? err.message : 'Falha ao ouvir e responder agora.';
      res.status(502).json({
        error: `Não consegui responder sua voz agora: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bip S3 server rodando em http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Falha ao iniciar servidor:', err);
  process.exit(1);
});
