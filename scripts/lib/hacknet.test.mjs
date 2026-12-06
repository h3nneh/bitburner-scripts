import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestUpgrade, hashesToSell, hashUse } from './hacknet.js';

const rate = (level, ram, cores) => level * Math.log2(ram * 2) * cores * 0.001;
const node = (over = {}) => ({ level: 10, ram: 4, cores: 1, ...over });
const view = (over = {}) => ({
  nodes: [node()],
  canBuyNode: true,
  nodeCost: 1e6,
  costs: [{ level: 1000, ram: 50000, cores: 4e6 }],
  rate,
  budget: 1e9,
  hashValue: 250000,
  paybackS: 3600,
  ...over,
});

test('bestUpgrade picks the largest gain per money', () => {
  assert.deepEqual(bestUpgrade(view()), { kind: 'level', index: 0, cost: 1000 });
  assert.deepEqual(bestUpgrade(view({ costs: [{ level: 1e8, ram: 50000, cores: 4e9 }] })), { kind: 'ram', index: 0, cost: 50000 });
});

test('bestUpgrade buys a new node when that pays best', () => {
  const costs = [{ level: 1e9, ram: 1e9, cores: 1e9 }];
  assert.deepEqual(bestUpgrade(view({ costs, nodeCost: 10 })), { kind: 'node', index: 1, cost: 10 });
  assert.equal(bestUpgrade(view({ costs, nodeCost: 10, canBuyNode: false, paybackS: 1 })), null);
});

test('bestUpgrade respects the budget and the payback time', () => {
  assert.equal(bestUpgrade(view({ budget: 500 })), null);
  assert.equal(bestUpgrade(view({ paybackS: 0.001 })), null);
  assert.equal(bestUpgrade(view({ costs: [{ level: Infinity, ram: Infinity, cores: Infinity }], canBuyNode: false })), null);
});

test('hashesToSell keeps nothing back', () => {
  assert.equal(hashesToSell(9.5, 4), 2);
  assert.equal(hashesToSell(3, 4), 0);
});

test('hashUse boosts the training the player is doing, otherwise sells for money', () => {
  assert.equal(hashUse('gym'), 'Improve Gym Training');
  assert.equal(hashUse('course'), 'Improve Studying');
  assert.equal(hashUse(''), 'Sell for Money');
  assert.equal(hashUse(undefined), 'Sell for Money');
});
