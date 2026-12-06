import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACK, ALIVE, CMD, execute, main, parseJson, step } from './agent.js';

const fakeNs = ({ files = {}, run = () => 7, maxSleeps = 0 } = {}) => {
  const store = new Map(Object.entries(files));
  const runs = [];
  let sleeps = 0;
  return {
    store,
    runs,
    read: (name) => store.get(name) ?? '',
    write: (name, content) => void store.set(name, content),
    run: (...args) => {
      runs.push(args);
      return run(...args);
    },
    disableLog: () => {},
    sleep: async () => {
      sleeps += 1;
      if (sleeps > maxSleeps) throw new Error('stop');
    },
  };
};

test('parseJson returns null for empty or broken input', () => {
  assert.equal(parseJson(''), null);
  assert.equal(parseJson('{nope'), null);
  assert.deepEqual(parseJson('{"id":1}'), { id: 1 });
});

test('execute runs the script with threads and args', () => {
  const ns = fakeNs();
  const result = execute(ns, { id: 3, script: 'claude/x.js', threads: 4, args: ['n00dles', 2] });
  assert.deepEqual(ns.runs, [['claude/x.js', 4, 'n00dles', 2]]);
  assert.deepEqual(result, { id: 3, ok: true, pid: 7, error: null });
});

test('execute defaults to one thread and reports a failed start', () => {
  const ns = fakeNs({ run: () => 0 });
  const result = execute(ns, { id: 4, script: 'claude/x.js' });
  assert.deepEqual(ns.runs, [['claude/x.js', 1]]);
  assert.deepEqual(result, { id: 4, ok: false, pid: 0, error: null });
});

test('execute reports an exception instead of dying', () => {
  const ns = fakeNs({ run: () => { throw new Error('bad args'); } });
  assert.deepEqual(execute(ns, { id: 5, script: 'x.js' }), { id: 5, ok: false, pid: 0, error: 'bad args' });
});

test('step executes a new command once and acknowledges it', () => {
  const ns = fakeNs({ files: { [CMD]: JSON.stringify({ id: 'a', script: 'x.js' }) } });
  assert.equal(step(ns, undefined), 'a');
  assert.equal(step(ns, 'a'), 'a');
  assert.equal(ns.runs.length, 1);
  assert.deepEqual(JSON.parse(ns.store.get(ACK)), { id: 'a', ok: true, pid: 7, error: null });
});

test('step ignores missing, broken and id-less commands', () => {
  assert.equal(step(fakeNs(), 'z'), 'z');
  assert.equal(step(fakeNs({ files: { [CMD]: '{oops' } }), 'z'), 'z');
  const ns = fakeNs({ files: { [CMD]: '{"script":"x.js"}' } });
  assert.equal(step(ns, 'z'), 'z');
  assert.equal(ns.runs.length, 0);
});

test('main announces itself, skips the already acknowledged command, runs the next one', async () => {
  const ns = fakeNs({
    files: { [CMD]: JSON.stringify({ id: 1, script: 'old.js' }), [ACK]: JSON.stringify({ id: 1 }) },
    maxSleeps: 1,
  });
  const originalSleep = ns.sleep;
  ns.sleep = async () => {
    ns.store.set(CMD, JSON.stringify({ id: 2, script: 'new.js' }));
    return originalSleep();
  };
  await assert.rejects(main(ns), /stop/);
  assert.ok(Number(ns.store.get(ALIVE)) > 0);
  assert.deepEqual(ns.runs, [['new.js', 1]]);
});
