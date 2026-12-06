import assert from 'node:assert/strict';
import { test } from 'node:test';
import { multRows, planRows } from './planrows.js';

test('multRows shows the multipliers the run depends on, hacking first', () => {
  const rows = multRows({ hacking: 10.71, hacking_exp: 4.5, hacking_speed: 1.8, hacking_money: 3.25, faction_rep: 2, strength: 3, defense: 3, dexterity: 3.5, agility: 4, charisma: 2.25, crime_money: 9 });
  assert.deepEqual(rows[0], ['hacking', 'x10.7']);
  assert.deepEqual(rows.map(([label]) => label), ['hacking', 'hack exp', 'speed', 'money', 'fac. rep', 'str', 'def', 'dex', 'agi', 'cha']);
  assert.deepEqual(rows.at(-1), ['cha', 'x2.25']);
});

test('planRows lists what the next install buys and what the augmentations that matter still wait for', () => {
  const offers = [
    { name: 'Bought', faction: 'A', hacking: Math.log(1.3), stats: 0, value: 0.26, rep: 500e3, repReq: 471e3, price: 4.2e9 },
    { name: 'Muscle', faction: 'A', hacking: 0, stats: Math.log(1.2), value: 0.1, rep: 500e3, repReq: 100e3, price: 1e9 },
    { name: 'Rep', faction: 'B', hacking: Math.log(1.1), stats: 0, value: 0.095, rep: 47e3, repReq: 188e3, price: 1e9 },
    { name: 'Rep', faction: 'gang', hacking: Math.log(1.1), stats: 0, value: 0.095, rep: 1e3, repReq: 188e3, price: 1e9 },
    { name: 'Costly', faction: 'A', hacking: Math.log(1.12), stats: 0, value: 0.11, rep: 600e3, repReq: 518e3, price: 5.7e9 },
    { name: 'Far', faction: 'gang', hacking: Math.log(1.75), stats: 0, value: 0.56, rep: 10e3, repReq: 1e6, price: 46e12 },
    { name: 'Trinket', faction: 'A', hacking: 0, stats: 0, value: 0.001, rep: 0, repReq: 10e3, price: 1e6 },
    { name: 'Mine', faction: 'A', hacking: Math.log(1.5), stats: 0, value: 0.4, rep: 0, repReq: 10e3, price: 1e6 },
  ];
  const rows = planRows({ plan: [{ name: 'Bought', cost: 4.2e9 }, { name: 'Muscle', cost: 1.77e9 }], queued: ['Queued'], offers, owned: ['Mine', 'Queued'], gain: { hacking: Math.log(1.3), stats: Math.log(1.2) }, money: 6e9 });
  assert.deepEqual(rows, [
    ['next install', 'hacking +30 %, stats +20 %'],
    ['costs', '5.97b of 6b'],
    ['Queued', 'bought'],
    ['Bought', 'buy 4.2b · hacking +30 %'],
    ['Muscle', 'buy 1.77b · stats +20 %'],
    ['Costly', 'needs 5.7b · hacking +12 %'],
    ['Rep', 'rep 47k of 188k · hacking +10 %'],
    ['Far', 'rep 10k of 1m · hacking +75 %'],
  ]);
});

test('planRows says so when nothing is planned', () => {
  assert.deepEqual(planRows({ plan: [], queued: [], offers: [], owned: [], gain: { hacking: 0, stats: 0 }, money: 0 }), [['next install', 'nothing to buy yet']]);
});
