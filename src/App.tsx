import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Download,
  HardDrive,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AmoledSimulator } from './components/AmoledSimulator.tsx';
import { FirmwareView } from './components/FirmwareView.tsx';
import { MiniGamesView } from './components/MiniGamesView.tsx';
import { SafetyFilterView } from './components/SafetyFilterView.tsx';
import { SdCardView } from './components/SdCardView.tsx';
import {
  INITIAL_MESSAGES,
  INITIAL_MODERATION_LOG,
  QUICK_CHILD_QUESTIONS,
} from './data/presets.ts';
import type {
  AppTab,
  ChatMessage,
  ModerationAction,
  ModerationLogEntry,
  RobotMood,
  SafetyConfig,
  SdVideo,
} from './types/assistant.ts';
import { buildConversationContext } from './utils/conversationMemory.ts';
import { generateFirmwareFiles } from './utils/espFirmware.ts';
import {
  accumulateShakeEnergy,
  applyGravityCalibration,
  deviceOrientationToGravity,
  normalizeGravity,
  shouldTriggerDizzy,
  type GravityVector,
} from './utils/imuPhysics.ts';
import {
  DEFAULT_HIGH_SCORES,
  updateHighScores,
  type GameHighScores,
  type MiniGameId,
} from './utils/miniGames.ts';
import {
  DEFAULT_SAFETY_CONFIG,
  formatTimeShort,
  parseSafeMood,
} from './utils/safetyFilter.ts';
import { SEED_SD_VIDEOS } from './utils/sdLibrary.ts';
import { playDizzySound } from './utils/soundFx.ts';
import {
  computeRms,
  createVadState,
  DEFAULT_VAD_CONFIG,
  FOLLOW_UP_VAD_CONFIG,
  stepVadState,
} from './utils/voiceActivity.ts';

const STORAGE_KEY_CONFIG = 'bip_s3_safety_config_v1';
const STORAGE_KEY_VIDEOS = 'bip_s3_sd_videos_v1';
const STORAGE_KEY_MESSAGES = 'bip_s3_messages_v1';
const STORAGE_KEY_LOGS = 'bip_s3_moderation_logs_v1';
const STORAGE_KEY_SCORES = 'bip_s3_high_scores_v1';
const STORAGE_KEY_GYRO_CAL = 'bip_s3_gyro_cal_v1';

const MOOD_PREVIEW_BUTTONS: Array<{ mood: RobotMood; label: string }> = [
  { mood: 'happy', label: 'Feliz' },
  { mood: 'excited', label: 'Estrela' },
  { mood: 'dancing', label: 'Dança' },
  { mood: 'laughing', label: 'Rindo' },
  { mood: 'surprised', label: 'Uau!' },
  { mood: 'wink', label: 'Pisca' },
  { mood: 'dizzy', label: 'Tonto' },
  { mood: 'curious', label: 'Curioso' },
  { mood: 'shield', label: 'Escudo' },
  { mood: 'sleepy', label: 'Soneca' },
];

type VoicePersona = 'Puck' | 'Zephyr' | 'Kore';

const VOICE_OPTIONS: Array<{ id: VoicePersona; label: string }> = [
  { id: 'Puck', label: 'Alegre' },
  { id: 'Zephyr', label: 'Doce' },
  { id: 'Kore', label: 'Gentil' },
];

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadSafetyConfig(): SafetyConfig {
  const saved = loadFromStorage<Partial<SafetyConfig>>(STORAGE_KEY_CONFIG, {});
  const rawName = typeof saved.childName === 'string' ? saved.childName.trim() : '';
  const safeChildName =
    !rawName || rawName.toLowerCase() === 'bebe papaulo'
      ? DEFAULT_SAFETY_CONFIG.childName
      : rawName;
  return {
    ...DEFAULT_SAFETY_CONFIG,
    ...saved,
    childName: safeChildName,
    topics: {
      ...DEFAULT_SAFETY_CONFIG.topics,
      ...(saved.topics ?? {}),
    },
  };
}

function loadInitialMessages(): ChatMessage[] {
  const saved = loadFromStorage<ChatMessage[]>(STORAGE_KEY_MESSAGES, INITIAL_MESSAGES);
  return saved.map((msg) =>
    msg.id === 'msg-welcome' && msg.text.includes('Bebe papaulo')
      ? { ...msg, text: msg.text.replaceAll('Bebe papaulo', DEFAULT_SAFETY_CONFIG.childName) }
      : msg
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o áudio gravado.'));
    reader.readAsDataURL(blob);
  });
}

function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('prototipo');
  const [config, setConfig] = useState<SafetyConfig>(() => loadSafetyConfig());
  const [videos, setVideos] = useState<SdVideo[]>(() =>
    loadFromStorage(STORAGE_KEY_VIDEOS, SEED_SD_VIDEOS)
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadInitialMessages());
  const [logs, setLogs] = useState<ModerationLogEntry[]>(() =>
    loadFromStorage(STORAGE_KEY_LOGS, INITIAL_MODERATION_LOG)
  );
  const [highScores, setHighScores] = useState<GameHighScores>(() => ({
    ...DEFAULT_HIGH_SCORES,
    ...loadFromStorage<Partial<GameHighScores>>(STORAGE_KEY_SCORES, {}),
  }));

  const [sdMounted, setSdMounted] = useState(true);
  const [activeVideo, setActiveVideo] = useState<SdVideo | null>(null);
  const [activeGame, setActiveGame] = useState<MiniGameId | null>(null);
  const [mood, setMood] = useState<RobotMood>('happy');
  const [caption, setCaption] = useState(
    () =>
      `Oi, ${loadSafetyConfig().childName}! Eu sou o ${loadSafetyConfig().assistantName}. Toque no meu rostinho para falar comigo!`
  );
  const [promptInput, setPromptInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isFollowUpListening, setIsFollowUpListening] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [apiError, setApiError] = useState('');
  const [brightness, setBrightness] = useState(100);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voicePersona, setVoicePersona] = useState<VoicePersona>('Puck');
  const [gravity, setGravity] = useState<GravityVector>({ x: 0, y: 0 });
  const [gyroCalibration, setGyroCalibration] = useState<GravityVector>(() => {
    const saved = loadFromStorage<Partial<GravityVector>>(STORAGE_KEY_GYRO_CAL, {});
    return normalizeGravity(Number(saved.x) || 0, Number(saved.y) || 0);
  });
  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [gyroNotice, setGyroNotice] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isTtsLoading, setIsTtsLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const vadIntervalRef = useRef<number | null>(null);
  const followUpTimerRef = useRef<number | null>(null);
  const stopReasonRef = useRef<'process' | 'timeout_idle' | 'manual' | 'cancel'>('manual');
  const isFollowUpRef = useRef(false);
  const peakRmsRef = useRef(0);
  const audioCtxHealthyRef = useRef(false);
  const audioChunksRef = useRef<Blob[]>([]);
  const listenTimeoutRef = useRef<number | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const activeTabRef = useRef<AppTab>(activeTab);
  const activeVideoRef = useRef<SdVideo | null>(activeVideo);
  const activeGameRef = useRef<MiniGameId | null>(activeGame);
  const voiceEnabledRef = useRef<boolean>(voiceEnabled);
  const startListeningTurnRef = useRef<(followUp: boolean) => Promise<void>>(async () => {});
  const shakeEnergyRef = useRef(0);
  const lastMotionTimeRef = useRef(0);
  const lastAccelMagRef = useRef(9.81);
  const lastGravityRef = useRef<GravityVector>({ x: 0, y: 0 });
  const rawGravityRef = useRef<GravityVector>({ x: 0, y: 0 });
  const gyroCalibrationRef = useRef<GravityVector>(gyroCalibration);
  const dizzyTimerRef = useRef<number | null>(null);
  const shakeAnimTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    gyroCalibrationRef.current = gyroCalibration;
    try {
      window.localStorage.setItem(STORAGE_KEY_GYRO_CAL, JSON.stringify(gyroCalibration));
    } catch {
      // Ignore quota errors
    }
  }, [gyroCalibration]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    activeVideoRef.current = activeVideo;
  }, [activeVideo]);

  useEffect(() => {
    activeGameRef.current = activeGame;
  }, [activeGame]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(config));
    } catch {
      // Ignore quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_VIDEOS, JSON.stringify(videos));
    } catch {
      // Ignore quota errors
    }
  }, [videos]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_MESSAGES, JSON.stringify(messages.slice(-30)));
    } catch {
      // Ignore quota errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(logs.slice(0, 50)));
    } catch {
      // Ignore quota errors
    }
  }, [logs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_SCORES, JSON.stringify(highScores));
    } catch {
      // Ignore quota errors
    }
  }, [highScores]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading]);

  const triggerDizzy = useCallback(() => {
    if (dizzyTimerRef.current !== null) window.clearTimeout(dizzyTimerRef.current);
    if (shakeAnimTimerRef.current !== null) window.clearTimeout(shakeAnimTimerRef.current);

    setActiveGame(null);
    setActiveVideo(null);
    setIsShaking(true);
    setMood('dizzy');
    setCaption(`Uaaau, ${config.childName}! Mexeu tanto que fiquei tontinho!`);
    shakeEnergyRef.current = 0;
    playDizzySound(voiceEnabled);

    shakeAnimTimerRef.current = window.setTimeout(() => {
      setIsShaking(false);
      shakeAnimTimerRef.current = null;
    }, 760);

    dizzyTimerRef.current = window.setTimeout(() => {
      setMood((curr) => (curr === 'dizzy' ? 'happy' : curr));
      setCaption((curr) =>
        curr.includes('tontinho')
          ? `Ufa, ${config.childName}! Já passou a tontura!`
          : curr
      );
      dizzyTimerRef.current = null;
    }, 3800);
  }, [config.childName, voiceEnabled]);

  useEffect(() => {
    return () => {
      if (dizzyTimerRef.current !== null) window.clearTimeout(dizzyTimerRef.current);
      if (shakeAnimTimerRef.current !== null) window.clearTimeout(shakeAnimTimerRef.current);
    };
  }, []);

  const handleGravityChange = useCallback(
    (nextX: number, nextY: number) => {
      const raw = normalizeGravity(nextX, nextY);
      rawGravityRef.current = raw;
      const next = applyGravityCalibration(raw, gyroCalibrationRef.current);
      const prev = lastGravityRef.current;
      const now = performance.now();
      const dt = Math.max(0.016, (now - (lastMotionTimeRef.current || now - 16)) / 1000);
      lastMotionTimeRef.current = now;

      const delta = Math.hypot(next.x - prev.x, next.y - prev.y);
      lastGravityRef.current = next;
      setGravity(next);

      shakeEnergyRef.current = accumulateShakeEnergy(shakeEnergyRef.current, delta * 1.4, dt);
      if (shouldTriggerDizzy(shakeEnergyRef.current)) {
        triggerDizzy();
      }
    },
    [triggerDizzy]
  );

  const handleCalibrateGyro = useCallback(() => {
    const nextOffset = normalizeGravity(rawGravityRef.current.x, rawGravityRef.current.y);
    gyroCalibrationRef.current = nextOffset;
    setGyroCalibration(nextOffset);
    lastGravityRef.current = { x: 0, y: 0 };
    setGravity({ x: 0, y: 0 });
    shakeEnergyRef.current = 0;
    setGyroNotice('Calibrado! Essa posição agora é o centro.');
  }, []);

  const handleResetGyroCalibration = useCallback(() => {
    const zero = { x: 0, y: 0 };
    gyroCalibrationRef.current = zero;
    setGyroCalibration(zero);
    if (!gyroEnabled) {
      rawGravityRef.current = zero;
    }
    const next = applyGravityCalibration(rawGravityRef.current, zero);
    lastGravityRef.current = next;
    setGravity(next);
    setGyroNotice('Calibração zerada.');
  }, [gyroEnabled]);

  const handleCenterGyro = useCallback(() => {
    rawGravityRef.current = {
      x: gyroCalibrationRef.current.x,
      y: gyroCalibrationRef.current.y,
    };
    lastGravityRef.current = { x: 0, y: 0 };
    setGravity({ x: 0, y: 0 });
    shakeEnergyRef.current = 0;
  }, []);

  // Real device gyroscope & accelerometer listener (phones/tablets)
  useEffect(() => {
    if (!gyroEnabled || typeof window === 'undefined') return;

    const onOrientation = (event: DeviceOrientationEvent) => {
      const raw = deviceOrientationToGravity(event.gamma, event.beta);
      rawGravityRef.current = raw;
      const calibrated = applyGravityCalibration(raw, gyroCalibrationRef.current);
      lastGravityRef.current = calibrated;
      setGravity(calibrated);
    };

    const onMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;
      const x = acc.x ?? 0;
      const y = acc.y ?? 0;
      const z = acc.z ?? 0;
      const mag = Math.hypot(x, y, z);
      const delta = Math.abs(mag - lastAccelMagRef.current) / 9.81;
      lastAccelMagRef.current = mag;

      const now = performance.now();
      const dt = Math.max(0.016, (now - (lastMotionTimeRef.current || now - 16)) / 1000);
      lastMotionTimeRef.current = now;

      shakeEnergyRef.current = accumulateShakeEnergy(shakeEnergyRef.current, delta, dt);
      if (shouldTriggerDizzy(shakeEnergyRef.current)) {
        triggerDizzy();
      }
    };

    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [gyroEnabled, triggerDizzy]);

  const handleToggleGyro = async () => {
    setGyroNotice('');
    if (gyroEnabled) {
      setGyroEnabled(false);
      setGravity({ x: 0, y: 0 });
      lastGravityRef.current = { x: 0, y: 0 };
      return;
    }

    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setGyroNotice('Use os controles de inclinar abaixo neste computador.');
      return;
    }

    const maybePermissionApi = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof maybePermissionApi.requestPermission === 'function') {
      try {
        const res = await maybePermissionApi.requestPermission();
        if (res !== 'granted') {
          setGyroNotice('Permissão do giroscópio negada.');
          return;
        }
      } catch {
        setGyroNotice('Não foi possível ativar o giroscópio neste aparelho.');
        return;
      }
    }

    setGyroEnabled(true);
    setGyroNotice('Giroscópio ativo! Vire ou chacoalhe o celular.');
  };

  const clearFollowUpTimer = useCallback(() => {
    if (followUpTimerRef.current !== null) {
      window.clearTimeout(followUpTimerRef.current);
      followUpTimerRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    clearFollowUpTimer();
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [clearFollowUpTimer]);

  const stopMicTracks = useCallback(() => {
    clearFollowUpTimer();
    if (listenTimeoutRef.current !== null) {
      window.clearTimeout(listenTimeoutRef.current);
      listenTimeoutRef.current = null;
    }
    if (vadIntervalRef.current !== null) {
      window.clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      void ctx.close().catch(() => {});
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setMicLevel(0);
  }, [clearFollowUpTimer]);

  const cancelListening = useCallback(() => {
    stopReasonRef.current = 'cancel';
    clearFollowUpTimer();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.stop();
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    stopMicTracks();
    setIsListening(false);
    setIsFollowUpListening(false);
    isFollowUpRef.current = false;
  }, [clearFollowUpTimer, stopMicTracks]);

  useEffect(() => {
    if (activeTab !== 'prototipo' || activeVideo || activeGame) {
      clearFollowUpTimer();
    }
  }, [activeGame, activeTab, activeVideo, clearFollowUpTimer]);

  useEffect(() => {
    return () => {
      stopAudio();
      cancelListening();
    };
  }, [stopAudio, cancelListening]);

  const speakWithBrowserFallback = useCallback(
    (text: string, onFinished?: () => void): boolean => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return false;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'pt-BR';
        const voices = window.speechSynthesis.getVoices();
        const ptBrVoice =
          voices.find((v) => v.lang.toLowerCase() === 'pt-br') ||
          voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
        if (ptBrVoice) utter.voice = ptBrVoice;
        utter.pitch = 1.1;
        utter.rate = 1.02;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => {
          setIsSpeaking(false);
          if (onFinished) onFinished();
        };
        utter.onerror = () => {
          setIsSpeaking(false);
        };
        window.speechSynthesis.speak(utter);
        return true;
      } catch {
        setIsSpeaking(false);
        return false;
      }
    },
    []
  );

  const speakText = useCallback(
    async (
      text: string,
      targetMood: RobotMood = mood,
      allowToggleStop = false,
      onFinished?: () => void
    ) => {
      if (allowToggleStop && isSpeaking) {
        stopAudio();
        return;
      }
      if (!voiceEnabled || !text.trim()) {
        return;
      }

      stopAudio();
      const cacheKey = `${voicePersona}:${targetMood}:${text.trim()}`;
      let audioSrc = ttsCacheRef.current.get(cacheKey);

      if (!audioSrc) {
        setIsTtsLoading(true);
        try {
          const response = await fetch('/api/assistant/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: text.trim(),
              mood: targetMood,
              voice: voicePersona,
            }),
          });
          const data = await response.json();
          if (!response.ok || !data?.audioBase64) {
            throw new Error(data?.error || 'Não foi possível gerar a voz simpática.');
          }
          const mime = data.mimeType || 'audio/wav';
          audioSrc = `data:${mime};base64,${data.audioBase64}`;
          ttsCacheRef.current.set(cacheKey, audioSrc);
        } catch {
          setIsTtsLoading(false);
          const spokeFallback = speakWithBrowserFallback(text.trim(), onFinished);
          if (!spokeFallback && onFinished) {
            onFinished();
          }
          return;
        } finally {
          setIsTtsLoading(false);
        }
      }

      try {
        const audio = new Audio(audioSrc);
        audioRef.current = audio;
        audio.onplay = () => setIsSpeaking(true);
        audio.onended = () => {
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          setIsSpeaking(false);
          if (onFinished) {
            onFinished();
          }
        };
        audio.onerror = () => {
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          setIsSpeaking(false);
          speakWithBrowserFallback(text.trim(), onFinished);
        };
        await audio.play();
      } catch {
        setIsSpeaking(false);
        speakWithBrowserFallback(text.trim(), onFinished);
      }
    },
    [isSpeaking, mood, speakWithBrowserFallback, stopAudio, voiceEnabled, voicePersona]
  );

  const handleToggleVoice = () => {
    if (voiceEnabled) {
      stopAudio();
    }
    setVoiceEnabled((v) => !v);
  };

  const handleAsk = async (rawQuestion?: string) => {
    const question = (rawQuestion ?? promptInput).trim();
    if (!question || isLoading) return;

    cancelListening();
    setApiError('');
    setActiveVideo(null);
    setActiveTab('prototipo');
    if (!rawQuestion) setPromptInput('');

    // Capture full prior conversation context before appending the new question
    const historyPayload = buildConversationContext(messagesRef.current);

    const time = formatTimeShort();
    const childMsg: ChatMessage = {
      id: `child-${Date.now()}`,
      role: 'child',
      text: question,
      timestamp: time,
      moderation: 'permitido',
    };
    const nextWithChild = [...messagesRef.current, childMsg];
    messagesRef.current = nextWithChild;
    setMessages(nextWithChild);
    setIsLoading(true);
    setMood('thinking');

    try {
      const response = await fetch('/api/assistant/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: question,
          config,
          history: historyPayload,
          videos: sdMounted
            ? videos.map((v) => ({ id: v.id, title: v.title, category: v.category }))
            : [],
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Não foi possível responder agora.');
      }

      const replyText: string =
        data.reply || 'Hmm, minha anteninha deu uma piscada. Pode perguntar de novo?';
      const replyMood = parseSafeMood(data.mood);
      const moderation: ModerationAction =
        data.moderation === 'bloqueado' || data.moderation === 'redirecionado'
          ? data.moderation
          : 'permitido';

      const suggestedVideoId = data.suggestedVideoId || undefined;
      const playVideoNow = Boolean(data.playVideoNow && suggestedVideoId && sdMounted);

      const assistantMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        text: replyText,
        timestamp: formatTimeShort(),
        mood: replyMood,
        moderation,
        filterReason: data.reason,
        suggestedVideoId,
        playVideoNow,
        source: data.source === 'filtro_local' ? 'filtro_local' : 'gemini',
      };

      const nextWithBot = [...messagesRef.current, assistantMsg];
      messagesRef.current = nextWithBot;
      setMessages(nextWithBot);
      setMood(replyMood);
      setCaption(replyText);

      const logEntry: ModerationLogEntry = {
        id: `log-${Date.now()}`,
        timestamp: formatTimeShort(),
        promptPreview: question.slice(0, 80),
        action: moderation,
        category: data.category,
        detail:
          data.reason ||
          (playVideoNow
            ? `IA acessou /sdcard/videos/ e iniciou reprodução automática.`
            : moderation === 'permitido'
              ? `Respondido via Gemini com memória (${historyPayload.length} turnos).`
              : 'Mensagem redirecionada pelo filtro infantil.'),
      };
      setLogs((prev) => [logEntry, ...prev]);

      if (playVideoNow && suggestedVideoId) {
        const videoToPlay = videos.find((v) => v.id === suggestedVideoId);
        if (videoToPlay) {
          stopAudio();
          setActiveVideo(videoToPlay);
          if (voiceEnabled) {
            void speakText(replyText, replyMood, false);
          }
          return;
        }
      }

      if (voiceEnabled) {
        void speakText(replyText, replyMood, false);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Erro ao conectar com o assistente.';
      setApiError(message);
      setMood('curious');
      setCaption('Ops, fiquei sem sinal agora. Tenta de novo daqui a pouco!');
    } finally {
      setIsLoading(false);
    }
  };

  const startListeningTurn = useCallback(
    async (isFollowUp: boolean) => {
      if (isLoading || isTranscribing) return;
      if (isFollowUp && (activeTabRef.current !== 'prototipo' || activeVideoRef.current || activeGameRef.current)) {
        return;
      }

      if (!isFollowUp) {
        setApiError('');
      }
      stopAudio();
      stopMicTracks();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function' ||
        typeof MediaRecorder === 'undefined'
      ) {
        if (!isFollowUp) {
          setMood('curious');
          setApiError(
            'Este navegador não permite usar o microfone. Você também pode digitar a pergunta ao lado!'
          );
        }
        return;
      }

      try {
        // Warm up AudioContext synchronously (or as early as possible before awaits) so browsers keep it running
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        let prewarmedCtx: AudioContext | null = null;
        if (AudioCtx) {
          try {
            prewarmedCtx = new AudioCtx();
            audioContextRef.current = prewarmedCtx;
            if (prewarmedCtx.state === 'suspended') {
              void prewarmedCtx.resume().catch(() => {});
            }
          } catch {
            prewarmedCtx = null;
          }
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;

        const mimeType = getSupportedAudioMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        mediaRecorderRef.current = recorder;
        audioChunksRef.current = [];
        stopReasonRef.current = 'process';
        isFollowUpRef.current = isFollowUp;

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        recorder.onerror = () => {
          stopMicTracks();
          mediaRecorderRef.current = null;
          setIsListening(false);
          setIsFollowUpListening(false);
          setIsTranscribing(false);
          setMood('curious');
          setApiError('Ocorreu um erro ao gravar sua voz pelo microfone.');
        };

        recorder.onstop = () => {
          const reason = stopReasonRef.current;
          const wasFollowUp = isFollowUpRef.current;

          stopMicTracks();
          mediaRecorderRef.current = null;
          setIsListening(false);
          setIsFollowUpListening(false);
          isFollowUpRef.current = false;

          const finalMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
          const audioBlob = new Blob(audioChunksRef.current, { type: finalMime });
          audioChunksRef.current = [];

          if (reason === 'cancel') {
            return;
          }

          // Only skip sending if the audio is empty, or if a follow-up auto-listen was genuinely silent
          const shouldSkipSilentFollowUp =
            wasFollowUp &&
            reason === 'timeout_idle' &&
            audioCtxHealthyRef.current &&
            peakRmsRef.current < 0.006;

          if (audioBlob.size < 450 || shouldSkipSilentFollowUp) {
            // Return smoothly to initial idle state waiting for the next tap on the face
            setMood('happy');
            setCaption(
              wasFollowUp
                ? `Tô por aqui, ${config.childName}! Toca no meu rostinho quando quiser conversar de novo.`
                : `Quando quiser falar comigo, ${config.childName}, é só tocar no meu rostinho!`
            );
            return;
          }

          void (async () => {
            setIsTranscribing(true);
            setMood('thinking');
            try {
              const historyPayload = buildConversationContext(messagesRef.current);
              const audioBase64 = await blobToBase64(audioBlob);
              const response = await fetch('/api/assistant/voice-turn', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  audioBase64,
                  mimeType: finalMime,
                  config,
                  history: historyPayload,
                  videos: sdMounted
                    ? videos.map((v) => ({ id: v.id, title: v.title, category: v.category }))
                    : [],
                }),
              });
              const data = await response.json();
              if (!response.ok) {
                throw new Error(data?.error || 'Não consegui ouvir e responder agora.');
              }
              const transcript =
                typeof data?.transcript === 'string' ? data.transcript.trim() : '';
              if (!transcript || data?.empty) {
                setMood('happy');
                setCaption(
                  wasFollowUp
                    ? `Tô por aqui, ${config.childName}! Toca no meu rostinho quando quiser conversar.`
                    : `Não ouvi direitinho, ${config.childName}. Toca no meu rostinho para falar de novo!`
                );
                return;
              }

              const childMsg: ChatMessage = {
                id: `child-${Date.now()}`,
                role: 'child',
                text: transcript,
                timestamp: formatTimeShort(),
                moderation: 'permitido',
              };
              const nextWithChild = [...messagesRef.current, childMsg];
              messagesRef.current = nextWithChild;
              setMessages(nextWithChild);
              setActiveVideo(null);
              setActiveTab('prototipo');

              const replyText: string =
                data.reply || 'Hmm, minha anteninha deu uma piscada. Pode perguntar de novo?';
              const replyMood = parseSafeMood(data.mood);
              const moderation: ModerationAction =
                data.moderation === 'bloqueado' || data.moderation === 'redirecionado'
                  ? data.moderation
                  : 'permitido';
              const suggestedVideoId = data.suggestedVideoId || undefined;
              const playVideoNow = Boolean(data.playVideoNow && suggestedVideoId && sdMounted);

              const assistantMsg: ChatMessage = {
                id: `bot-${Date.now() + 1}`,
                role: 'assistant',
                text: replyText,
                timestamp: formatTimeShort(),
                mood: replyMood,
                moderation,
                filterReason: data.reason,
                suggestedVideoId,
                playVideoNow,
                source: data.source === 'filtro_local' ? 'filtro_local' : 'gemini',
              };

              const nextWithBot = [...messagesRef.current, assistantMsg];
              messagesRef.current = nextWithBot;
              setMessages(nextWithBot);
              setMood(replyMood);
              setCaption(replyText);

              setLogs((prev) => [
                {
                  id: `log-${Date.now()}`,
                  timestamp: formatTimeShort(),
                  promptPreview: transcript.slice(0, 80),
                  action: moderation,
                  category: data.category,
                  detail:
                    data.reason ||
                    (playVideoNow
                      ? `IA acessou /sdcard/videos/ e iniciou reprodução automática.`
                      : moderation === 'permitido'
                        ? `Respondido via voz com memória (${historyPayload.length} turnos).`
                        : 'Mensagem redirecionada pelo filtro infantil.'),
                },
                ...prev,
              ]);

              if (playVideoNow && suggestedVideoId) {
                const videoToPlay = videos.find((v) => v.id === suggestedVideoId);
                if (videoToPlay) {
                  stopAudio();
                  setActiveVideo(videoToPlay);
                  if (voiceEnabledRef.current) {
                    void speakText(replyText, replyMood, false);
                  }
                  return;
                }
              }

              if (voiceEnabledRef.current) {
                void speakText(replyText, replyMood, false, () => {
                  // After Bip finishes speaking, wait briefly (echo guard) then listen for follow-up reply!
                  clearFollowUpTimer();
                  followUpTimerRef.current = window.setTimeout(() => {
                    followUpTimerRef.current = null;
                    if (
                      activeTabRef.current === 'prototipo' &&
                      !activeVideoRef.current &&
                      !activeGameRef.current &&
                      voiceEnabledRef.current
                    ) {
                      void startListeningTurnRef.current(true);
                    }
                  }, 500);
                });
              }
            } catch (err) {
              const message =
                err instanceof Error ? err.message : 'Falha ao ouvir pelo microfone.';
              setApiError(message);
              setMood('curious');
              setCaption('Ops, não consegui ouvir agora. Tenta tocar de novo ou digitar!');
            } finally {
              setIsTranscribing(false);
            }
          })();
        };

        // Start MediaRecorder without timeslice so WebM/MP4 headers stay intact for speech recognition
        recorder.start();
        setIsListening(true);
        setIsFollowUpListening(isFollowUp);
        setMood('listening');

        // Web Audio real-time silence detector (VAD)
        const vadConfig = isFollowUp ? FOLLOW_UP_VAD_CONFIG : DEFAULT_VAD_CONFIG;
        peakRmsRef.current = 0;
        audioCtxHealthyRef.current = false;

        if (prewarmedCtx) {
          try {
            if (prewarmedCtx.state === 'suspended') {
              await prewarmedCtx.resume().catch(() => {});
            }
            const source = prewarmedCtx.createMediaStreamSource(stream);
            const analyser = prewarmedCtx.createAnalyser();
            analyser.fftSize = 512;
            source.connect(analyser);

            const samples = new Float32Array(analyser.fftSize);
            let vadState = createVadState();
            let lastTick = performance.now();

            vadIntervalRef.current = window.setInterval(() => {
              const now = performance.now();
              const dtMs = now - lastTick;
              lastTick = now;

              if (prewarmedCtx && prewarmedCtx.state === 'running') {
                audioCtxHealthyRef.current = true;
              }

              analyser.getFloatTimeDomainData(samples);
              const rms = computeRms(samples);
              if (rms > peakRmsRef.current) {
                peakRmsRef.current = rms;
              }

              const step = stepVadState(vadState, rms, dtMs, vadConfig);
              vadState = step.state;
              setMicLevel(step.micLevel);

              if (step.action === 'process' || step.action === 'timeout_idle') {
                stopReasonRef.current = step.action;
                if (mediaRecorderRef.current?.state === 'recording') {
                  mediaRecorderRef.current.stop();
                }
              }
            }, 50);
          } catch {
            // Fallback hard cap if AudioContext connection fails
            listenTimeoutRef.current = window.setTimeout(() => {
              stopReasonRef.current = 'process';
              if (mediaRecorderRef.current?.state === 'recording') {
                mediaRecorderRef.current.stop();
              }
            }, vadConfig.initialSilenceTimeoutMs);
          }
        } else {
          // Fallback hard cap if AudioContext is unavailable
          listenTimeoutRef.current = window.setTimeout(() => {
            stopReasonRef.current = 'process';
            if (mediaRecorderRef.current?.state === 'recording') {
              mediaRecorderRef.current.stop();
            }
          }, vadConfig.initialSilenceTimeoutMs);
        }
      } catch (err) {
        stopMicTracks();
        setIsListening(false);
        setIsFollowUpListening(false);
        isFollowUpRef.current = false;
        if (!isFollowUp) {
          setMood('curious');
          const isDenied =
            err instanceof DOMException &&
            (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
          setApiError(
            isDenied
              ? 'Permissão do microfone negada. Libere o microfone no navegador para falar com o Bip.'
              : 'Não foi possível acessar o microfone deste dispositivo.'
          );
        }
      }
    },
    [
      clearFollowUpTimer,
      config,
      isLoading,
      isTranscribing,
      sdMounted,
      speakText,
      stopAudio,
      stopMicTracks,
      videos,
    ]
  );

  useEffect(() => {
    startListeningTurnRef.current = startListeningTurn;
  }, [startListeningTurn]);

  const handleTapFaceToTalk = async () => {
    if (isLoading || isTranscribing) return;

    if (isSpeaking) {
      stopAudio();
      return;
    }

    if (isListening) {
      stopReasonRef.current = 'manual';
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state === 'recording') {
        recorder.stop();
      }
      return;
    }

    await startListeningTurn(false);
  };

  const handleStartGame = (gameId: MiniGameId) => {
    cancelListening();
    stopAudio();
    setActiveVideo(null);
    setActiveGame(gameId);
    setActiveTab('prototipo');
  };

  const handleFinishGameScore = (
    gameId: MiniGameId,
    value: number,
    celebrateMood: RobotMood,
    summary: string
  ) => {
    const result = updateHighScores(highScores, gameId, value);
    setHighScores(result.next);
    setMood(result.isNewRecord ? 'excited' : celebrateMood);
    setCaption(result.isNewRecord ? `Novo recorde! ${summary}` : summary);
  };

  const handlePlayVideo = (video: SdVideo) => {
    if (!sdMounted) {
      setSdMounted(true);
    }
    cancelListening();
    setActiveGame(null);
    setActiveVideo(video);
    setActiveTab('prototipo');
    stopAudio();
  };

  const handleQuickDownloadMain = () => {
    const files = generateFirmwareFiles(config);
    const pinFile = files[0];
    const blob = new Blob([pinFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = pinFile.key;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleResetConversation = () => {
    cancelListening();
    stopAudio();
    messagesRef.current = INITIAL_MESSAGES;
    setMessages(INITIAL_MESSAGES);
    setActiveVideo(null);
    setActiveGame(null);
    setMood('happy');
    setCaption(
      `Oi, ${config.childName}! Eu sou o ${config.assistantName}. Toque no meu rostinho para falar comigo!`
    );
    setApiError('');
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 flex flex-col">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('prototipo')}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            {config.assistantName} S3
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            className="flex h-full items-center gap-4 overflow-x-auto sm:gap-7"
            aria-label="Navegação principal"
          >
            {(
              [
                { id: 'prototipo', label: 'Protótipo' },
                { id: 'jogos', label: 'Jogos' },
                { id: 'sdcard', label: 'Cartão SD' },
                { id: 'filtro', label: 'Filtro' },
                { id: 'firmware', label: 'Firmware' },
              ] as Array<{ id: AppTab; label: string }>
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex h-full items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
                    active ? 'text-teal-700' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-teal-600" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={handleQuickDownloadMain}
            className="hidden sm:inline-flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <Download className="h-3.5 w-3.5" />
            Baixar Código
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {activeTab === 'prototipo' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            {/* Left Stage: Interactive 480x480 AMOLED Hardware Bezel */}
            <div className="lg:col-span-5 space-y-6">
              <AmoledSimulator
                assistantName={config.assistantName}
                childName={config.childName}
                mood={mood}
                caption={caption}
                isLoading={isLoading}
                isListening={isListening}
                isFollowUpListening={isFollowUpListening}
                micLevel={micLevel}
                isTranscribing={isTranscribing}
                isSpeaking={isSpeaking}
                isTtsLoading={isTtsLoading}
                sdMounted={sdMounted}
                activeVideo={activeVideo}
                activeGame={activeGame}
                highScores={highScores}
                gravity={gravity}
                isShaking={isShaking}
                onStopVideo={() => setActiveVideo(null)}
                onStopGame={() => setActiveGame(null)}
                onOpenSdLibrary={() => setActiveTab('sdcard')}
                onOpenGames={() => setActiveTab('jogos')}
                onFinishGameScore={handleFinishGameScore}
                onTapFaceToTalk={() => void handleTapFaceToTalk()}
                onQuickSleep={() => {
                  setActiveGame(null);
                  setActiveVideo(null);
                  const next = mood === 'sleepy' ? 'happy' : 'sleepy';
                  setMood(next);
                  setCaption(
                    next === 'sleepy'
                      ? 'Boa noite... toque em Acordar quando quiser conversar!'
                      : 'Bom dia! Prontinho para novas perguntas!'
                  );
                }}
                onFilterTap={() => setActiveTab('filtro')}
                brightness={brightness}
                onChangeBrightness={setBrightness}
                voiceEnabled={voiceEnabled}
                onToggleVoice={handleToggleVoice}
              />

              {/* Compact expression & brightness strip under the hardware bezel */}
              <div className="mx-auto w-full max-w-[440px] rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-600">
                    <span>Animações e expressões</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('jogos')}
                      className="text-[11px] font-medium text-teal-700 hover:underline"
                    >
                      Abrir mini jogos
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {MOOD_PREVIEW_BUTTONS.map((btn) => (
                      <button
                        key={btn.mood}
                        type="button"
                        onClick={() => {
                          setActiveVideo(null);
                          setActiveGame(null);
                          if (btn.mood === 'dizzy') {
                            triggerDizzy();
                          } else {
                            setMood(btn.mood);
                          }
                        }}
                        className={`h-8 rounded-lg px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          mood === btn.mood && !activeVideo && !activeGame
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Gyroscope / Accelerometer QMI8658 Interactive Controls */}
                <div className="rounded-xl bg-slate-50 p-3 space-y-2.5 border border-slate-200/80">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <Compass className="h-3.5 w-3.5 text-teal-600" />
                      Giroscópio (QMI8658)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCenterGyro}
                        className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200/70"
                      >
                        Centralizar
                      </button>
                      <button
                        type="button"
                        onClick={triggerDizzy}
                        data-testid="shake-bip-button"
                        className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950 transition-colors hover:bg-amber-300"
                      >
                        <Sparkles className="h-3 w-3" />
                        Chacoalhar!
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="gyro-tilt-x" className="flex justify-between text-[11px] text-slate-600">
                        <span>Lado a lado</span>
                        <span className="font-mono tabular-nums">{Math.round(gravity.x * 100)}%</span>
                      </label>
                      <input
                        id="gyro-tilt-x"
                        type="range"
                        min={-100}
                        max={100}
                        value={Math.round(gravity.x * 100)}
                        onChange={(e) =>
                          handleGravityChange(
                            Number(e.target.value) / 100 + gyroCalibration.x,
                            rawGravityRef.current.y
                          )
                        }
                        className="mt-1 w-full cursor-pointer accent-teal-600"
                      />
                    </div>
                    <div>
                      <label htmlFor="gyro-tilt-y" className="flex justify-between text-[11px] text-slate-600">
                        <span>Cima / baixo</span>
                        <span className="font-mono tabular-nums">{Math.round(gravity.y * 100)}%</span>
                      </label>
                      <input
                        id="gyro-tilt-y"
                        type="range"
                        min={-100}
                        max={100}
                        value={Math.round(gravity.y * 100)}
                        onChange={(e) =>
                          handleGravityChange(
                            rawGravityRef.current.x,
                            Number(e.target.value) / 100 + gyroCalibration.y
                          )
                        }
                        className="mt-1 w-full cursor-pointer accent-teal-600"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleGyro()}
                      className={`h-7 rounded-lg px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        gyroEnabled
                          ? 'bg-teal-600 text-white'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {gyroEnabled ? 'Sensor do aparelho ativo' : 'Usar sensor do celular'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCalibrateGyro}
                      data-testid="calibrate-gyro-button"
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-100"
                    >
                      <Crosshair className="h-3 w-3 text-teal-600" />
                      Calibrar
                    </button>
                    {(Math.abs(gyroCalibration.x) > 0.01 ||
                      Math.abs(gyroCalibration.y) > 0.01) && (
                      <button
                        type="button"
                        onClick={handleResetGyroCalibration}
                        data-testid="reset-gyro-cal-button"
                        className="h-7 rounded-lg px-2 text-[11px] font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-700"
                      >
                        Zerar
                      </button>
                    )}
                  </div>
                  {gyroNotice && (
                    <p
                      className="text-[10.5px] text-teal-700"
                      data-testid="gyro-notice"
                    >
                      {gyroNotice}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600">
                    <span>Tom de voz natural</span>
                    <span className="font-mono text-slate-400">Gemini TTS</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {VOICE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          stopAudio();
                          setVoicePersona(opt.id);
                        }}
                        className={`h-8 rounded-lg px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                          voicePersona === opt.id
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="amoled-brightness"
                    className="flex items-center justify-between text-xs font-medium text-slate-600"
                  >
                    <span>Brilho da tela AMOLED</span>
                    <span className="font-mono tabular-nums text-slate-900">{brightness}%</span>
                  </label>
                  <input
                    id="amoled-brightness"
                    type="range"
                    min={55}
                    max={110}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="mt-1.5 w-full cursor-pointer accent-teal-600"
                  />
                </div>
              </div>
            </div>

            {/* Right Control & Q&A Deck */}
            <div className="lg:col-span-7 flex flex-col space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    Conversa segura com Gemini
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {config.childName} · Perfil {config.ageBand} anos · Máximo {config.maxAnswerSentences} frases por resposta · Filtro parental ativo
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetConversation}
                  className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:self-auto"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Nova conversa
                </button>
              </div>

              {/* Conversation transcript panel */}
              <section
                className="flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden"
                aria-label="Histórico da conversa"
              >
                <div className="h-[272px] overflow-y-auto p-5 space-y-3.5">
                  {messages.map((msg) => {
                    const suggested = msg.suggestedVideoId
                      ? videos.find((v) => v.id === msg.suggestedVideoId)
                      : undefined;
                    const isChild = msg.role === 'child';

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isChild ? 'items-end' : 'items-start'}`}
                      >
                        <div className="mb-1 text-[11px] text-slate-400">
                          {isChild ? config.childName : config.assistantName}
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono tabular-nums">{msg.timestamp}</span>
                          {!isChild && msg.moderation !== 'permitido' && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-medium text-amber-700">
                                {msg.moderation === 'bloqueado' ? 'Bloqueado pelo filtro' : 'Redirecionado'}
                              </span>
                            </>
                          )}
                        </div>

                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            isChild
                              ? 'bg-teal-600 text-white'
                              : msg.moderation !== 'permitido'
                                ? 'bg-amber-50 text-amber-950 border border-amber-200'
                                : 'bg-slate-100 text-slate-900'
                          }`}
                        >
                          {msg.moderation !== 'permitido' && (
                            <span className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Escudo infantil
                            </span>
                          )}
                          <p>{msg.text}</p>
                        </div>

                        {suggested && sdMounted && (
                          <button
                            type="button"
                            onClick={() => handlePlayVideo(suggested)}
                            className="mt-2 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50"
                          >
                            <Play className="h-3 w-3 fill-teal-600 text-teal-600" />
                            Assistir no SD: {suggested.title}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {isLoading && (
                    <div className="flex flex-col items-start">
                      <div className="mb-1 text-[11px] text-slate-400">
                        {config.assistantName} · pensando
                      </div>
                      <div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-600">
                        Preparando uma resposta segura e divertida...
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {apiError && (
                  <div
                    className="border-t border-red-200 bg-red-50 px-5 py-2.5 text-xs font-medium text-red-700"
                    role="alert"
                  >
                    {apiError}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAsk();
                  }}
                  className="border-t border-slate-200 bg-slate-50/70 p-3.5 flex gap-2.5"
                >
                  <label htmlFor="child-question-input" className="sr-only">
                    Pergunta para o assistente infantil
                  </label>
                  <input
                    id="child-question-input"
                    type="text"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder="Faça uma pergunta para testar o robô e o filtro..."
                    maxLength={400}
                    className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                  <button
                    type="submit"
                    disabled={isLoading || !promptInput.trim()}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-teal-600 px-5 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    <Send className="h-4 w-4" />
                    Enviar
                  </button>
                </form>
              </section>

              {/* Suggested questions (including a safe filter test) */}
              <div>
                <div className="mb-2.5 text-xs font-medium text-slate-600">
                  Perguntas rápidas para testar
                </div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_CHILD_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void handleAsk(q)}
                      disabled={isLoading}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50/60 hover:text-teal-800 disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Compact SD card quick strip right below the Q&A */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <HardDrive className="h-4 w-4 text-teal-600" />
                    Atalhos do cartão SD
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('sdcard')}
                    className="text-xs font-medium text-teal-700 hover:underline"
                  >
                    Abrir pasta completa
                  </button>
                </div>

                {!sdMounted ? (
                  <p className="text-xs text-slate-500">
                    Cartão SD ejetado. Monte novamente na aba Cartão SD para reproduzir vídeos.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {videos.slice(0, 4).map((video) => (
                      <button
                        key={video.id}
                        type="button"
                        onClick={() => handlePlayVideo(video)}
                        className="group text-left focus-visible:outline-2 focus-visible:outline-teal-600 rounded-xl"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-900">
                          {video.thumbnailUrl ? (
                            <img
                              src={video.thumbnailUrl}
                              alt={video.title}
                              referrerPolicy="no-referrer"
                              className={`h-full w-full object-cover transition-transform duration-300 ${
                                video.id === 'vid-jardim'
                                  ? 'scale-[1.12] group-hover:scale-[1.17]'
                                  : 'group-hover:scale-105'
                              }`}
                            />
                          ) : (
                            <div
                              className="flex h-full w-full items-center justify-center"
                              style={{
                                background: `radial-gradient(circle, ${video.accentColor}55, #0F172A)`,
                              }}
                            >
                              <Play className="h-5 w-5 text-white/90" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-black/15 transition-colors group-hover:bg-black/30" />
                        </div>
                        <div className="mt-1.5 truncate text-xs font-medium text-slate-800 group-hover:text-teal-700">
                          {video.title}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTab === 'jogos' && (
          <MiniGamesView
            childName={config.childName}
            highScores={highScores}
            onStartGame={handleStartGame}
            onPreviewAnimation={(nextMood, nextCaption) => {
              setActiveVideo(null);
              setActiveGame(null);
              setMood(nextMood);
              setCaption(nextCaption);
              setActiveTab('prototipo');
            }}
          />
        )}

        {activeTab === 'sdcard' && (
          <SdCardView
            videos={videos}
            sdMounted={sdMounted}
            onToggleMount={() => {
              if (sdMounted) setActiveVideo(null);
              setSdMounted((m) => !m);
            }}
            onPlayVideo={handlePlayVideo}
            onAddVideo={(v) => setVideos((prev) => [v, ...prev])}
            onDeleteVideo={(id) => {
              setVideos((prev) => prev.filter((v) => v.id !== id));
              if (activeVideo?.id === id) setActiveVideo(null);
            }}
          />
        )}

        {activeTab === 'filtro' && (
          <SafetyFilterView
            config={config}
            logs={logs}
            onChangeConfig={setConfig}
            onClearLogs={() => setLogs([])}
          />
        )}

        {activeTab === 'firmware' && <FirmwareView config={config} />}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Bip S3 · Protótipo educativo para Waveshare ESP32-S3-Touch-AMOLED-2.16 (480×480)</span>
          <span>Filtro parental local + Gemini server-side · Vídeos simulados de /sdcard/videos/</span>
        </div>
      </footer>
    </div>
  );
}
