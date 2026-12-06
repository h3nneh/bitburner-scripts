import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestBet, edge, entries, estimate, exits, holdings, ledger, raiseCash, remember, spreadCost, swing, valueOf } from './stocks.js';
import { blocker, cardRows, dataWorth, idleCash, keepSamples, stance, tickMinutes, ticksLeft, turnBook, windowMinutes } from './stocksplan.js';

const stock = (over = {}) => ({ sym: 'A', forecast: 0.5, volatility: 0.01, ask: 101, bid: 99, maxShares: 1000, long: 0, longPrice: 0, short: 0, shortPrice: 0, ...over });
const rules = (over = {}) => ({ threshold: 0.05, commission: 100, canShort: true, minOrder: 1000, ticks: 1000, margin: 0, ...over });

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

test('edge is the expected move per tick and spreadCost the round trip', () => {
  assert.ok(Math.abs(edge(stock({ forecast: 0.7, volatility: 0.01 })) - 0.002) < 1e-12);
  assert.ok(Math.abs(edge(stock({ forecast: 0.3, volatility: 0.01 })) - 0.002) < 1e-12);
  assert.ok(Math.abs(spreadCost(stock()) - 0.02) < 1e-12);
});

test('entries opens nothing when the ticks left cannot beat the spread', () => {
  const strong = stock({ forecast: 0.7 }); // 0.2 % per tick against 2 % spread
  assert.deepEqual(entries([strong], 1e9, rules({ ticks: 9 })), []);
  assert.deepEqual(entries([strong], 1e9, rules({ ticks: 11 })), [{ sym: 'A', side: 'long', shares: 1000 }]);
  assert.deepEqual(entries([strong], 1e9, rules({ ticks: 11, margin: 0.01 })), []);
});

test('entries counts the commission against small orders', () => {
  const strong = stock({ forecast: 0.7, ask: 100.5, bid: 99.5 }); // 1 % spread, 2 % gain in 10 ticks
  assert.deepEqual(entries([strong], 1e9, rules({ ticks: 10, commission: 100, minOrder: 0 })), [{ sym: 'A', side: 'long', shares: 1000 }]);
  assert.deepEqual(entries([strong], 1e9, rules({ ticks: 10, commission: 600, minOrder: 0 })), []);
});

test('bestBet names the stock with the most gain over its spread', () => {
  const stocks = [stock({ sym: 'A', forecast: 0.6 }), stock({ sym: 'B', forecast: 0.2 }), stock({ sym: 'C' })];
  assert.deepEqual(bestBet(stocks, 10, true), { sym: 'B', gain: 0.03, cost: 0.02 });
  assert.equal(bestBet(stocks, 10, false).sym, 'A');
  assert.equal(bestBet([stock()], 10, true), null);
});

test('ledger adds the open positions to the money the trades brought', () => {
  assert.deepEqual(ledger(-80, -120, 81), { aug: 1, node: -39 });
});

test('tickMinutes is the median gap in game minutes once two gaps are known', () => {
  assert.equal(tickMinutes([0, 4000], 100), null);
  assert.equal(tickMinutes([0, 4000, 8000, 20000], 100), 400000 / 60000);
  assert.equal(tickMinutes([0, 60, 120], 100), 0.1);
});

test('windowMinutes and ticksLeft estimate the ticks before the next install', () => {
  assert.equal(windowMinutes([], 30), 30);
  assert.equal(windowMinutes([20, 60, 40], 30), 40);
  const left = (since, length) => ticksLeft({ since, length, perTick: 0.1, floorMinutes: 2, lindy: 0.5 });
  assert.equal(left(10, 40), 300);
  assert.equal(left(3, 4), 20);
  assert.equal(left(100, 40), 500); // a window that lasted long tends to last longer
  assert.equal(ticksLeft({ since: 0, length: 40, perTick: null, floorMinutes: 2, lindy: 0.5 }), 0);
});

test('turnBook records the length of a finished window', () => {
  const book = turnBook(null, 1, 3);
  assert.deepEqual(book, { aug: 1, minutes: 0, lengths: [] });
  assert.equal(turnBook({ ...book, minutes: 12 }, 1, 3).minutes, 12);
  assert.deepEqual(turnBook({ aug: 1, minutes: 12, lengths: [5, 6, 7], perTick: 6 }, 2, 3), { aug: 2, minutes: 0, lengths: [6, 7, 12], perTick: 6 });
  assert.deepEqual(turnBook({ aug: 1, minutes: 0, lengths: [5] }, 2, 3).lengths, [5]);
});

test('idleCash is the lowest cash of the span, 0 until the span is covered', () => {
  const samples = [{ minute: 0, cash: 50 }, { minute: 3, cash: 20 }, { minute: 6, cash: 40 }];
  assert.equal(idleCash(samples, 6, 5), 20);
  assert.equal(idleCash(samples, 6, 2), 40);
  assert.equal(idleCash(samples.slice(1), 6, 5), 0);
  assert.equal(idleCash([], 6, 5), 0);
});

test('keepSamples drops samples older than two spans', () => {
  const kept = keepSamples([{ minute: 0, cash: 1 }, { minute: 8, cash: 2 }], { minute: 12, cash: 3 }, 5);
  assert.deepEqual(kept.map((s) => s.minute), [8, 12]);
});

test('stance sells before installs and invests only in the allowed install states', () => {
  const base = { flag: '', install: 'hold', tix: true, fast: true, investStates: ['hold'] };
  assert.equal(stance({ ...base, flag: 'sell' }).sell, true);
  assert.equal(stance({ ...base, install: 'pending' }).sell, true);
  assert.deepEqual(stance({ ...base, tix: false }), { sell: false, invest: false, why: 'no TIX API access' });
  assert.equal(stance({ ...base, install: 'collect' }).invest, false);
  assert.match(stance({ ...base, install: '' }).why, /buying/);
  assert.equal(stance(base).invest, true);
  assert.match(stance({ ...base, fast: false }).why, /throttled/);
  assert.equal(stance({ ...base, fast: false, flag: 'sell' }).sell, true);
});

test('dataWorth buys 4S data only while investing and for a small share of the cash', () => {
  const base = { invest: true, cash: 1000, cost: 100, fast: true, fastShare: 0.25, slowShare: 0.01 };
  assert.equal(dataWorth(base), true);
  assert.equal(dataWorth({ ...base, invest: false }), false);
  assert.equal(dataWorth({ ...base, fast: false }), false);
  assert.equal(dataWorth({ ...base, fast: false, cash: 10000 }), true);
});

test('blocker explains why nothing is bought', () => {
  assert.equal(blocker({ best: null, ticks: 3, needed: { have: 4, need: 20 }, warm: false }), 'estimates warm up: 4/20 ticks');
  assert.equal(blocker({ best: null, ticks: 3, needed: { have: 20, need: 20 }, warm: true }), 'no stock with a clear forecast');
  assert.equal(blocker({ best: { sym: 'FLCM', gain: 0.006, cost: 0.011 }, ticks: 3, needed: {}, warm: true }), 'best FLCM gains 0.6 % in 3.0 ticks, spread costs 1.1 %');
});

test('cardRows shows mode, reason, invested share, pace and profit', () => {
  const rows = cardRows({ mode: '4S data', why: 'x', value: 25, cash: 75, perTick: 6.5, ticks: 2, pnl: { aug: 1, node: -2 }, top: [['A', 'long']], fmt: String });
  assert.deepEqual(rows, [
    ['mode', '4S data'],
    ['why', 'x'],
    ['invested', '25 (25.0 % of money)'],
    ['market', 'tick every 390 game s, 2.0 ticks left in window'],
    ['P&L window', '1'],
    ['P&L BitNode', '-2 (incl. 4S data)'],
    ['A', 'long'],
  ]);
});
