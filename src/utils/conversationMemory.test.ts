import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConversationContext,
  formatHistoryContextPrompt,
  sanitizeConversationHistory,
} from './conversationMemory.ts';

test('buildConversationContext skips welcome message, cleans whitespace, and caps turns', () => {
  const messages = [
    { id: 'msg-welcome', role: 'assistant' as const, text: 'Oi inicial' },
    { id: '1', role: 'child' as const, text: '  Meu cachorro   se chama Rex  ' },
    { id: '2', role: 'assistant' as const, text: 'Que nome legal para o cachorro!' },
    { id: '3', role: 'child' as const, text: 'Qual é a cor dele? Preto!' },
  ];
  const ctx = buildConversationContext(messages, 2);
  assert.equal(ctx.length, 2);
  assert.deepEqual(ctx, [
    { role: 'assistant', text: 'Que nome legal para o cachorro!' },
    { role: 'child', text: 'Qual é a cor dele? Preto!' },
  ]);

  const full = buildConversationContext(messages, 10);
  assert.equal(full.length, 3);
  assert.equal(full[0].text, 'Meu cachorro se chama Rex');
});

test('sanitizeConversationHistory drops invalid entries and truncates long text', () => {
  const longText = 'a'.repeat(450);
  const result = sanitizeConversationHistory([
    null,
    { role: 'system', text: 'hack' },
    { role: 'child', text: '   ' },
    { role: 'child', text: longText },
    { role: 'assistant', text: 'Entendi!' },
  ]);
  assert.equal(result.length, 2);
  assert.equal(result[0].role, 'child');
  assert.equal(result[0].text.length, 320);
  assert.deepEqual(result[1], { role: 'assistant', text: 'Entendi!' });
});

test('formatHistoryContextPrompt returns empty string without history and labels speakers clearly', () => {
  assert.equal(formatHistoryContextPrompt([], 'Bebê Papaulo', 'Bip'), '');
  const formatted = formatHistoryContextPrompt(
    [
      { role: 'child', text: 'Tenho um dinossauro azul.' },
      { role: 'assistant', text: 'Uau, que legal!' },
    ],
    'Bebê Papaulo',
    'Bip'
  );
  assert.match(formatted, /Histórico recente da conversa/);
  assert.match(formatted, /Bebê Papaulo: Tenho um dinossauro azul\./);
  assert.match(formatted, /Bip: Uau, que legal!/);
});
