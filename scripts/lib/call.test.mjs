import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_RAM, answerOf, member, ramFor, request } from './call.js';

test('request packs a call for the worker and answerOf unpacks what came back', () => {
  assert.deepEqual(request('singularity.getFactionRep', ['Daedalus']), ['singularity.getFactionRep', '["Daedalus"]']);
  assert.deepEqual(answerOf(JSON.stringify({ value: 42 })), { ok: true, value: 42 });
  assert.deepEqual(answerOf(JSON.stringify({ failed: 'needs SF4' })), { ok: false, failed: 'needs SF4' });
  assert.deepEqual(answerOf(JSON.stringify({})), { ok: true, value: undefined }); // a function without a result
  assert.deepEqual(answerOf('NULL PORT DATA'), { ok: false, failed: 'no answer' });
  assert.deepEqual(answerOf('not json'), { ok: false, failed: 'no answer' });
});

test('ramFor is the base of a script plus the one function it calls', () => {
  assert.equal(BASE_RAM, 1.6);
  assert.equal(ramFor(5), 6.6);
  assert.equal(ramFor(0.05), 1.65);
});

test('member finds a function of the API by its dotted name, bound to its namespace', () => {
  const api = { sleeve: { names: ['a'], count() { return this.names.length; } }, plain: () => 'x' };
  assert.equal(member(api, 'sleeve.count')(), 1);
  assert.equal(member(api, 'plain')(), 'x');
  assert.equal(member(api, 'sleeve.missing'), null);
  assert.equal(member(api, 'nothing.at.all'), null);
});
