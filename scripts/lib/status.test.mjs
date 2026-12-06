import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseStatus, statusFile, statusText } from './status.js';

test('status text round-trips and broken files give null', () => {
  assert.equal(statusFile('hack'), 'status/hack.txt');
  assert.deepEqual(parseStatus(statusText([['money', '1k']], 5)), { at: 5, rows: [['money', '1k']] });
  assert.equal(parseStatus(''), null);
  assert.equal(parseStatus('{"rows":1}'), null);
});
