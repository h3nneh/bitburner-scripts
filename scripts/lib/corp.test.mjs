import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RATIOS, boostPurchases, boostTargets, bribes, nextHire, nextProductName, nextResearch, priceStep, shouldAccept, weakestProduct, within } from './corp.js';

const jobs = (ops = 0, eng = 0, bus = 0, man = 0, rnd = 0) => ({ Operations: ops, Engineer: eng, Business: bus, Management: man, 'Research & Development': rnd });

test('nextHire fills the job that is furthest behind its ratio', () => {
  assert.equal(nextHire(jobs(), RATIOS.material), 'Operations');
  assert.equal(nextHire(jobs(1), RATIOS.material), 'Engineer');
  assert.equal(nextHire(jobs(3, 3, 1, 1, 1), RATIOS.material), 'Management');
  assert.equal(nextHire(jobs(1, 1, 1, 1, 0), RATIOS.support), 'Research & Development');
});

test('boostTargets splits the space by the industry factors', () => {
  const targets = boostTargets(1000, { Hardware: 0.2, 'Real Estate': 0.6, Robots: 0, 'AI Cores': 0.2 }, { Hardware: 0.06, 'Real Estate': 0.005, Robots: 0.5, 'AI Cores': 0.1 });
  assert.deepEqual(targets, { Hardware: Math.floor(200 / 0.06), 'Real Estate': 120000, 'AI Cores': 2000 });
  assert.deepEqual(boostTargets(1000, {}, {}), {});
});

test('boostPurchases lists what is clearly missing', () => {
  assert.deepEqual(boostPurchases({ Hardware: 1000, Robots: 100 }, { Hardware: 400, Robots: 99 }), [{ name: 'Hardware', amount: 600 }]);
});

test('priceStep lowers the price when stock piles up and raises it when it sells out', () => {
  assert.equal(priceStep(2, { stored: 500, productionAmount: 10 }), 1.8);
  assert.equal(priceStep(2, { stored: 10, productionAmount: 10 }), 2.1);
  assert.equal(priceStep(2, { stored: 100, productionAmount: 10 }), 2);
  assert.equal(priceStep(1, { stored: 500, productionAmount: 10 }), 1);
  assert.equal(priceStep(2, { stored: 0, productionAmount: 0 }), 2);
});

test('shouldAccept waits until the offer has stopped growing', () => {
  assert.equal(shouldAccept([100, 110], 3), false);
  assert.equal(shouldAccept([100, 150, 200], 3), false);
  assert.equal(shouldAccept([100, 101, 102], 3), true);
  assert.equal(shouldAccept([0, 0, 0], 3), false);
});

test('nextResearch follows the order and keeps a reserve of points', () => {
  const costs = { lab: 5000, ta1: 20000 };
  const costOf = (name) => costs[name];
  assert.equal(nextResearch(['lab', 'ta1'], [], 10000, costOf), 'lab');
  assert.equal(nextResearch(['lab', 'ta1'], [], 9000, costOf), null);
  assert.equal(nextResearch(['lab', 'ta1'], ['lab'], 50000, costOf), 'ta1');
  assert.equal(nextResearch(['lab'], ['lab'], 50000, costOf), null);
});

test('bribes buys the missing reputation within a share of the funds', () => {
  const missing = [{ name: 'NiteSec', missing: 100 }, { name: 'Daedalus', missing: 1e6 }, { name: 'CyberSec', missing: 0 }];
  assert.deepEqual(bribes(missing, 1e15, 0.01, 1e9), [{ faction: 'NiteSec', amount: 100e9 }, { faction: 'Daedalus', amount: 1e13 }]);
});

test('product helpers name the next product and find the weakest finished one', () => {
  assert.equal(nextProductName([]), 'P-1');
  assert.equal(nextProductName(['P-1', 'P-7', 'other']), 'P-8');
  const products = [{ name: 'a', rating: 5, developmentProgress: 100 }, { name: 'b', rating: 2, developmentProgress: 100 }, { name: 'c', rating: 0, developmentProgress: 40 }];
  assert.equal(weakestProduct(products), 'b');
  assert.equal(weakestProduct([]), null);
});

test('within compares a cost with a share of the funds', () => {
  assert.equal(within(10, 1000, 0.01), true);
  assert.equal(within(11, 1000, 0.01), false);
});
