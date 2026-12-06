import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encode, margin, tryPlay, internals } from './gomc.js';
import { candidates, neighbours } from './goboard.js';
import { growTree, ranking, reward, startSearch } from './gotree.js';

const flat = (...rows) => Array.from({ length: rows.length }, (_, x) => rows.map((row) => row[x]).join('')).join('');
const at = (n, x, y) => x * n + y;

// A seeded random source so the searches are repeatable.
const seeded = (seed) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

const best = (cells, komi, iterations = 3000) => {
  const search = startSearch(cells, komi, candidates(cells, 'X', new Set()).map((m) => m.at), seeded(7));
  let count = 0;
  growTree(search, 1e9, () => (count++ < iterations ? 0 : 2e9));
  return ranking(search)[0].at;
};

test('tryPlay captures and refuses suicide without changing the board', () => {
  const n = 3;
  const near = neighbours(n);
  const s = internals.scratch(9);
  const b = encode(flat('XO.', '...', '...'));
  assert.equal(tryPlay(b, near, s, at(n, 0, 1), 2), true);
  assert.equal(b[at(n, 0, 0)], 0);
  const eye = encode(flat('.O.', 'O..', '...'));
  assert.equal(tryPlay(eye, near, s, 0, 1), false);
  assert.equal(eye[0], 0);
});

test('margin follows the game score', () => {
  const cells = flat('.X.O.', '.X.O.', '.X.O.', '.X.O.', '.X.O.');
  assert.equal(margin(encode(cells), neighbours(5), 5, 7.5), -7.5);
  assert.equal(margin(encode(flat('...', '.X.', '...')), neighbours(3), 3, 0), 1);
});

test('reward prefers any win and then a larger margin', () => {
  assert.ok(reward(1, 25) > reward(-1, 25));
  assert.ok(reward(-1, 25) > reward(-20, 25));
  assert.ok(reward(20, 25) > reward(1, 25));
});

test('search wins a large chain in atari (take it or net it)', () => {
  const move = best(flat('XOOOX', 'XXX..', '.....', '.....', '.....'), 0);
  assert.ok([at(5, 3, 1), at(5, 3, 2)].includes(move), `move ${move}`);
});

test('search plays near the centre of an empty small board', () => {
  const move = best(flat('.....', '.....', '.....', '.....', '.....'), 7.5);
  assert.ok([1, 2, 3].includes(Math.floor(move / 5)) && [1, 2, 3].includes(move % 5), `move ${move}`);
});
