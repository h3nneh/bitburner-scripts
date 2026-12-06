import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENDLESS, afterDestroying, milestones, nextBitNode, recordRun, runRows, freshNode, trialOn } from './bitnodes.js';

const owned = (levels) => new Map(Object.entries(levels).map(([n, level]) => [Number(n), level]));

test('afterDestroying raises the Source-File of the finished BitNode, up to level 3', () => {
  assert.deepEqual([...afterDestroying(owned({}), 1)], [[1, 1]]);
  assert.deepEqual([...afterDestroying(owned({ 1: 3, 4: 1 }), 4)], [[1, 3], [4, 2]]);
  assert.deepEqual([...afterDestroying(owned({ 1: 3 }), 1)], [[1, 3]]);
  assert.deepEqual([...afterDestroying(owned({ 12: 7 }), 12)], [[12, 8]]);
});

test('a fresh save goes for Singularity right after the first BitNode', () => {
  assert.equal(nextBitNode(owned({}), 1), 4);
  assert.equal(nextBitNode(owned({ 1: 1 }), 4), 4);
  assert.equal(nextBitNode(owned({ 1: 1, 4: 2 }), 4), 1);
});

test('the plan skips what is already owned and ends in the endless BitNode', () => {
  assert.equal(nextBitNode(owned({ 1: 3, 4: 3 }), 5), 2);
  const all = owned(Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, 3])));
  assert.equal(nextBitNode(all, 12), ENDLESS);
  assert.equal(nextBitNode(owned({ ...Object.fromEntries(all), 9: 2 }), 12), 9);
});

test('recordRun appends a finished BitNode and keeps the newest runs', () => {
  const first = recordRun([], { node: 12, level: 5, gameHours: 9.5 }, 2);
  assert.deepEqual(first, [{ node: 12, level: 5, gameHours: 9.5 }]);
  const third = recordRun(recordRun(first, { node: 12, level: 6, gameHours: 7 }, 2), { node: 12, level: 7, gameHours: 6 }, 2);
  assert.deepEqual(third.map((run) => run.level), [6, 7]);
});

test('runRows lists the runs for the dashboard, newest first', () => {
  const runs = [{ node: 12, level: 5, gameHours: 9.54, realMinutes: 31.2 }, { node: 12, level: 6, gameHours: 7, realMinutes: 5 }];
  assert.deepEqual(runRows(runs), [['BN12.6', '7.0 h game · 5 min real'], ['BN12.5', '9.5 h game · 31 min real']]);
  assert.deepEqual(runRows([]), [['runs', 'none finished yet']]);
});

test('milestones stamps each fact with the game hour at which it first became true', () => {
  const first = milestones({}, { gang: false, daedalus: false }, 1.5);
  assert.deepEqual(first, {});
  const second = milestones(first, { gang: true, daedalus: false }, 2.26);
  assert.deepEqual(second, { gang: 2.3 });
  assert.deepEqual(milestones(second, { gang: true, daedalus: true }, 4), { gang: 2.3, daedalus: 4 });
});

test('runRows shows the milestones of a run when it has some', () => {
  const runs = [{ node: 12, level: 6, gameHours: 7, realMinutes: 5, marks: { gang: 2.3, daedalus: 4 } }];
  assert.deepEqual(runRows(runs), [['BN12.6', '7.0 h game · 5 min real · gang 2.3 · daedalus 4']]);
});

test('freshNode is true until the first install of a BitNode', () => {
  assert.equal(freshNode({ lastNodeReset: 500, lastAugReset: 500 }), true);
  assert.equal(freshNode({ lastNodeReset: 500, lastAugReset: 900 }), false);
});

test('trialOn: a module on trial runs always, never, or in every other BitNode for a comparison', () => {
  assert.equal(trialOn('on', 44), true);
  assert.equal(trialOn('', 44), false);
  assert.equal(trialOn('off', 45), false);
  assert.equal(trialOn('alternate', 44), true); // level 45 is being played: odd levels run with it
  assert.equal(trialOn('alternate', 45), false);
  assert.equal(trialOn('alternate', undefined), true); // the first level
});
