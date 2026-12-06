import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claim, deployPlan, endTask, labWanted, parseJson, PHISHERS, rootPlan, SCRIPTS, watches } from './darknetboard.js';

const RAM = { crawl: 8.2, phish: 3.6, cache: 3.8, free: 2.6, lab: 2, deep: 5.7 };
const target = (over) => ({ maxRam: 16, usedRam: 0, procs: [], caches: 0, blocked: 0, ram: RAM, ...over });
const proc = (filename, pid, threads) => ({ filename, pid, threads });

test('parseJson falls back on missing or broken text', () => {
  assert.deepEqual(parseJson('{"a":1}', {}), { a: 1 });
  assert.deepEqual(parseJson('NULL PORT DATA', {}), {});
  assert.deepEqual(parseJson('{broken', []), []);
  assert.deepEqual(parseJson(undefined, null), null);
});

test('claim hands each server to one crawler per wave', () => {
  const wave = { id: 5, seen: ['darkweb'] };
  const first = claim(wave, 5, 'a');
  assert.equal(first.ok, true);
  assert.deepEqual(first.wave, { id: 5, seen: ['darkweb', 'a'] });
  assert.equal(claim(first.wave, 5, 'a').ok, false);
  assert.equal(claim(first.wave, 4, 'b').ok, false);
  assert.deepEqual(wave.seen, ['darkweb']);
});

test('deployPlan starts a crawler and fills the rest with phishing', () => {
  assert.deepEqual(deployPlan(target({ usedRam: 1 })), { stop: [], start: [{ script: SCRIPTS.crawl, threads: 1 }, { script: SCRIPTS.phish, threads: 1 }] });
});

test('deployPlan leaves a server alone while its crawler still runs', () => {
  assert.deepEqual(deployPlan(target({ procs: [proc(SCRIPTS.crawl, 3, 1)], usedRam: 8 })), { stop: [], start: [] });
});

test('deployPlan stops phishing only as far as the crawler and the cache opener need room', () => {
  const procs = [proc(SCRIPTS.phish, 11, 2), proc(SCRIPTS.phish, 12, 1), proc(SCRIPTS.phish, 13, 1)];
  const plan = deployPlan(target({ procs, usedRam: 14.4, caches: 1 }));
  assert.deepEqual(plan.stop, [11, 12]);
  assert.deepEqual(plan.start, [{ script: SCRIPTS.cache, threads: 1 }, { script: SCRIPTS.crawl, threads: 1 }]);
  const lean = deployPlan(target({ procs, usedRam: 14.4 }));
  assert.deepEqual(lean.stop, [11]);
  assert.deepEqual(lean.start, [{ script: SCRIPTS.crawl, threads: 1 }]);
});

test('deployPlan frees blocked RAM where the crawler does not fit', () => {
  const plan = deployPlan(target({ maxRam: 128, usedRam: 120, blocked: 120 }));
  assert.deepEqual(plan, { stop: [], start: [{ script: SCRIPTS.free, threads: 3 }] });
  assert.deepEqual(deployPlan(target({ maxRam: 128, usedRam: 128, blocked: 120, procs: [proc(SCRIPTS.free, 4, 3)] })), { stop: [], start: [] });
});

test('endTask hands the crawler RAM to phishing, or to freeing blocked RAM first', () => {
  assert.deepEqual(endTask({ maxRam: 16, usedRam: 8.2, own: 8.2, blocked: 0, ram: RAM }), { script: SCRIPTS.phish, threads: 4, args: [] });
  assert.deepEqual(endTask({ maxRam: 16, usedRam: 9.2, own: 8.2, blocked: 1, ram: RAM }), { script: SCRIPTS.free, threads: 5, args: [] });
  assert.deepEqual(endTask({ maxRam: 16, usedRam: 9.2, own: 8.2, blocked: 1, ram: RAM, lab: 'th3_l4byr1nth' }), { script: SCRIPTS.lab, threads: 7, args: ['th3_l4byr1nth'] });
  assert.equal(endTask({ maxRam: 16, usedRam: 15, own: 2, blocked: 0, ram: RAM }), null);
});

test('rootPlan opens caches on darkweb and fills its free RAM with phishing', () => {
  assert.deepEqual(rootPlan({ maxRam: 16, usedRam: 8.2, procs: [], caches: 0, ram: RAM }), [{ script: SCRIPTS.phish, threads: 2 }]);
  assert.deepEqual(rootPlan({ maxRam: 16, usedRam: 8.2, procs: [], caches: 2, ram: RAM }), [{ script: SCRIPTS.cache, threads: 1 }, { script: SCRIPTS.phish, threads: 1 }]);
  assert.deepEqual(rootPlan({ maxRam: 16, usedRam: 15.4, procs: [], caches: 2, ram: RAM }), []);
});

test('labWanted starts one walker at a time and pauses while charisma is short', () => {
  const lab = 'th3_l4byr1nth';
  assert.equal(labWanted({}, lab, 10000), true);
  assert.equal(labWanted({ lab: 'other', at: 9999 }, lab, 10000), true);
  assert.equal(labWanted({ lab, at: 9000 }, lab, 10000), false);
  assert.equal(labWanted({ lab, at: 1000 }, lab, 10000), true);
  assert.equal(labWanted({ lab, at: 1000, low: 5000 }, lab, 10000), false);
  assert.equal(labWanted({ lab, at: 1000, solved: true }, lab, 10000), false);
});

test('servers that can drift past an air gap, or already did, get a watcher instead of a phisher', () => {
  assert.equal(watches({ depth: 2, difficulty: 3 }), false);
  assert.equal(watches({ depth: 6, difficulty: 6 }), true); // may move three rows down, past row 8
  assert.equal(watches({ depth: 9, difficulty: 1 }), true); // beyond the gap only its own scripts reach it
  assert.deepEqual(PHISHERS, [SCRIPTS.phish, SCRIPTS.deep]);
});

test('endTask leaves a watcher behind on such servers and tells it whether a crawler fits', () => {
  assert.deepEqual(endTask({ maxRam: 16, usedRam: 8.2, own: 8.2, blocked: 0, ram: RAM, deep: true }), { script: SCRIPTS.deep, threads: 2, args: [1] });
  assert.deepEqual(endTask({ maxRam: 8, usedRam: 2, own: 2, blocked: 0, ram: RAM, deep: true }), { script: SCRIPTS.deep, threads: 1, args: [0] });
  assert.deepEqual(endTask({ maxRam: 16, usedRam: 9.2, own: 8.2, blocked: 1, ram: RAM, deep: true }), { script: SCRIPTS.free, threads: 5, args: [] });
});

test('deployPlan stops watchers like phishers when the crawler needs room', () => {
  const procs = [proc(SCRIPTS.deep, 21, 2)];
  const plan = deployPlan(target({ procs, maxRam: 16, usedRam: 11.4 }));
  assert.deepEqual(plan.stop, [21]);
  assert.deepEqual(plan.start[0], { script: SCRIPTS.crawl, threads: 1 });
});
