import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fit, generic, group, meter, note, size, slice, stat, tracked, want } from './dashblocks.js';

test('meter keeps its part between 0 and 1', () => {
  assert.deepEqual(meter('a', 0.5, 'x'), { kind: 'meter', label: 'a', part: 0.5, text: 'x' });
  assert.equal(meter('a', 7, 'x').part, 1);
  assert.equal(meter('a', -1, 'x').part, 0);
  assert.equal(meter('a', NaN, 'x').part, 0);
  assert.equal(meter('a', 0.2, 'x', { tone: 'warn' }).tone, 'warn');
});

test('generic turns any row into the visual that suits its value', () => {
  assert.deepEqual(generic('servers', 5), { kind: 'stat', label: 'servers', value: '5' });
  assert.deepEqual(generic('respect', 193730), { kind: 'stat', label: 'respect', value: '194k' });
  assert.deepEqual(generic('game speed', 'x100'), { kind: 'stat', label: 'game speed', value: 'x100' });
  assert.deepEqual(generic('members', '6/12'), { kind: 'meter', label: 'members', part: 0.5, text: '6/12' });
  assert.deepEqual(generic('stocks.js', 'no RAM'), { kind: 'note', label: 'stocks.js', text: 'no RAM', tone: 'bad' });
  assert.deepEqual(generic('last', 'a long sentence without a number'), { kind: 'note', label: 'last', text: 'a long sentence without a number', tone: null });
  assert.deepEqual(generic('state', 'needs 100 in every combat stat to join'), { kind: 'note', text: 'needs 100 in every combat stat to join', tone: 'warn' });
  assert.equal(generic('odd', null).kind, 'stat');
  assert.equal(generic('odd', { a: 1 }).kind, 'note');
});

test('group bundles neighbouring stats and slices into blocks', () => {
  const items = [stat('a', 1), stat('b', 2), note('n'), slice('x', 3), slice('y', 1), stat('c', 3)];
  assert.deepEqual(group(items, 4), [
    { kind: 'stats', items: [stat('a', 1), stat('b', 2)] },
    note('n'),
    { kind: 'split', items: [slice('x', 3), slice('y', 1)] },
    { kind: 'legend', index: 0, label: 'x', value: 3 },
    { kind: 'legend', index: 1, label: 'y', value: 1 },
    { kind: 'stats', items: [stat('c', 3)] },
  ]);
});

test('group spreads many stats evenly over several rows', () => {
  const five = group([1, 2, 3, 4, 5].map((n) => stat(`s${n}`, n)), 4);
  assert.deepEqual(five.map((block) => block.items.length), [3, 2]);
  assert.deepEqual(group([], 4), []);
});

test('group passes the tone and tip of a slice on to its legend', () => {
  const [, legend] = group([slice('faction X (refused)', 2, { tone: 'warn', tip: 'why' })], 4);
  assert.deepEqual(legend, { kind: 'legend', index: 0, label: 'faction X (refused)', value: 2, tone: 'warn', tip: 'why' });
});

test('size, want and fit count the rows a tile needs and cut what does not fit', () => {
  const blocks = [{ kind: 'stats', items: [] }, meter('a', 1, ''), meter('b', 1, ''), note('n')];
  assert.equal(size(blocks[0]), 2);
  assert.equal(size(blocks[1]), 1);
  assert.equal(want(blocks), 6);
  assert.deepEqual(fit(blocks, 5), { blocks, hidden: 0 });
  assert.deepEqual(fit(blocks, 3), { blocks: blocks.slice(0, 2), hidden: 2 });
  assert.deepEqual(fit(blocks, 1), { blocks: [], hidden: 4 });
});

test('tracked lists the numbers that get a sparkline', () => {
  const views = [
    { name: 'gang', blocks: [{ kind: 'stats', items: [stat('respect', '194k', { track: 193730 }), stat('wanted', '2 %')] }, note('n')] },
    { name: 'corp', blocks: [{ kind: 'stats', items: [stat('profit/s', '3m', { track: 3e6 }), stat('odd', '?', { track: null })] }] },
  ];
  assert.deepEqual(tracked(views), [['gang/respect', 193730], ['corp/profit/s', 3e6]]);
});

test('a long note takes two rows so that it can wrap instead of being cut', () => {
  assert.equal(size(note('install ahead: sold everything for the install', { label: 'why' })), 2);
  assert.equal(size(note('needs 100 in every combat stat to join')), 2);
  assert.equal(size(note('held for Daedalus rep', { label: 'install' })), 1);
});
