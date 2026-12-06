import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cards, clip, short, brief, fraction, layout, sample, tailBox, tone, trend } from './dash.js';

test('cards orders known modules first, marks stale ones and skips broken files', () => {
  const files = {
    'status/zeta.txt': JSON.stringify({ at: 9000, rows: [['a', 1]] }),
    'status/hack.txt': JSON.stringify({ at: 1000, rows: [['b', 2]] }),
    'status/main.txt': JSON.stringify({ at: 9500, rows: [] }),
    'status/broken.txt': 'nope',
  };
  const list = cards(files, 10000, 5000);
  assert.deepEqual(list.map((c) => c.name), ['main', 'hack', 'zeta']);
  assert.deepEqual(list[1], { name: 'hack', age: 9, stale: true, rows: [['b', 2]] });
  assert.equal(list[2].stale, false);
});

test('short formats numbers compactly', () => {
  assert.equal(short(999), '999');
  assert.equal(short(1500), '1.50k');
  assert.equal(short(2.5e6), '2.50m');
  assert.equal(short(3e9), '3.00b');
  assert.equal(short(4e12), '4.00t');
  assert.equal(short(5e15), '5.00q');
  assert.equal(short(-1500), '-1.50k');
  assert.equal(short(0.5), '0.5');
});

test('clip shortens long cards and says how much is hidden', () => {
  const rows = Array.from({ length: 12 }, (_, i) => [`row ${i}`, i]);
  assert.deepEqual(clip(rows.slice(0, 3), 8), rows.slice(0, 3));
  assert.deepEqual(clip(rows, 8), [...rows.slice(0, 7), ['…', '5 more']]);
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

test('brief shortens long lists and leaves short values alone', () => {
  assert.equal(brief('a, b', 3), 'a, b');
  assert.equal(brief('alpha, beta, gamma, delta, epsilon', 2), 'alpha, beta +3');
  assert.equal(brief(7, 2), '7');
});

test('layout fits columns and rows per card to the window', () => {
  assert.deepEqual(layout({ width: 1000, height: 600, count: 8, cardWidth: 250, rowHeight: 20, reserved: 100, extra: 20 }), { columns: 4, maxRows: 10 });
  assert.deepEqual(layout({ width: 500, height: 600, count: 8, cardWidth: 250, rowHeight: 20, reserved: 100, extra: 20 }), { columns: 2, maxRows: 4 });
  assert.deepEqual(layout({ width: 100, height: 100, count: 20, cardWidth: 250, rowHeight: 20, reserved: 100, extra: 20 }), { columns: 1, maxRows: 3 });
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
