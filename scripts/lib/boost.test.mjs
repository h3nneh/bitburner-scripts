import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aged, chunks, extraMs } from './boost.js';

test('chunks splits engine cycles into parts that the capped subsystems can use up', () => {
  assert.deepEqual(chunks(12, 5), [5, 5, 2]);
  assert.deepEqual(chunks(10, 5), [5, 5]);
  assert.deepEqual(chunks(3, 5), [3]);
  assert.deepEqual(chunks(0, 5), []);
});

test('extraMs is the game time the compression adds to the real time', () => {
  assert.equal(extraMs(20, 100), 1980);
  assert.equal(extraMs(20, 1), 0);
});

test('aged moves a time stamp of the game back, but leaves one that was never set', () => {
  assert.equal(aged(5000, 1980), 3020);
  assert.equal(aged(0, 1980), 0);
  assert.equal(aged(-1, 1980), -1);
});
