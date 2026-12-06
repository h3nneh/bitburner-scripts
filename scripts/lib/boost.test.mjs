import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chunks } from './boost.js';

test('chunks splits engine cycles into parts that the capped subsystems can use up', () => {
  assert.deepEqual(chunks(12, 5), [5, 5, 2]);
  assert.deepEqual(chunks(10, 5), [5, 5]);
  assert.deepEqual(chunks(3, 5), [3]);
  assert.deepEqual(chunks(0, 5), []);
});
