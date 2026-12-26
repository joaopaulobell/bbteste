export type VadPhase = 'initial_wait' | 'speaking' | 'trailing_silence';

export type VadAction = 'continue' | 'process' | 'timeout_idle';

export interface VadConfig {
  /** Base RMS amplitude threshold considered speech (0..1) */
  speechThreshold: number;
  /** Minimum ms of voice above threshold to confirm real speech (filters clicks/taps) */
  minSpeechConfirmMs: number;
  /** Trailing silence duration after speech before auto-processing the question */
  silenceStopMs: number;
  /** Maximum initial wait for the user to start speaking before returning to idle */
  initialSilenceTimeoutMs: number;
  /** Hard cap on a single recorded utterance */
  maxUtteranceMs: number;
}

export const DEFAULT_VAD_CONFIG: VadConfig = {
  speechThreshold: 0.008,
  minSpeechConfirmMs: 160,
  silenceStopMs: 1450,
  initialSilenceTimeoutMs: 7500,
  maxUtteranceMs: 16000,
};

export const FOLLOW_UP_VAD_CONFIG: VadConfig = {
  ...DEFAULT_VAD_CONFIG,
  initialSilenceTimeoutMs: 5500,
  silenceStopMs: 1350,
};

export interface VadState {
  phase: VadPhase;
  elapsedMs: number;
  speechAccumMs: number;
  silenceAccumMs: number;
  hasConfirmedSpeech: boolean;
  noiseFloor: number;
  smoothedLevel: number;
}

export interface VadStepResult {
  state: VadState;
  action: VadAction;
  /** Normalized visual mic energy (0..1) for subtle glow feedback */
  micLevel: number;
}

export function createVadState(initialNoiseFloor: number = 0.004): VadState {
  return {
    phase: 'initial_wait',
    elapsedMs: 0,
    speechAccumMs: 0,
    silenceAccumMs: 0,
    hasConfirmedSpeech: false,
    noiseFloor: Math.max(0.0015, Math.min(0.03, initialNoiseFloor)),
    smoothedLevel: 0,
  };
}

/**
 * Computes Root Mean Square (RMS) energy of a time-domain float waveform buffer.
 */
export function computeRms(samples: ArrayLike<number>): number {
  const len = samples.length;
  if (!len) return 0;
  let sumSq = 0;
  for (let i = 0; i < len; i += 1) {
    const v = samples[i];
    sumSq += v * v;
  }
  return Math.sqrt(sumSq / len);
}

/**
 * Pure voice-activity detector (VAD) state machine:
 * - Waits for speech up to `initialSilenceTimeoutMs` (returns `timeout_idle` if silent)
 * - Detects end-of-utterance after `silenceStopMs` of silence (returns `process`)
 * - Caps total capture at `maxUtteranceMs` (returns `process` if speech was heard, else `timeout_idle`)
 */
export function stepVadState(
  prev: VadState,
  rmsRaw: number,
  dtMsRaw: number,
  config: VadConfig = DEFAULT_VAD_CONFIG
): VadStepResult {
  const rms = Number.isFinite(rmsRaw) ? Math.max(0, rmsRaw) : 0;
  const dtMs = Number.isFinite(dtMsRaw) ? Math.max(0, Math.min(250, dtMsRaw)) : 16;

  const elapsedMs = prev.elapsedMs + dtMs;
  const smoothedLevel = prev.smoothedLevel * 0.6 + rms * 0.4;

  // Adapt noise floor slowly only while not confirmed speaking
  const dynamicThreshold = Math.max(config.speechThreshold, prev.noiseFloor * 2.2);
  const isLoud = rms >= dynamicThreshold;

  const nextNoiseFloor = !isLoud
    ? Math.max(0.0015, Math.min(0.03, prev.noiseFloor * 0.96 + rms * 0.04))
    : prev.noiseFloor;

  let speechAccumMs = prev.speechAccumMs;
  let silenceAccumMs = prev.silenceAccumMs;
  let hasConfirmedSpeech = prev.hasConfirmedSpeech;
  let phase: VadPhase = prev.phase;

  if (isLoud) {
    speechAccumMs += dtMs;
    silenceAccumMs = 0;
    if (speechAccumMs >= config.minSpeechConfirmMs) {
      hasConfirmedSpeech = true;
      phase = 'speaking';
    }
  } else if (hasConfirmedSpeech) {
    silenceAccumMs += dtMs;
    phase = 'trailing_silence';
  } else {
    // Softly decay brief non-speech blips so isolated clicks don't trigger recording
    speechAccumMs = Math.max(0, speechAccumMs - dtMs * 0.5);
    phase = 'initial_wait';
  }

  let action: VadAction = 'continue';

  if (elapsedMs >= config.maxUtteranceMs) {
    action = hasConfirmedSpeech ? 'process' : 'timeout_idle';
  } else if (!hasConfirmedSpeech && elapsedMs >= config.initialSilenceTimeoutMs) {
    action = 'timeout_idle';
  } else if (hasConfirmedSpeech && silenceAccumMs >= config.silenceStopMs) {
    action = 'process';
  }

  const micLevel = Math.min(1, Math.max(0, (smoothedLevel - nextNoiseFloor * 0.8) / 0.14));

  return {
    state: {
      phase,
      elapsedMs,
      speechAccumMs,
      silenceAccumMs,
      hasConfirmedSpeech,
      noiseFloor: nextNoiseFloor,
      smoothedLevel,
    },
    action,
    micLevel,
  };
}
