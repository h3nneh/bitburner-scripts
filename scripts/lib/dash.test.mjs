import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amount, cards, coverBox, covers, fraction, record, sample, short, span, stretch, tailBox, tidy, tone, trend } from './dash.js';

test('cards orders known modules first, marks stale ones and skips broken files', () => {
  const files = {
    'status/zeta.txt': JSON.stringify({ at: 9000, rows: [['a', 1]] }),
    'status/hack.txt': JSON.stringify({ at: 1000, rows: [['b', 2]] }),
    'status/main.txt': JSON.stringify({ at: 9500, rows: [] }),
    'status/broken.txt': 'nope',
  };
  const list = cards(files, 10000, 5000);
  assert.deepEqual(list.map((c) => c.name), ['main', 'hack', 'zeta']);
  assert.deepEqual(cards({ 'status/go.txt': files['status/main.txt'], 'status/work.txt': files['status/main.txt'], 'status/stocks.txt': files['status/main.txt'] }, 10000, 5000).map((c) => c.name), ['stocks', 'work', 'go']);
  assert.deepEqual(list[1], { name: 'hack', age: 9, stale: true, rows: [['b', 2]] });
  assert.equal(list[2].stale, false);
});

test('short formats numbers with three significant digits', () => {
  assert.equal(short(999), '999');
  assert.equal(short(1500), '1.5k');
  assert.equal(short(193730), '194k');
  assert.equal(short(2.5e6), '2.5m');
  assert.equal(short(3e9), '3b');
  assert.equal(short(245.43e12), '245t');
  assert.equal(short(5e15), '5q');
  assert.equal(short(-1500), '-1.5k');
  assert.equal(short(999950), '1m');
  assert.equal(short(5.316), '5.32');
  assert.equal(short(0.5), '0.5');
  assert.equal(short(0), '0');
});

test('amount reads numbers with a unit and tidy shortens what is a number', () => {
  assert.equal(amount('4.452b'), 4.452e9);
  assert.equal(amount('-14.797k'), -14797);
  assert.equal(amount('40 m'), 40e6);
  assert.equal(amount(12), 12);
  assert.equal(amount('megacorp'), null);
  assert.equal(amount('12/12'), null);
  assert.equal(tidy(193730), '194k');
  assert.equal(tidy('104.857k'), '105k');
  assert.equal(tidy('x100'), 'x100');
  assert.equal(tidy('12/12'), '12/12');
  assert.equal(tidy(null), '');
});

test('span shows game minutes as minutes or hours', () => {
  assert.equal(span(0), '0 min');
  assert.equal(span(59.6), '60 min');
  assert.equal(span(90), '1.5 h');
  assert.equal(span(1036.8), '17.3 h');
  assert.equal(span(null), '-');
});

test('record appends one sample per series and keeps the others', () => {
  const before = { a: [1, 2], b: [9] };
  const after = record(before, [['a', 3], ['c', 7]], 2);
  assert.deepEqual(after, { a: [2, 3], b: [9], c: [7] });
  assert.deepEqual(before, { a: [1, 2], b: [9] });
});

test('fraction reads the share that a status value expresses', () => {
  assert.equal(fraction('93/93'), 1);
  assert.equal(fraction('3984445/9288136 busy'), 3984445 / 9288136);
  assert.equal(fraction('55 % money, +0.02 sec'), 0.55);
  assert.equal(fraction('24.6 % (at war)'), 24.6 / 100);
  assert.equal(fraction('25k of 400k rep'), 0.0625);
  assert.equal(fraction('300 rep, 100 missing'), 0.75);
  assert.equal(fraction('0 + 81 of 162'), 0.5);
  assert.equal(fraction('250 % of plan'), 1);
  assert.equal(fraction('0/0'), null);
  assert.equal(fraction('running'), null);
  assert.equal(fraction('0:3 · +0.0 % faster'), null);
  assert.equal(fraction(42), null);
});

test('tone classifies status words', () => {
  assert.equal(tone('running'), 'good');
  assert.equal(tone('ok'), 'good');
  assert.equal(tone('yes'), 'good');
  assert.equal(tone('waits for 512 GB home RAM'), 'warn');
  assert.equal(tone('no: earning Daedalus reputation'), 'warn');
  assert.equal(tone('faction NiteSec (refused)'), 'warn');
  assert.equal(tone('no RAM'), 'bad');
  assert.equal(tone('missing'), 'bad');
  assert.equal(tone('megacorp'), null);
  assert.equal(tone(12), null);
});

test('tailBox keeps the margins of the game window and a minimum size', () => {
  const margin = { left: 200, top: 0, right: 300, bottom: 50 };
  assert.deepEqual(tailBox([1500, 800], margin, [600, 400]), { x: 200, y: 0, width: 1000, height: 750 });
  assert.deepEqual(tailBox([700, 300], margin, [600, 400]), { x: 200, y: 0, width: 600, height: 400 });
});

test('sample keeps the newest values and trend draws them as a polyline', () => {
  assert.deepEqual(sample([1, 2, 3], 4, 3), [2, 3, 4]);
  assert.deepEqual(sample([], 4, 3), [4]);
  assert.equal(trend([0, 5, 10], 20, 10), '0,10 10,5 20,0');
  assert.equal(trend([3, 3], 20, 10), '0,5 20,5');
  assert.equal(trend([3], 20, 10), '');
});

test('covers hides the page of the game only while the infiltration bot is at work', () => {
  const card = (rows, stale = false) => ({ name: 'infil', stale, rows });
  assert.equal(covers([card([['target', 'ECorp, 37 floors']])]), true);
  assert.equal(covers([card([['target', 'none']])]), false);
  assert.equal(covers([card([['target', 'ECorp, 37 floors']], true)]), false);
  assert.equal(covers([{ name: 'hack', stale: false, rows: [['target', 'n00dles']] }]), false);
});

test('coverBox fills the game window beside the overview panel', () => {
  assert.deepEqual(coverBox([2560, 1297], 218, [600, 400]), { x: 0, y: 0, width: 2342, height: 1297 });
  assert.deepEqual(coverBox([700, 300], 218, [600, 400]), { x: 0, y: 0, width: 600, height: 400 });
});

test('stretch gives the row that makes the overview panel as tall as the window', () => {
  assert.equal(stretch({ windowHeight: 1297, panelHeight: 479, rowHeight: 0 }), 818);
  assert.equal(stretch({ windowHeight: 1297, panelHeight: 1297, rowHeight: 818 }), 818);
  assert.equal(stretch({ windowHeight: 400, panelHeight: 479, rowHeight: 0 }), 0);
});
