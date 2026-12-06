import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entries, estimate, exits, holdings, raiseCash, remember, swing, valueOf } from './stocks.js';

const stock = (over = {}) => ({ sym: 'A', forecast: 0.5, volatility: 0.01, ask: 101, bid: 99, maxShares: 1000, long: 0, longPrice: 0, short: 0, shortPrice: 0, ...over });
const rules = (over = {}) => ({ threshold: 0.05, commission: 100, canShort: true, minOrder: 1000, ...over });

test('remember appends prices and keeps only the newest ones', () => {
  const first = remember({}, { A: 1, B: 5 }, 2);
  const third = remember(remember(first, { A: 2, B: 6 }, 2), { A: 3, B: 7 }, 2);
  assert.deepEqual(first, { A: [1], B: [5] });
  assert.deepEqual(third, { A: [2, 3], B: [6, 7] });
});

test('estimate is the share of rising ticks, neutral while the history is short', () => {
  assert.equal(estimate([1, 2, 3], 10), 0.5);
  assert.equal(estimate([1, 2, 3, 2, 3], 4), 0.75);
  assert.equal(estimate([5, 4, 3, 2, 1], 4), 0);
});

test('swing is the mean relative move per tick', () => {
  assert.equal(swing([100]), 0);
  assert.ok(Math.abs(swing([100, 110, 99]) - 0.1) < 1e-9);
});

test('exits closes positions the forecast has turned against', () => {
  const stocks = [stock({ sym: 'A', forecast: 0.45, long: 10 }), stock({ sym: 'B', forecast: 0.6, long: 5, short: 7 }), stock({ sym: 'C', forecast: 0.4, short: 3 })];
  assert.deepEqual(exits(stocks, 0.01), [
    { sym: 'A', side: 'long', shares: 10 },
    { sym: 'B', side: 'short', shares: 7 },
  ]);
});

test('entries buys the strongest forecasts first within the money', () => {
  const stocks = [stock({ sym: 'weak', forecast: 0.56 }), stock({ sym: 'strong', forecast: 0.7 }), stock({ sym: 'flat', forecast: 0.52 })];
  assert.deepEqual(entries(stocks, 150000, rules()), [
    { sym: 'strong', side: 'long', shares: 1000 },
    { sym: 'weak', side: 'long', shares: 483 },
  ]);
});

test('entries shorts falling stocks only when allowed and respects held shares', () => {
  const falling = stock({ forecast: 0.3, short: 400 });
  assert.deepEqual(entries([falling], 1e9, rules()), [{ sym: 'A', side: 'short', shares: 600 }]);
  assert.deepEqual(entries([falling], 1e9, rules({ canShort: false })), []);
  assert.deepEqual(entries([stock({ forecast: 0.7 })], 1500, rules({ minOrder: 5000 })), []);
});

test('holdings lists every open position and valueOf prices them', () => {
  const stocks = [stock({ long: 10, longPrice: 90 }), stock({ sym: 'B', short: 4, shortPrice: 120 }), stock({ sym: 'C' })];
  assert.deepEqual(holdings(stocks), [
    { sym: 'A', side: 'long', shares: 10 },
    { sym: 'B', side: 'short', shares: 4 },
  ]);
  assert.equal(valueOf(stocks), 10 * 99 + 4 * (2 * 120 - 101));
});

test('raiseCash sells the weakest positions until the need is covered', () => {
  const stocks = [stock({ sym: 'A', forecast: 0.7, long: 10 }), stock({ sym: 'B', forecast: 0.55, long: 10 }), stock({ sym: 'C', forecast: 0.4, short: 10, shortPrice: 100 })];
  assert.deepEqual(raiseCash(stocks, 0), []);
  assert.deepEqual(raiseCash(stocks, 500), [{ sym: 'B', side: 'long', shares: 10 }]);
  assert.deepEqual(raiseCash(stocks, 1500), [{ sym: 'B', side: 'long', shares: 10 }, { sym: 'C', side: 'short', shares: 10 }]);
});
