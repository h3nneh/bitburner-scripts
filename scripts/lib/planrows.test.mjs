import assert from 'node:assert/strict';
import { test } from 'node:test';
import { multRows } from './planrows.js';

const mults = { hacking: 8.59, hacking_exp: 7.62, hacking_speed: 3.92, hacking_money: 9.65, faction_rep: 2.26, strength: 2.65, defense: 2.53, dexterity: 3.33, agility: 2.54, charisma: 4.12, crime_money: 9 };

test('multRows shows every multiplier now and after the next install, like the game\'s own page', () => {
  const batch = [{ hacking: 1.3 }, { hacking: 1.1, strength: 1.2 }];
  const rows = multRows({ mults, batch, levels: 2, cost: 45e9 });
  assert.deepEqual(rows[0], ['next install', '2 augmentations + 2 NeuroFlux for 45b']);
  assert.deepEqual(rows[1], ['hacking', 'x8.59 → x12.5']); // 8.59 x 1.3 x 1.1 x 1.01²
  assert.deepEqual(rows.find(([label]) => label === 'strength'), ['strength', 'x2.65 → x3.24']);
  assert.deepEqual(rows.find(([label]) => label === 'charisma'), ['charisma', 'x4.12 → x4.2']); // the NeuroFlux levels alone
  assert.deepEqual(rows.map(([label]) => label), ['next install', 'hacking', 'hacking exp', 'hack speed', 'hack money', 'faction rep', 'strength', 'defense', 'dexterity', 'agility', 'charisma']);
});

test('multRows shows the multipliers alone while nothing is planned', () => {
  const rows = multRows({ mults, batch: [], levels: 0, cost: 0 });
  assert.deepEqual(rows[0], ['next install', 'nothing to buy yet']);
  assert.deepEqual(rows[1], ['hacking', 'x8.59']);
});
