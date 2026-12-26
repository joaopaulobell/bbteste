import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFfmpegCommand,
  calculateSdUsageMB,
  formatDuration,
  formatSizeMB,
  getSubtitleForProgress,
  sanitizeMjpegFilename,
  SEED_SD_VIDEOS,
} from './sdLibrary';

test('formatDuration formats mm:ss accurately', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65), '01:05');
  assert.equal(formatDuration(102), '01:42');
});

test('formatSizeMB formats Brazilian decimal separator', () => {
  assert.equal(formatSizeMB(14.2), '14,2 MB');
});

test('calculateSdUsageMB sums video sizes', () => {
  const total = calculateSdUsageMB(SEED_SD_VIDEOS);
  assert.ok(total > 50 && total < 55);
});

test('sanitizeMjpegFilename normalizes accents and extension', () => {
  assert.equal(sanitizeMjpegFilename('Viagem ao Espaço!'), 'viagem_ao_espaco.mjpeg');
});

test('buildFfmpegCommand targets 480x480 mjpeg for ESP32-S3 AMOLED 2.16', () => {
  const cmd = buildFfmpegCommand('meu_video.mjpeg', 15);
  assert.match(cmd, /ffmpeg -i meu_video\.mp4/);
  assert.match(cmd, /scale=480:480/);
  assert.match(cmd, /-f mjpeg meu_video\.mjpeg/);
});

test('getSubtitleForProgress selects segment proportional to video time', () => {
  const subs = ['Inicio', 'Meio', 'Fim'];
  assert.equal(getSubtitleForProgress(subs, 0, 90), 'Inicio');
  assert.equal(getSubtitleForProgress(subs, 45, 90), 'Meio');
  assert.equal(getSubtitleForProgress(subs, 90, 90), 'Fim');
});
