import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetPart, nextMove, wantsMore } from './fleet.js';

const PRICE = 55000;
const view = (over = {}) => ({
  budget: 1e6,
  owned: [],
  limit: 3,
  maxRam: 1024,
  minRam: 8,
  cost: (ram) => ram * PRICE,
  upgradeCost: (host, ram) => (ram - over.owned.find((s) => s.host === host).ram) * PRICE,
  ...over,
});

test('nextMove buys the largest affordable server while slots are free', () => {
  assert.deepEqual(nextMove(view()), { type: 'buy', ram: 16, price: 16 * PRICE });
  assert.deepEqual(nextMove(view({ budget: 1e12 })), { type: 'buy', ram: 1024, price: 1024 * PRICE });
});

test('nextMove waits when nothing useful is affordable', () => {
  assert.equal(nextMove(view({ budget: 8 * PRICE - 1 })), null);
  assert.equal(nextMove(view({ budget: -5 })), null);
});

test('nextMove upgrades the smallest server once all slots are used', () => {
  const owned = [{ host: 'c-0', ram: 64 }, { host: 'c-1', ram: 8 }, { host: 'c-2', ram: 16 }];
  assert.deepEqual(nextMove(view({ owned, budget: 30 * PRICE })), { type: 'upgrade', host: 'c-1', ram: 32, price: 24 * PRICE });
  assert.equal(nextMove(view({ owned, budget: 7 * PRICE })), null);
});

test('nextMove stops when every server is at the maximum', () => {
  const owned = [{ host: 'c-0', ram: 64 }, { host: 'c-1', ram: 64 }, { host: 'c-2', ram: 64 }];
  assert.equal(nextMove(view({ owned, maxRam: 64, budget: 1e12 })), null);
});

test('wantsMore asks for servers only while the hack waves use most of the threads', () => {
  assert.equal(wantsMore([['threads', '900/1000 busy']]), true);
  assert.equal(wantsMore([['threads', '1652299/3333627 busy']]), false);
  assert.equal(wantsMore([['rooted', '5/92']]), true);
  assert.equal(wantsMore(null), true);
  assert.equal(wantsMore([['threads', '0/0 busy']]), true);
});

test('wantsMore always asks for servers while threads train hacking experience', () => {
  assert.equal(wantsMore([['threads', '10/1000 busy'], ['experience', 'training']]), true);
  assert.equal(wantsMore([['threads', '10/1000 busy'], ['experience', 'enough']]), false);
});

test('wantsMore counts the threads the waves use among those the trainers leave them', () => {
  // Trainers always fill their share: 8300 of 10000 threads are busy, but the waves use only 4300 of their 6000.
  assert.equal(wantsMore([['threads', '8300/10000 busy'], ['waves use', '72 % of their threads'], ['experience', 'enough']]), false);
  assert.equal(wantsMore([['threads', '9000/10000 busy'], ['waves use', '83 % of their threads'], ['experience', 'enough']]), true);
  assert.equal(wantsMore([['threads', '5000/10000 busy'], ['waves use', '17 % of their threads'], ['experience', 'last step']]), true);
  assert.equal(wantsMore([['threads', '5000/10000 busy'], ['waves use', '17 % of their threads'], ['experience', 'training']]), true);
});

test('budgetPart spends all the money on servers while the run waits for hacking experience alone', () => {
  assert.equal(budgetPart([['experience', 'last step']], 0.25), 1);
  assert.equal(budgetPart([['experience', 'training']], 0.25), 0.25);
  assert.equal(budgetPart(null, 0.25), 0.25);
});
