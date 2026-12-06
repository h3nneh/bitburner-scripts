import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addNews, emptyTally, expRate, freshMap, phishRest, statusRows, trimSamples } from './darknet.js';

test('addNews counts cracks, misses and waves without changing the old tally', () => {
  const start = emptyTally(1);
  const one = addNews(start, { k: 'crack', host: 'a', model: 'ZeroLogon' }, 5);
  const two = addNews(one, { k: 'fail', host: 'b', model: 'DeepGreen', why: 'charisma' }, 6);
  const three = addNews(two, { k: 'wave', ms: 120 }, 7);
  assert.equal(start.cracked, 0);
  assert.equal(three.cracked, 1);
  assert.equal(three.failed, 1);
  assert.deepEqual(three.fails, { DeepGreen: 1 });
  assert.deepEqual(three.whys, { charisma: 1 });
  assert.equal(three.waves, 1);
  assert.equal(three.waveMs, 120);
});

test('addNews adds up what the caches held and when the first of each came', () => {
  const cache = (over) => ({ k: 'cache', karma: 3, money: 0, program: null, wse: false, tix: false, s4: false, shares: 0, aug: null, contracts: 0, clues: 0, ...over });
  let tally = emptyTally(1);
  tally = addNews(tally, cache({ program: 'BruteSSH.exe' }), 12.5);
  tally = addNews(tally, cache({ money: 2e7, karma: 5 }), 20);
  tally = addNews(tally, cache({ wse: true }), 30);
  tally = addNews(tally, cache({ aug: 'The Broken Wings' }), 40);
  tally = addNews(tally, { k: 'phish', host: 'a' }, 41);
  assert.equal(tally.caches, 4);
  assert.equal(tally.karma, 14);
  assert.equal(tally.money, 2e7);
  assert.deepEqual(tally.programs, ['BruteSSH.exe']);
  assert.equal(tally.wse, true);
  assert.deepEqual(tally.augs, ['The Broken Wings']);
  assert.deepEqual(tally.firsts, { 'BruteSSH.exe': 12.5, WSE: 30, 'The Broken Wings': 40 });
  assert.equal(tally.phish, 1);
});

test('freshMap drops servers not seen for a while', () => {
  const map = { a: { at: 100 }, b: { at: 9000 } };
  assert.deepEqual(freshMap(map, 10000, 5000), { b: { at: 9000 } });
});

test('expRate measures experience per game second over the kept samples', () => {
  const samples = [{ at: 0, exp: 1000 }, { at: 1000, exp: 3000 }];
  assert.equal(expRate(samples, 100), 20);
  assert.equal(expRate(samples.slice(1), 100), 0);
  assert.deepEqual(trimSamples([{ at: 0 }, { at: 50 }, { at: 100 }], 100, 60), [{ at: 50 }, { at: 100 }]);
});

test('statusRows stay short and name what matters', () => {
  const tally = { ...emptyTally(1), cracked: 9, failed: 2, fails: { DeepGreen: 2 }, caches: 4, karma: 14, money: 3e8, programs: ['BruteSSH.exe', 'FTPCrack.exe'], wse: true, tix: true, waves: 3, waveMs: 250 };
  const map = { a: { d: 0, a: true }, b: { d: 3, a: true }, c: { d: 5, a: false } };
  const rows = statusRows({ tally, map, charisma: 400, rate: 1234.5, threads: 80, phishers: 20, running: true });
  assert.deepEqual(rows, [
    ['servers', '2/3 cracked · depth 3 of 5'],
    ['caches', '4 opened · karma -14'],
    ['loot', '2 programs · WSE · TIX · $300.0m'],
    ['charisma', '400 · +1235 exp/s'],
    ['phishing', '80 threads on 20 servers'],
    ['doing', 'last wave 250 ms · 9 cracks'],
    ['misses', 'DeepGreen 2'],
  ]);
  assert.equal(statusRows({ tally: emptyTally(1), map: {}, charisma: 1, rate: 0, threads: 0, phishers: 0, running: false }).at(-1)[1], 'starting the root crawler');
});

test('addNews follows the labyrinth walkers', () => {
  let tally = emptyTally(1);
  tally = addNews(tally, { k: 'lab', lab: 'th3_l4byr1nth', why: 'charisma' }, 3);
  assert.deepEqual(tally.lab, { host: 'th3_l4byr1nth', walks: 1, solved: false, why: 'charisma' });
  tally = addNews(tally, { k: 'lab', lab: 'th3_l4byr1nth', solved: true, moves: 80 }, 9);
  assert.deepEqual(tally.lab, { host: 'th3_l4byr1nth', walks: 2, solved: true, why: null });
  assert.deepEqual(tally.firsts, { labyrinth: 9 });
});

test('statusRows shows the labyrinth once it was found', () => {
  const tally = { ...emptyTally(1), lab: { host: 'th3_l4byr1nth', walks: 2, solved: false, why: 'charisma' } };
  const rows = statusRows({ tally, map: {}, charisma: 1, rate: 0, threads: 0, phishers: 0, running: true, labCells: 12 });
  assert.deepEqual(rows.find(([label]) => label === 'labyrinth'), ['labyrinth', 'th3_l4byr1nth · 12 cells known · 2 walks · charisma']);
  const solved = statusRows({ tally: { ...tally, lab: { ...tally.lab, solved: true } }, map: {}, charisma: 1, rate: 0, threads: 0, phishers: 0, running: true, labCells: 40 });
  assert.deepEqual(solved.find(([label]) => label === 'labyrinth'), ['labyrinth', 'th3_l4byr1nth solved']);
});

test('addNews keeps the last worker error and statusRows counts them', () => {
  const tally = addNews(emptyTally(1), { k: 'error', host: 'abc', script: 'w/dnet-deep.js', message: 'boom' }, 4);
  assert.equal(tally.errors, 1);
  assert.deepEqual(tally.lastError, { host: 'abc', script: 'w/dnet-deep.js', message: 'boom', minute: 4 });
  const rows = statusRows({ tally: { ...tally, waveMs: 5, cracked: 2 }, map: {}, charisma: 1, rate: 0, threads: 0, phishers: 0, running: true });
  assert.deepEqual(rows.find(([label]) => label === 'doing'), ['doing', 'last wave 5 ms · 2 cracks · 1 worker errors']);
});

test('phishRest spaces the phishing attacks out so that all phishers together stay within the budget', () => {
  // 50 processes at x100: one attack takes 1333 game ms at charisma 2600, so 3750 attacks per real second
  const rest = phishRest({ processes: 50, charisma: 2600, speed: 100, budget: 250 });
  assert.equal(Math.round(rest), 20000 - 1333);
  assert.equal(phishRest({ processes: 5, charisma: 2600, speed: 1, budget: 250 }), 0); // already slow enough
  assert.equal(phishRest({ processes: 0, charisma: 10, speed: 100, budget: 250 }), 0);
  assert.equal(phishRest({ processes: 50, charisma: 2600, speed: 100, budget: Infinity }), 0);
});
