import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidates, chainAt, isOwnEye, legalAfter, neighbours, play, regions, score } from './goboard.js';

// Boards are written as rows for readability and turned into the flat column-major string.
export const flat = (...rows) => Array.from({ length: rows.length }, (_, x) => rows.map((row) => row[x]).join('')).join('');
const at = (n, x, y) => x * n + y;

test('neighbours stay on the board', () => {
  assert.deepEqual(neighbours(3)[0].toSorted(), [1, 3]);
  assert.equal(neighbours(3)[4].length, 4);
});

test('chainAt finds stones and liberties', () => {
  const b = flat('XX.', 'O..', '...');
  const chain = chainAt(b, at(3, 0, 0));
  assert.equal(chain.stones.length, 2);
  assert.equal(chain.liberties.length, 2);
});

test('play captures and refuses suicide', () => {
  const b = flat('XO.', '...', '...');
  const after = play(b, at(3, 0, 1), 'O');
  assert.equal(after[at(3, 0, 0)], '.');
  const eye = flat('.O.', 'O..', '...');
  assert.equal(play(eye, at(3, 0, 0), 'X'), null);
  assert.equal(play(b, at(3, 1, 0), 'X'), null);
});

test('legalAfter refuses a repeated board (ko)', () => {
  const b = flat('.XO.', 'XO.O', '.XO.', '....');
  const taken = play(b, at(4, 2, 1), 'X'); // black captures the white stone at (1,1)
  assert.equal(taken[at(4, 1, 1)], '.');
  assert.equal(legalAfter(taken, at(4, 1, 1), 'O', new Set([b])), null);
  assert.notEqual(legalAfter(taken, at(4, 1, 1), 'O', new Set()), null);
});

test('regions and score follow the game rules', () => {
  const b = flat('.X.O.', '.X.O.', '.X.O.', '.X.O.', '.X.O.');
  assert.equal(regions(b).length, 3);
  assert.deepEqual(score(b, 7.5), { black: 10, white: 17.5 });
  assert.deepEqual(score(flat('...', '.X.', '...'), 0), { black: 1, white: 0 });
});

test('isOwnEye spots an eye and ignores a false one in atari', () => {
  const b = flat('.X...', 'X....', '.....', '.....', '.....');
  assert.equal(isOwnEye(b, at(5, 0, 0), 'X'), true);
  assert.equal(isOwnEye(flat('.XO..', 'XO...', 'O....', '.....', '.....'), at(5, 0, 0), 'X'), false);
});

test('candidates skip own eyes and illegal points', () => {
  const b = flat('.X...', 'X....', '.....', '.....', '.....');
  const moves = candidates(b, 'X', new Set()).map((m) => m.at);
  assert.equal(moves.includes(at(5, 0, 0)), false);
  assert.equal(moves.length, 22);
});
