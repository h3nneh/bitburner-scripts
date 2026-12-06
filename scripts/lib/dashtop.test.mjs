import assert from 'node:assert/strict';
import { test } from 'node:test';
import { path, race, scripts, troubles } from './dashtop.js';

test('scripts turns the rows of main into state dots', () => {
  const dots = scripts([['manager.js', 'running'], ['act/augs.js', 'ok'], ['corp.js', 'needs SF3'], ['stocks.js', 'no RAM'], ['act/odd.js', 'something else'], 'broken']);
  assert.deepEqual(dots, [
    { label: 'manager', text: 'running', tone: 'good', daemon: true },
    { label: 'augs', text: 'ok', tone: 'good', daemon: false },
    { label: 'corp', text: 'needs SF3', tone: 'warn', daemon: true },
    { label: 'stocks', text: 'no RAM', tone: 'bad', daemon: true },
    { label: 'odd', text: 'something else', tone: 'warn', daemon: false },
  ]);
});

test('troubles spells out only what is not fine: scripts first, then silent modules', () => {
  const dots = scripts([['manager.js', 'running'], ['corp.js', 'needs SF3'], ['stocks.js', 'no RAM']]);
  const cards = [{ name: 'hack', age: 3, stale: false }, { name: 'go', age: 300, stale: true }];
  assert.deepEqual(troubles(dots, cards), [{ text: 'stocks no RAM', tone: 'bad' }, { text: 'corp needs SF3', tone: 'warn' }, { text: 'go silent 300s', tone: 'bad' }]);
  assert.deepEqual(troubles(scripts([['manager.js', 'running']]), []), []);
});

test('race puts this run next to the newest finished ones on one scale', () => {
  const runs = [
    { node: 12, level: 3, gameHours: 10, realMinutes: 9, marks: { gang: 5 } },
    { node: 12, level: 4, gameHours: 40, realMinutes: 30 },
    { node: 12, level: 5, gameHours: 20, realMinutes: 17, marks: { gang: 15, pill: 20 } },
  ];
  const made = race({ runs, now: { label: '12.6', hours: 5, marks: { daedalus: 4 } }, limit: 3 });
  assert.deepEqual(made.names, ['daedalus', 'gang', 'pill']);
  assert.deepEqual(race({ runs, now: { label: '12.6', hours: 5, marks: { pill: 4 } }, limit: 3 }).names, ['gang', 'pill']);
  assert.equal(made.best, 10);
  assert.deepEqual(made.lanes.map((lane) => [lane.label, lane.hours, lane.part, lane.current, lane.best]), [
    ['12.6', 5, 0.125, true, false],
    ['12.5', 20, 0.5, false, false],
    ['12.4', 40, 1, false, false],
  ]);
  assert.deepEqual(made.lanes[0].ticks, [{ name: 'daedalus', hour: 4, part: 0.1, index: 0 }]);
  assert.deepEqual(made.lanes[1].ticks, [{ name: 'gang', hour: 15, part: 0.375, index: 1 }, { name: 'pill', hour: 20, part: 0.5, index: 2 }]);
  assert.equal(made.lanes[1].real, 17);
});

test('race works without finished runs and with a broken log', () => {
  const alone = race({ runs: null, now: { label: '12.1', hours: 2, marks: undefined }, limit: 4 });
  assert.deepEqual(alone, { lanes: [{ label: '12.1', hours: 2, part: 1, ticks: [], current: true, best: false }], names: [], best: null });
  assert.equal(race({ runs: [{ node: 1 }, 'x'], now: { label: '1.1', hours: 0, marks: {} }, limit: 4 }).lanes.length, 1);
  assert.equal(race({ runs: [{ node: 1, level: 1, gameHours: 3, realMinutes: 2 }], now: { label: '1.2', hours: 1, marks: {} }, limit: 4 }).lanes[1].best, true);
});

test('path shows the three steps to the end of the BitNode', () => {
  const start = path({ pill: false, joined: false, level: 1250, need: null, money: 5e10, augs: 12, work: null, marks: {} });
  assert.deepEqual(start, [
    { label: 'Daedalus', done: false, part: 0.5, detail: 'hack 1250/2500' },
    { label: 'The Red Pill', done: false, part: 0, detail: '' },
    { label: 'w0r1d_d43m0n', done: false, part: 0, detail: 'hack 1250' },
  ]);
  assert.equal(path({ pill: false, joined: false, level: 1250, need: null, money: 5e10, augs: 12, work: null, marks: {}, etas: { join: 90 } })[0].detail, 'hack 1250/2500 · 1.5 h');
  assert.equal(path({ pill: false, joined: false, level: 263, need: null, money: 1e9, augs: 43, work: null, marks: {}, etas: { join: 9e12 } })[0].detail, 'hack 263/2500'); // a pace far off is no forecast
  assert.deepEqual(path({ pill: false, joined: false, level: 2600, need: null, money: 2.5e10, augs: 12, work: null, marks: {} })[0], { label: 'Daedalus', done: false, part: 0.25, detail: '$25b/100b' });
  assert.equal(path({ pill: false, joined: false, level: 2600, need: null, money: 2e11, augs: 28, work: null, marks: {} })[0].detail, '28 augs');
  const joined = path({ pill: false, joined: true, level: 3000, need: null, money: 1e12, augs: 40, work: [['Daedalus', '500000 rep, 1500000 missing']], marks: { daedalus: 19.2 } });
  assert.deepEqual(joined[0], { label: 'Daedalus', done: true, part: 1, detail: '19.2 h' });
  assert.deepEqual(joined[1], { label: 'The Red Pill', done: false, part: 0.25, detail: '500k/2m rep' });
  assert.equal(path({ pill: false, joined: true, level: 3000, need: null, money: 1e12, augs: 40, work: [['Daedalus', '500000 rep, 1500000 missing']], marks: {}, etas: { pill: 30 } })[1].detail, '500k/2m rep · 30 min');
  assert.equal(path({ pill: false, joined: true, level: 1, need: null, money: 0, augs: 0, work: ['odd', null, ['Daedalus', '1 rep, 3 missing']], marks: {} })[1].part, 0.25);
  const ready = path({ pill: false, joined: true, level: 3000, need: null, money: 1e12, augs: 40, work: [['player', 'x']], marks: {} });
  assert.deepEqual(ready[1], { label: 'The Red Pill', done: false, part: 1, detail: 'buy + install' });
  const last = path({ pill: true, joined: true, level: 3000, need: 6000, money: 1e12, augs: 41, work: null, marks: { pill: 21.9 } });
  assert.deepEqual(last.map((step) => step.done), [true, true, false]);
  assert.deepEqual(last[1].detail, '21.9 h');
  assert.deepEqual(last[2], { label: 'w0r1d_d43m0n', done: false, part: 0.5, detail: '3000/6000' });
  assert.equal(path({ pill: true, joined: true, level: 7000, need: 6000, money: 0, augs: 41, work: null, marks: {} })[2].done, true);
});
