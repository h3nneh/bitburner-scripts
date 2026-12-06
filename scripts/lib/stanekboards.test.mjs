import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRAGMENTS } from './stanekdefs.js';
import { REFERENCE, WEIGHTS } from './stanek.js';
import { STORED_SIZES, boardFor } from './stanekboards.js';
import { boostCounts, layoutScore, placementsOf, validLayout } from './staneklayout.js';

const placed = (f, width, height) => placementsOf(FRAGMENTS.find((d) => d.id === f.id), width, height).find((p) => p.x === f.x && p.y === f.y && p.rotation === f.rotation);

test('every stored board fits its gift and holds the weighted fragments', () => {
  assert.deepEqual(STORED_SIZES, ['8x7', '8x8']);
  STORED_SIZES.forEach((size) => {
    const [width, height] = size.split('x').map(Number);
    const board = boardFor(width, height);
    assert.ok(validLayout(board, width, height, FRAGMENTS), size);
    assert.deepEqual(board.filter((f) => f.id < 100).map((f) => f.id), [0, 1, 5], size);
  });
});

test('the 8 x 7 board: 4 and 7 boosters at the hacking fragments, 2 at the speed fragment', () => {
  const board = boardFor(8, 7).map((f) => placed(f, 8, 7));
  assert.ok(board.every((p) => p !== undefined)); // stored rotations are footprints placementsOf keeps
  const counts = boostCounts(board, { width: 8, height: 7 });
  assert.deepEqual([...counts.values()], [4, 7, 2]);
  assert.ok(Math.abs(layoutScore(counts, WEIGHTS, REFERENCE) - 1.3166) < 1e-4);
});

test('boardFor returns null for a size without a stored board', () => {
  assert.equal(boardFor(7, 6), null);
});
