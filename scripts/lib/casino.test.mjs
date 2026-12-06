import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterSpin, candidates, nextNumber, stake, wheel, worthPlaying } from './casino.js';

// Reference: the game's Wichmann-Hill generator, seeded like its roulette wheel.
const reference = (seedMs, count) => {
  const v = (seedMs / 1000) % 30000;
  const s = [v, v, v];
  return Array.from({ length: count }, () => {
    s[0] = (171 * s[0]) % 30269;
    s[1] = (172 * s[1]) % 30307;
    s[2] = (170 * s[2]) % 30323;
    return Math.floor(((s[0] / 30269 + s[1] / 30307 + s[2] / 30323) % 1) * 37);
  });
};

const SEED = 1796545619340;

test('nextNumber predicts the wheel of the game from its seed', () => {
  const [first, second] = reference(SEED, 2);
  const start = wheel(SEED);
  assert.equal(nextNumber(start), first);
  assert.equal(nextNumber(afterSpin(start, (first + 1) % 37, first)), second);
});

test('afterSpin follows a win and a loss, and rejects a wheel that does not fit', () => {
  const [first, second] = reference(SEED, 2);
  const start = wheel(SEED);
  assert.equal(nextNumber(afterSpin(start, first, first)), second);
  assert.equal(afterSpin(start, (first + 1) % 37, (first + 2) % 37), null);
});

test('afterSpin follows the house when it rerolls a winning number', () => {
  const numbers = reference(SEED, 6);
  const bet = numbers[0];
  const skipped = numbers.findIndex((n, index) => index > 0 && n !== bet);
  const state = afterSpin(wheel(SEED), bet, numbers[skipped]);
  assert.equal(nextNumber(state), numbers[skipped + 1]);
});

test('candidates covers every millisecond in which the wheel may have been created', () => {
  const list = candidates(SEED - 1, SEED + 1);
  assert.equal(list.length, 3);
  assert.equal(nextNumber(list[1]), reference(SEED, 1)[0]);
});

test('stake bets big only on a known wheel and never more than the table allows', () => {
  assert.equal(stake({ money: 1e12, sure: true }), 1e7);
  assert.equal(stake({ money: 1000, sure: true }), 250);
  assert.equal(stake({ money: 1000, sure: false }), 20);
  assert.equal(stake({ money: 10, sure: false }), 1);
});

test('worthPlaying stops at the house limit and when the money no longer matters', () => {
  assert.equal(worthPlaying({ won: 0, money: 5e5, inCity: false }), true);
  assert.equal(worthPlaying({ won: 0, money: 1e5, inCity: false }), false);
  assert.equal(worthPlaying({ won: 0, money: 1e5, inCity: true }), true);
  assert.equal(worthPlaying({ won: 1e10, money: 5e5, inCity: true }), false);
  assert.equal(worthPlaying({ won: 0, money: 1e12, inCity: true }), false);
});
