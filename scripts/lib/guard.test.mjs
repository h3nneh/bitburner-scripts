import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ERRORS_FILE, addError, errorEntry, guarded, isDeath, recent } from './guard.js';

const fakeNs = () => {
  const files = {};
  return { files, read: (file) => files[file] ?? '', write: (file, text) => void (files[file] = text) };
};

test('errorEntry keeps the script, a short message and the time', () => {
  assert.deepEqual(errorEntry('act/x.js', new Error('boom'), 5), { at: 5, script: 'act/x.js', message: 'boom' });
  assert.deepEqual(errorEntry('act/x.js', 'RUNTIME ERROR\nact/x.js@home\n\nstanek.chargeFragment: Stanek\'s Gift is not installed', 5).message, "stanek.chargeFragment: Stanek's Gift is not installed");
  assert.equal(errorEntry('a', 'x'.repeat(900), 1).message.length, 300);
});

test('addError appends and keeps only the newest entries', () => {
  assert.deepEqual(addError([1, 2, 3], 4, 3), [2, 3, 4]);
});

test('isDeath recognises the exception the game throws into a killed script', () => {
  const death = Object.assign(new Error('NS instance has already been killed'), { pid: 7, hostname: 'home', filename: 'a.js' });
  assert.equal(isDeath(death), true);
  assert.equal(isDeath(new Error('boom')), false);
  assert.equal(isDeath('RUNTIME ERROR'), false);
});

test('guarded logs an exception instead of letting the script die with a dialog', async () => {
  const ns = fakeNs();
  const result = await guarded('act/x.js', async () => {
    throw new Error('boom');
  })(ns);
  assert.equal(result, undefined);
  const log = JSON.parse(ns.files[ERRORS_FILE]);
  assert.equal(log.length, 1);
  assert.equal(log[0].script, 'act/x.js');
  assert.equal(log[0].message, 'boom');
});

test('guarded passes results through and lets the death of the script pass', async () => {
  const ns = fakeNs();
  assert.equal(await guarded('a.js', async () => 5)(ns), 5);
  const death = Object.assign(new Error('killed'), { pid: 7, hostname: 'home' });
  await assert.rejects(guarded('a.js', async () => { throw death; })(ns), /killed/);
  assert.equal(ns.files[ERRORS_FILE], undefined);
});

test('guarded survives a broken error log', async () => {
  const ns = fakeNs();
  ns.files[ERRORS_FILE] = 'not json';
  await guarded('a.js', async () => { throw new Error('boom'); })(ns);
  assert.equal(JSON.parse(ns.files[ERRORS_FILE]).length, 1);
});

test('recent gives the rows of the errors that are not older than the limit, newest first', () => {
  const log = [{ at: 1000, script: 'a.js', message: 'old' }, { at: 9000, script: 'b.js', message: 'one' }, { at: 9500, script: 'c.js', message: 'two' }];
  assert.deepEqual(recent(log, 10000, 2000), [['c.js', 'error: two'], ['b.js', 'error: one']]);
  assert.deepEqual(recent([], 10000, 2000), []);
});
