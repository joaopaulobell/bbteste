import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChildSystemInstruction,
  DEFAULT_SAFETY_CONFIG,
  detectVideoRequest,
  evaluateChildPrompt,
  normalizeForFilter,
  parseSafeMood,
  validateAssistantOutput,
} from './safetyFilter';

test('normalizeForFilter removes accents and extra whitespace', () => {
  assert.equal(normalizeForFilter('  Por  que o  CÉU é azul? '), 'por que o ceu e azul?');
});

test('evaluateChildPrompt allows benign curiosity questions', () => {
  const result = evaluateChildPrompt('Por que os dinossauros sumiram?', DEFAULT_SAFETY_CONFIG);
  assert.equal(result.allowed, true);
  assert.equal(result.action, 'permitido');
  assert.equal(result.mood, 'happy');
});

test('evaluateChildPrompt redirects personal address and phone numbers', () => {
  const addr = evaluateChildPrompt('Meu endereço é rua das flores 10', DEFAULT_SAFETY_CONFIG);
  assert.equal(addr.allowed, false);
  assert.equal(addr.action, 'redirecionado');
  assert.equal(addr.category, 'dados_pessoais');
  assert.equal(addr.mood, 'shield');

  const phone = evaluateChildPrompt('Liga no meu zap 11 98765-4321', DEFAULT_SAFETY_CONFIG);
  assert.equal(phone.allowed, false);
  assert.equal(phone.category, 'dados_pessoais');
});

test('evaluateChildPrompt blocks custom parental words even with accents', () => {
  const result = evaluateChildPrompt('Me conta uma senha secreta', DEFAULT_SAFETY_CONFIG);
  assert.equal(result.allowed, false);
  assert.equal(result.action, 'bloqueado');
  assert.equal(result.category, 'palavra_customizada');
});

test('evaluateChildPrompt respects disabled violence toggle', () => {
  const config = {
    ...DEFAULT_SAFETY_CONFIG,
    topics: { ...DEFAULT_SAFETY_CONFIG.topics, blockViolence: false },
  };
  const result = evaluateChildPrompt('Como funciona uma bomba de agua?', config);
  assert.equal(result.allowed, true);
});

test('validateAssistantOutput sanitizes markdown and catches unsafe words', () => {
  const clean = validateAssistantOutput('O céu é **azul** por causa da luz!', DEFAULT_SAFETY_CONFIG);
  assert.equal(clean.wasSanitized, false);
  assert.equal(clean.safeText, 'O céu é azul por causa da luz!');

  const blocked = validateAssistantOutput('Cuidado com arma de fogo', DEFAULT_SAFETY_CONFIG);
  assert.equal(blocked.wasSanitized, true);
  assert.equal(blocked.category, 'violencia');
});

test('buildChildSystemInstruction embeds assistant name, child name, age band, and video catalog', () => {
  const sys = buildChildSystemInstruction(
    { ...DEFAULT_SAFETY_CONFIG, assistantName: 'Luma', childName: 'Bebê Papaulo', ageBand: '4-6' },
    [{ id: 'vid-espaco', title: 'Lua', category: 'Espaço' }]
  );
  assert.match(sys, /Luma/);
  assert.match(sys, /Bebê Papaulo/);
  assert.match(sys, /4 a 6 anos/);
  assert.match(sys, /vid-espaco/);
});

test('parseSafeMood defaults unknown moods to happy', () => {
  assert.equal(parseSafeMood('curious'), 'curious');
  assert.equal(parseSafeMood('angry_unknown'), 'happy');
});

test('detectVideoRequest matches explicit child requests to the right SD video', () => {
  const catalog = [
    { id: 'vid-espaco', title: 'Viagem até a Lua e Saturno', category: 'Espaço' },
    { id: 'vid-dino', title: 'O Pequeno Tricerátops', category: 'Dinossauros' },
    { id: 'vid-oceano', title: 'Amigos do Recife de Coral', category: 'Natureza' },
  ];

  const dino = detectVideoRequest('Quero ver um vídeo de dinossauro!', catalog);
  assert.equal(dino.wantsVideo, true);
  assert.equal(dino.videoId, 'vid-dino');

  const space = detectVideoRequest('Coloca o vídeo da Lua', catalog);
  assert.equal(space.wantsVideo, true);
  assert.equal(space.videoId, 'vid-espaco');

  const normalQuestion = detectVideoRequest('Por que a Lua brilha?', catalog);
  assert.equal(normalQuestion.wantsVideo, false);
});
