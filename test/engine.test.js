import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, rollOpening, roll, legalMoves, playMove, endTurn, pipCount, BAR, OFF } from '../js/engine.js';

function position({ white = {}, black = {}, bar = [0, 0], off = [0, 0], turn = 0 }) {
  const board = Array(24).fill(0);
  for (const [p, n] of Object.entries(white)) board[p] = n;
  for (const [p, n] of Object.entries(black)) board[p] = -n;
  return { ...newGame(), board, bar, off, turn, phase: 'roll' };
}
const pairs = (state) => legalMoves(state).map((m) => `${m.from}>${m.to}`).sort();

test('başlangıçta iki tarafın da 167 hanesi var', () => {
  assert.equal(pipCount(newGame(), 0), 167);
  assert.equal(pipCount(newGame(), 1), 167);
});

test('açılışta büyük atan başlar, eşitlikte tekrar atılır', () => {
  assert.equal(rollOpening(newGame(), 3, 3).phase, 'opening');
  assert.equal(rollOpening(newGame(), 2, 5).turn, 1);
});

test('çift zar dört kez oynanır', () => {
  assert.deepEqual(roll(position({ white: { 23: 15 } }), 2, 2).dice, [2, 2, 2, 2]);
});

test('açık pul vurulur ve bara gider', () => {
  const s = roll(position({ white: { 10: 1, 0: 14 }, black: { 7: 1, 23: 14 } }), 3, 1);
  const n = playMove(s, { from: 10, to: 7, die: 3 });
  assert.equal(n.bar[1], 1);
  assert.equal(n.board[7], 1);
});

test('barda pul varken başka pul oynanamaz', () => {
  const s = roll(position({ white: { 10: 14 }, bar: [1, 0] }), 3, 5);
  assert.ok(legalMoves(s).every((m) => m.from === BAR));
  const b = roll(position({ black: { 10: 14 }, bar: [0, 1], turn: 1 }), 3, 5);
  assert.deepEqual(pairs(b), ['bar>2', 'bar>4']);
});

test('kapılar kapalıysa sıra geçer', () => {
  const s = roll(position({ white: { 10: 14 }, bar: [1, 0], black: { 18: 2, 19: 2 } }), 5, 6);
  assert.deepEqual(legalMoves(s), []);
  assert.equal(endTurn(s).turn, 1);
});

test('yalnız bir zar oynanabiliyorsa büyük olan zorunlu', () => {
  // 20'den 5 veya 6 oynanır, sonrasında 9 kapalı.
  const s = roll(position({ white: { 20: 1 }, off: [14, 0], black: { 9: 2 } }), 5, 6);
  assert.deepEqual(pairs(s), ['20>14']);
});

test('iki zarı da kullandıran hamle zorunlu', () => {
  // 15 kapalı: önce 6, sonra 5 oynanmalı.
  const s = roll(position({ white: { 20: 1 }, off: [14, 0], black: { 15: 2 } }), 5, 6);
  assert.deepEqual(pairs(s), ['20>14']);
  assert.deepEqual(pairs(playMove(s, { from: 20, to: 14, die: 6 })), ['14>9']);
});

test('pul toplama: tam zar, büyük zar ve dışarıda pul', () => {
  assert.deepEqual(pairs(roll(position({ white: { 3: 2 }, off: [13, 0] }), 6, 5)), ['3>off', '3>off']);
  // En uzaktaki pul varken 5 ile 3'teki pul toplanamaz.
  const s = roll(position({ white: { 5: 1, 3: 1 }, off: [13, 0] }), 5, 5);
  assert.deepEqual(pairs(s), ['5>0']);
  const outside = roll(position({ white: { 8: 1, 0: 14 } }), 1, 1);
  assert.ok(legalMoves(outside).every((m) => m.to !== OFF));
});

test('galibiyet 1, mars 2 puan', () => {
  const win = (blackOff) => playMove(
    roll(position({ white: { 0: 1 }, black: { 10: 15 - blackOff }, off: [14, blackOff] }), 1, 2),
    { from: 0, to: OFF, die: 2 });
  assert.deepEqual(win(1).score, [1, 0]);
  assert.deepEqual(win(0).score, [2, 0]);
});

test('300 rastgele oyun kurallara uygun biter', () => {
  for (let g = 0; g < 300; g++) {
    let s = newGame();
    while (s.phase === 'opening') s = rollOpening(s);
    let steps = 0;
    while (s.phase !== 'over') {
      assert.ok(++steps < 20000);
      if (s.phase === 'roll') s = roll(s);
      const moves = legalMoves(s);
      s = moves.length ? playMove(s, moves[Math.floor(Math.random() * moves.length)]) : endTurn(s);
      for (const p of [0, 1]) {
        const on = s.board.reduce((t, n) => t + Math.max(0, p ? -n : n), 0);
        assert.equal(on + s.bar[p] + s.off[p], 15);
      }
    }
  }
});
