import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decideBig, estimate, rank } from './gopolicy.js';
import { claim, makeClaimScratch } from './goclaim.js';
import { makeBoard } from './gofast.js';
import { candidates } from './goboard.js';

const flat = (...rows) => Array.from({ length: rows.length }, (_, x) => rows.map((row) => row[x]).join('')).join('');
const at = (n, x, y) => x * n + y;
const legal = (cells) => candidates(cells, 'X', new Set()).map((m) => m.at);
const fixed = () => 0;

test('claim gives every vacant point to the nearest stone and ties to nobody', () => {
  const board = makeBoard(flat('X....', '.....', '.....', '.....', '....O'));
  // 25 points: the anti-diagonal x + y = 4 (5 points) is as far from both stones.
  assert.equal(claim(board, makeClaimScratch(25)), 0);
  const lopsided = makeBoard(flat('X....', '.....', '.....', '.....', '...#O'));
  assert.ok(claim(lopsided, makeClaimScratch(25)) > 0);
});

test('claim does not walk through offline points', () => {
  // The wall of offline points shuts the right side off from black: it is all white's.
  const board = makeBoard(flat('X.#..', '..#..', '..#.O', '..#..', '..#..'));
  assert.equal(claim(board, makeClaimScratch(25)), 10 - 10);
});

test('rank takes a white chain in atari first', () => {
  const cells = flat('.......', '..XO...', '...X...', '.......', '.......', '.......', '.......');
  // White at x=3,y=1 has liberties x=4,y=1 and x=3,y=0: not in atari yet; add one more black stone.
  const atari = flat('...X...', '..XO...', '...X...', '.......', '.......', '.......', '.......');
  assert.deepEqual(rank(atari, legal(atari), {}, fixed)[0], { at: at(7, 4, 1), value: Infinity, gain: Infinity });
  assert.notEqual(rank(cells, legal(cells), {}, fixed)[0].value, Infinity);
});

test('rank rescues an own chain in atari when that gives it room', () => {
  const cells = flat('.......', '..OXO..', '...O...', '.......', '.......', '.......', '.......');
  // Black at x=3,y=1 has its last liberty at x=3,y=0 (the edge): extending there gives two more.
  assert.deepEqual(rank(cells, legal(cells), {}, fixed)[0], { at: at(7, 3, 0), value: Infinity, gain: Infinity });
});

test('rank prefers open space to a self-atari and to filling an own eye', () => {
  const cells = flat('.X.....', 'X.X....', '.X.....', '.......', '.......', '......O', '.....OO');
  const list = rank(cells, legal(cells), {}, fixed);
  assert.ok(!list.some((m) => m.at === at(7, 1, 1))); // the own eye
  assert.ok(list[0].value > estimate(cells));
});

test('rank with width looks at the answer of the best moves', () => {
  const cells = flat('.......', '.......', '...X...', '.......', '.......', '.......', '......O');
  const list = rank(cells, legal(cells), { width: 3 }, fixed);
  assert.ok(list.length > 3);
  assert.ok(list[0].value <= rank(cells, legal(cells), {}, fixed)[0].value);
});

test('decideBig passes to win, passes when nothing gains and else plays the best move', () => {
  const cells = flat('.X.O.', '.X.O.', '.X.O.', '.X.O.', '.X.O.');
  const ranking = [{ at: 0, value: 3 }];
  assert.deepEqual(decideBig({ cells, komi: -1, opponentPassed: true, ranking, now: 0 }), { type: 'pass' });
  assert.deepEqual(decideBig({ cells, komi: 9.5, opponentPassed: true, ranking, now: 0 }), { type: 'move', at: 0 });
  assert.deepEqual(decideBig({ cells, komi: 9.5, opponentPassed: false, ranking, now: 3 }), { type: 'pass' });
  // A look at the answer lowers the value, not the gain the move itself brings.
  assert.deepEqual(decideBig({ cells, komi: 9.5, opponentPassed: false, ranking: [{ at: 1, value: -2, gain: 4 }], now: 3 }), { type: 'move', at: 1 });
  assert.deepEqual(decideBig({ cells, komi: 9.5, opponentPassed: false, ranking: [], now: 0 }), { type: 'pass' });
  assert.deepEqual(decideBig({ cells, komi: 9.5, opponentPassed: false, ranking: [{ at: 2, value: Infinity }], now: 0 }), { type: 'move', at: 2 });
});
