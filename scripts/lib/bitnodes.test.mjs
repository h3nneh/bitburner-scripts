import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENDLESS, afterDestroying, campaign, finishedRun, givesUp, milestones, rehearsalOptions, rehearsals, nextBitNode, nextStop, overridesFor, recordRun, runRows, freshNode, trialOn } from './bitnodes.js';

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

test('overridesFor switches off every Source-File above the levels a rehearsal wants', () => {
  const have = owned({ 1: 3, 4: 3, 12: 45 });
  assert.deepEqual([...overridesFor(have)], [[1, 0], [4, 0], [12, 0]]); // a first game: nothing
  assert.deepEqual([...overridesFor(have, { 1: 1, 4: 3 })], [[1, 1], [12, 0]]); // what is owned at that level stays as it is
  assert.deepEqual([...overridesFor(have, { 5: 1 })], [[1, 0], [4, 0], [12, 0]]); // a level that is not owned cannot be played
});

test('nextStop: the plan, a rehearsal that was asked for, and the way back from one', () => {
  const have = owned({ 1: 3, 4: 3, 5: 3, 2: 3, 10: 3, 3: 3, 9: 3, 13: 3, 7: 3, 6: 3, 8: 3, 14: 3, 11: 3, 15: 3, 12: 44 });
  const none = new Map();
  assert.deepEqual(nextStop({ owned: have, current: 12, overrides: none, request: null }), { node: ENDLESS, overrides: none, rehearsal: null, intelligence: null });
  const asked = nextStop({ owned: have, current: 12, overrides: none, request: { node: 1, sf: {} } });
  assert.equal(asked.node, 1);
  assert.equal(asked.overrides.size, 15);
  assert.equal(asked.overrides.get(12), 0); // the level this destruction gives is switched off too
  assert.deepEqual(asked.rehearsal, {});
  assert.equal(asked.intelligence, 1); // a first game has none; the game takes no less than 1
  assert.equal(nextStop({ owned: have, current: 12, overrides: none, request: { node: 4, sf: { 1: 1, 5: 1 } } }).intelligence, null);
  // Inside a rehearsal the active levels are not the owned ones: no plan, no further rehearsal, back to the endless BitNode.
  const inside = nextStop({ owned: new Map(), current: 1, overrides: asked.overrides, request: { node: 4, sf: { 1: 1 } } });
  assert.deepEqual(inside, { node: ENDLESS, overrides: none, rehearsal: null, intelligence: null });
});

test('runRows names a rehearsal', () => {
  const rows = runRows([{ node: 1, level: 1, gameHours: 80, realMinutes: 50, rehearsal: {} }]);
  assert.match(rows[0][1], /rehearsal/);
});

test('finishedRun: the log entry of a BitNode, a rehearsal marked as one', () => {
  const reset = { currentNode: 12, lastNodeReset: 1000, ownedSF: owned({ 12: 44 }), bitNodeOptions: { sourceFileOverrides: new Map() } };
  assert.deepEqual(finishedRun({ reset, minutes: 120, marks: { 1000: { daedalus: 1.5 } }, now: 61000 }), { node: 12, level: 45, gameHours: 2, realMinutes: 1, marks: { daedalus: 1.5 } });
  const bare = { currentNode: 1, lastNodeReset: 1000, ownedSF: owned({ 4: 1 }), bitNodeOptions: { sourceFileOverrides: owned({ 1: 0, 4: 1, 12: 0 }) } };
  const run = finishedRun({ reset: bare, minutes: 600, marks: null, now: 61000 });
  assert.deepEqual(run.rehearsal, { 4: 1 }); // the levels it was played with
  assert.equal(run.distorted, true); // says nothing about the BitNode as it is played otherwise
  assert.deepEqual(run.marks, {});
});

test('rehearsals reads one request or a list of them', () => {
  assert.deepEqual(rehearsals(''), []);
  assert.deepEqual(rehearsals('{"node":1,"sf":{}}'), [{ node: 1, sf: {} }]);
  assert.deepEqual(rehearsals('[{"node":4,"sf":{"1":1}},{"node":4,"sf":{"1":1,"4":1}}]').length, 2);
});

test('campaign plays the plan from the start: each BitNode with the levels the ones before it gave', () => {
  const steps = campaign(0, 5);
  assert.deepEqual(steps[0], { node: 1, sf: {} });
  assert.deepEqual(steps[1], { node: 4, sf: { 1: 1 } });
  assert.deepEqual(steps[3], { node: 4, sf: { 1: 1, 4: 2 } });
  assert.deepEqual(steps[4], { node: 1, sf: { 1: 1, 4: 3 } });
  assert.deepEqual(campaign(1, 2), [{ node: 4, sf: { 1: 1 } }]);
});

test('rehearsalOptions: the overrides and the intelligence cap of a rehearsal', () => {
  const have = owned({ 1: 3, 4: 3, 5: 3, 12: 46 });
  const bare = rehearsalOptions(have, {});
  assert.deepEqual([...bare.overrides], [[1, 0], [4, 0], [5, 0], [12, 0]]);
  assert.equal(bare.intelligence, 1);
  assert.equal(rehearsalOptions(have, { 5: 1 }).intelligence, null);
});

test('givesUp: a rehearsal that takes too long is left, a real BitNode never', () => {
  const rehearsing = owned({ 4: 0 });
  assert.equal(givesUp({ overrides: rehearsing, minutes: 71 * 60 }), false);
  assert.equal(givesUp({ overrides: rehearsing, minutes: 72 * 60 }), true);
  assert.equal(givesUp({ overrides: rehearsing, minutes: 30 * 60, limit: 24 }), true);
  assert.equal(givesUp({ overrides: new Map(), minutes: 500 * 60 }), false);
  const reset = { currentNode: 4, lastNodeReset: 0, ownedSF: owned({ 1: 1 }), bitNodeOptions: { sourceFileOverrides: rehearsing } };
  assert.equal(finishedRun({ reset, minutes: 72 * 60, marks: null, now: 60000, gaveUp: true }).gaveUp, true);
  assert.equal(finishedRun({ reset, minutes: 600, marks: null, now: 60000 }).gaveUp, undefined);
  assert.match(runRows([{ node: 4, level: 1, gameHours: 72, realMinutes: 43, rehearsal: { 1: 1 }, gaveUp: true }])[0][1], /given up/);
});
