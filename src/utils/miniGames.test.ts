import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkSimonStep,
  createMemoryDeck,
  createNextSimonSequence,
  DEFAULT_HIGH_SCORES,
  isMemoryGameWon,
  isMemoryPairMatch,
  spawnStarTarget,
  updateHighScores,
} from './miniGames';

test('createMemoryDeck creates balanced pairs for facil and medio difficulties', () => {
  const easy = createMemoryDeck('facil', () => 0.5);
  assert.equal(easy.length, 4);
  const easyCounts = easy.reduce<Record<string, number>>((acc, c) => {
    acc[c.symbol] = (acc[c.symbol] ?? 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(Object.values(easyCounts), [2, 2]);

  const medium = createMemoryDeck('medio', () => 0.25);
  assert.equal(medium.length, 12);
});

test('isMemoryPairMatch and isMemoryGameWon evaluate memory state accurately', () => {
  const deck = createMemoryDeck('facil', () => 0.99);
  const firstIdx = 0;
  const matchIdx = deck.findIndex((c, i) => i !== firstIdx && c.symbol === deck[firstIdx].symbol);
  const otherIdx = deck.findIndex((c) => c.symbol !== deck[firstIdx].symbol);

  assert.equal(isMemoryPairMatch(deck, firstIdx, matchIdx), true);
  assert.equal(isMemoryPairMatch(deck, firstIdx, otherIdx), false);
  assert.equal(isMemoryPairMatch(deck, firstIdx, firstIdx), false);
  assert.equal(isMemoryGameWon(deck), false);

  const wonDeck = deck.map((c) => ({ ...c, matched: true }));
  assert.equal(isMemoryGameWon(wonDeck), true);
});

test('createNextSimonSequence and checkSimonStep validate musical sequences', () => {
  const seq1 = createNextSimonSequence([], () => 0.0);
  const seq2 = createNextSimonSequence(seq1, () => 0.8);
  assert.deepEqual(seq2, ['verde', 'rosa']);

  assert.equal(checkSimonStep(seq2, 0, 'verde'), 'correct');
  assert.equal(checkSimonStep(seq2, 1, 'rosa'), 'round_complete');
  assert.equal(checkSimonStep(seq2, 0, 'azul'), 'wrong');
});

test('spawnStarTarget stays inside safe screen margins', () => {
  const starLow = spawnStarTarget(1, 1000, () => 0);
  assert.ok(starLow.xPct >= 16 && starLow.xPct <= 84);
  assert.ok(starLow.yPct >= 22 && starLow.yPct <= 78);
  assert.ok(starLow.expiresAt > 1000);

  const starBonus = spawnStarTarget(2, 1000, () => 0.95);
  assert.equal(starBonus.points, 3);
});

test('updateHighScores handles lower-is-better for memoria and higher-is-better for estrelas/luzinhas', () => {
  const m1 = updateHighScores(DEFAULT_HIGH_SCORES, 'memoria', 8);
  assert.equal(m1.isNewRecord, true);
  assert.equal(m1.next.memoriaMelhorJogadas, 8);

  const m2 = updateHighScores(m1.next, 'memoria', 10);
  assert.equal(m2.isNewRecord, false);
  assert.equal(m2.next.memoriaMelhorJogadas, 8);

  const s1 = updateHighScores(m1.next, 'estrelas', 15);
  assert.equal(s1.isNewRecord, true);
  assert.equal(s1.next.estrelasRecorde, 15);

  const l1 = updateHighScores(s1.next, 'luzinhas', 4);
  assert.equal(l1.isNewRecord, true);
  assert.equal(l1.next.luzinhasRecorde, 4);
});
