import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allot, pack, partition, scaleFor, settle } from './dashlayout.js';

test('partition cuts an ordered list into balanced neighbouring groups', () => {
  assert.deepEqual(partition([5, 5, 5, 5], 2), [[0, 2], [2, 4]]);
  assert.deepEqual(partition([10, 1, 1, 10], 3), [[0, 1], [1, 3], [3, 4]]);
  assert.deepEqual(partition([3, 3, 3], 3), [[0, 1], [1, 2], [2, 3]]);
  assert.deepEqual(partition([1, 2], 5), [[0, 1], [1, 2]]);
  assert.deepEqual(partition([4, 4], 1), [[0, 2]]);
  assert.deepEqual(partition([], 3), []);
});

test('allot gives every tile what it wants while the column has room', () => {
  const tiles = [{ name: 'a', want: 4 }, { name: 'b', want: 10 }];
  assert.deepEqual(allot(tiles, 20, 2), [{ name: 'a', rows: 4 }, { name: 'b', rows: 10 }]);
});

test('allot cuts the long tiles first and keeps the short ones whole', () => {
  const tiles = [{ name: 'a', want: 3 }, { name: 'b', want: 12 }, { name: 'c', want: 9 }];
  assert.deepEqual(allot(tiles, 18, 2), [{ name: 'a', rows: 3 }, { name: 'b', rows: 8 }, { name: 'c', rows: 7 }]);
  assert.deepEqual(allot(tiles, 4, 2), [{ name: 'a', rows: 2 }, { name: 'b', rows: 2 }, { name: 'c', rows: 2 }]);
});

const tiles = [{ name: 'a', want: 10 }, { name: 'b', want: 4 }, { name: 'c', want: 5 }, { name: 'd', want: 20 }];

test('settle spreads the tiles over the columns by what they show right now', () => {
  assert.deepEqual(settle({ previous: null, tiles, count: 3, rows: 12, extra: 1, slack: 4 }), [['a'], ['b', 'c'], ['d']]);
  assert.deepEqual(settle({ previous: null, tiles, count: 1, rows: 12, extra: 1, slack: 4 }), [['a', 'b', 'c', 'd']]);
  assert.deepEqual(settle({ previous: null, tiles: [], count: 3, rows: 12, extra: 1, slack: 4 }), []);
});

test('settle leaves the tiles where they are while that is nearly as good', () => {
  const previous = [['a', 'b'], ['c'], ['d']];
  assert.deepEqual(settle({ previous, tiles, count: 3, rows: 30, extra: 1, slack: 4 }), previous);
  assert.deepEqual(settle({ previous: [['a', 'b', 'c'], ['d']], tiles, count: 3, rows: 30, extra: 1, slack: 4 }), [['a'], ['b', 'c'], ['d']]);
  assert.deepEqual(settle({ previous: [['a'], ['b'], ['c', 'x']], tiles, count: 3, rows: 30, extra: 1, slack: 4 }), [['a'], ['b', 'c'], ['d']]);
});

test('settle moves the tiles when that shows more or evens the columns out a lot', () => {
  const grown = [{ name: 'a', want: 10 }, { name: 'b', want: 12 }, { name: 'c', want: 5 }, { name: 'd', want: 8 }];
  const previous = [['a', 'b'], ['c'], ['d']];
  assert.deepEqual(settle({ previous, tiles: grown, count: 3, rows: 20, extra: 1, slack: 30 }), [['a'], ['b'], ['c', 'd']]);
  assert.deepEqual(settle({ previous, tiles: grown, count: 3, rows: 40, extra: 1, slack: 30 }), previous);
  assert.deepEqual(settle({ previous, tiles: grown, count: 3, rows: 40, extra: 1, slack: 4 }), [['a'], ['b'], ['c', 'd']]);
});

test('pack sizes the tiles of every column to its height', () => {
  const columns = pack({ groups: [['a'], ['b', 'c'], ['d']], tiles, rows: 12, extra: 1, minRows: 2 });
  assert.deepEqual(columns, [[{ name: 'a', rows: 10 }], [{ name: 'b', rows: 4 }, { name: 'c', rows: 5 }], [{ name: 'd', rows: 11 }]]);
});

test('scaleFor grows and shrinks the dashboard with its window, in steps and within limits', () => {
  const canvas = [1300, 820];
  assert.equal(scaleFor({ width: 1300, height: 820 }, canvas, [0.7, 1.4]), 1);
  assert.equal(scaleFor({ width: 1329, height: 833 }, canvas, [0.7, 1.4]), 1);
  assert.equal(scaleFor({ width: 1950, height: 1000 }, canvas, [0.7, 1.4]), 1.2);
  assert.equal(scaleFor({ width: 1040, height: 2000 }, canvas, [0.7, 1.4]), 0.8);
  assert.equal(scaleFor({ width: 4000, height: 3000 }, canvas, [0.7, 1.4]), 1.4);
  assert.equal(scaleFor({ width: 600, height: 400 }, canvas, [0.7, 1.4]), 0.7);
});
