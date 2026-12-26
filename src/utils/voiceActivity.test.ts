import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRms,
  createVadState,
  DEFAULT_VAD_CONFIG,
  FOLLOW_UP_VAD_CONFIG,
  stepVadState,
} from './voiceActivity.ts';

test('computeRms calculates accurate energy for silence and active audio', () => {
  assert.equal(computeRms([]), 0);
  assert.equal(computeRms([0, 0, 0, 0]), 0);
  const rms = computeRms([0.5, -0.5, 0.5, -0.5]);
  assert.ok(Math.abs(rms - 0.5) < 0.0001);
});

test('stepVadState returns timeout_idle when user stays silent', () => {
  let state = createVadState();
  let lastAction = 'continue';
  for (let t = 0; t < FOLLOW_UP_VAD_CONFIG.initialSilenceTimeoutMs + 100; t += 100) {
    const res = stepVadState(state, 0.005, 100, FOLLOW_UP_VAD_CONFIG);
    state = res.state;
    lastAction = res.action;
    if (lastAction !== 'continue') break;
  }
  assert.equal(lastAction, 'timeout_idle');
  assert.equal(state.hasConfirmedSpeech, false);
});

test('stepVadState confirms speech and auto-processes after trailing silence', () => {
  let state = createVadState();
  // 400ms of speech
  for (let t = 0; t < 400; t += 50) {
    const res = stepVadState(state, 0.12, 50, DEFAULT_VAD_CONFIG);
    state = res.state;
    assert.equal(res.action, 'continue');
  }
  assert.equal(state.hasConfirmedSpeech, true);
  assert.equal(state.phase, 'speaking');

  // Trailing silence until auto-process triggers
  let triggered = false;
  for (let t = 0; t < DEFAULT_VAD_CONFIG.silenceStopMs + 150; t += 50) {
    const res = stepVadState(state, 0.004, 50, DEFAULT_VAD_CONFIG);
    state = res.state;
    if (res.action === 'process') {
      triggered = true;
      break;
    }
  }
  assert.equal(triggered, true);
  assert.equal(state.phase, 'trailing_silence');
});

test('stepVadState ignores brief single clicks below minSpeechConfirmMs', () => {
  let state = createVadState();
  // Single 50ms spike
  let res = stepVadState(state, 0.18, 50, DEFAULT_VAD_CONFIG);
  state = res.state;
  assert.equal(state.hasConfirmedSpeech, false);

  // Followed by silence -> should still be waiting, never trigger process
  res = stepVadState(state, 0.004, 150, DEFAULT_VAD_CONFIG);
  assert.equal(res.state.hasConfirmedSpeech, false);
  assert.equal(res.action, 'continue');
});

test('stepVadState enforces maxUtteranceMs cap when user keeps talking', () => {
  let state = createVadState();
  let lastAction = 'continue';
  for (let t = 0; t < DEFAULT_VAD_CONFIG.maxUtteranceMs + 200; t += 100) {
    const res = stepVadState(state, 0.1, 100, DEFAULT_VAD_CONFIG);
    state = res.state;
    lastAction = res.action;
    if (lastAction !== 'continue') break;
  }
  assert.equal(lastAction, 'process');
});
