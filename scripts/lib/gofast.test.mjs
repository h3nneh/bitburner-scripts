import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cloneBoard, eyeLike, libertiesOf, makeBoard, playAt } from './gofast.js';

const flat = (...rows) => Array.from({ length: rows.length }, (_, x) => rows.map((row) => row[x]).join('')).join('');
const at = (n, x, y) => x * n + y;

// The vacant list must always hold exactly the vacant points.
const consistent = (board) => {
  const listed = [...board.free.slice(0, board.count)].toSorted((a, b) => a - b);
  const vacant = [...board.b.keys()].filter((i) => board.b[i] === 0);
  return JSON.stringify(listed) === JSON.stringify(vacant) && listed.every((i) => board.free[board.at[i]] === i);
};

test('makeBoard lists the vacant points and skips offline ones as neighbours', () => {
  const board = makeBoard(flat('.#.', '.X.', '..O'));
  assert.equal(board.count, 6);
  assert.ok(consistent(board));
  assert.equal(libertiesOf(board, at(3, 1, 1), 9), 3); // the offline point next to X is no liberty
});

test('playAt captures, refuses suicide and keeps the vacant list right', () => {
  const board = makeBoard(flat('.X...', 'XO...', '.X...', '.....', '.....'));
  assert.equal(playAt(board, at(5, 2, 1), 1), true); // x=2,y=1 closes the last liberty of O at x=1,y=1
  assert.equal(board.b[at(5, 1, 1)], 0);
  assert.equal(board.captured, 1);
  assert.ok(consistent(board));
  const corner = makeBoard(flat('.X...', 'X....', '.....', '.....', '.....'));
  assert.equal(playAt(corner, 0, 2), false);
  assert.equal(corner.b[0], 0);
  assert.ok(consistent(corner));
});

test('playAt forbids retaking a simple ko at once', () => {
  const board = makeBoard(flat('.XO..', 'XO.O.', '.XO..', '.....', '.....'));
  assert.equal(playAt(board, at(5, 2, 1), 1), true); // black takes the white stone at x=1,y=1
  assert.equal(board.ko, at(5, 1, 1));
  assert.equal(playAt(board, at(5, 1, 1), 2), false);
});

test('eyeLike ignores offline neighbours', () => {
  const board = makeBoard(flat('.X', 'X#'));
  assert.equal(eyeLike(board, 0, 1), true);
  assert.equal(eyeLike(board, 0, 2), false);
});

test('cloneBoard leaves the original alone', () => {
  const board = makeBoard(flat('...', '...', '...'));
  const copy = cloneBoard(board);
  playAt(copy, 4, 1);
  assert.equal(board.b[4], 0);
  assert.equal(board.count, 9);
});
