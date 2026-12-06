import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONGRUITY, chooseGraft, donations, graftValue } from './graft.js';

const offer = (name, price, stats = {}, prereqs = []) => ({ name, price, stats, prereqs });

test('graftValue weighs the hacking level far above money and ignores combat', () => {
  assert.equal(graftValue({ hacking: 1.2, hacking_speed: 1.5, strength: 3 }), 1.2 ** 3 * 1.5);
  assert.equal(graftValue({}), 1);
  assert.ok(graftValue({ hacking: 1.1 }) > graftValue({ hacking_money: 1.5 }));
  assert.ok(graftValue({ hacking_exp: 1.1 }) < 1.5);
});

test('chooseGraft takes the strongest affordable augmentation whose prerequisites are owned', () => {
  const offers = [offer('weak', 10, { hacking: 1.15 }), offer('strong', 100, { hacking: 1.5 }), offer('dear', 9999, { hacking: 9 }), offer('locked', 10, { hacking: 5 }, ['missing'])];
  assert.equal(chooseGraft({ offers, owned: [], money: 1000, part: 0.25, grafted: 0 }), 'strong');
  assert.equal(chooseGraft({ offers, owned: ['missing'], money: 1000, part: 0.25, grafted: 0 }), 'locked');
});

test('chooseGraft skips augmentations that are not worth the entropy', () => {
  assert.equal(chooseGraft({ offers: [offer('weak', 10, { hacking: 1.02 }), offer('slow', 10, { hacking_exp: 1.1 }), offer('combat', 10, { strength: 2 })], owned: [], money: 1000, part: 0.25, grafted: 0 }), null);
});

test('chooseGraft removes the entropy first once something was grafted', () => {
  const offers = [offer('strong', 100, { hacking: 1.5 }), offer(CONGRUITY, 200)];
  assert.equal(chooseGraft({ offers, owned: [], money: 1000, part: 0.25, grafted: 2 }), CONGRUITY);
  assert.equal(chooseGraft({ offers, owned: [], money: 1000, part: 0.25, grafted: 0 }), 'strong');
});

test('donations pays for missing reputation where the favor allows it', () => {
  const factions = [{ name: 'A', missing: 100, favor: 200 }, { name: 'B', missing: 100, favor: 10 }, { name: 'C', missing: 0, favor: 200 }, { name: 'D', missing: 1e9, favor: 150 }];
  const priceOf = (rep) => rep * 1000;
  assert.deepEqual(donations({ factions, favorNeeded: 150, money: 1e6, part: 0.1, priceOf }), [{ faction: 'A', amount: 100000 }, { faction: 'D', amount: 100000 }]);
});

test('chooseGraft starts nothing while an install is pending or the endgame needs the player', () => {
  const offers = [offer('strong', 100, { hacking: 1.5 })];
  assert.equal(chooseGraft({ offers, owned: [], money: 1000, part: 0.25, grafted: 0, blocked: true }), null);
  assert.equal(chooseGraft({ offers, owned: [], money: 1000, part: 0.25, grafted: 0, blocked: false }), 'strong');
});
