import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROW, columnsOf, tile } from './dashdraw.js';
import { meter, note, slice, stat } from './dashblocks.js';

// A stand-in for React: elements are plain objects.
globalThis.React = { createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat().filter((child) => child !== null && child !== undefined) }) };

const theme = { primary: 'P', primarylight: 'PL', primarydark: 'PD', secondary: 'S', success: 'OK', warning: 'W', error: 'E', info: 'I', well: 'WELL', welllight: 'WL', money: 'M', hack: 'H', cha: 'C', int: 'N', hp: 'HP', combat: 'CB' };
const all = (node) => (typeof node !== 'object' ? [node] : [node, ...node.children.flatMap(all)]);
const texts = (node) => all(node).filter((part) => typeof part !== 'object').map(String);
const styled = (node, test) => all(node).filter((part) => typeof part === 'object' && test(part.props.style ?? {}));
const view = (blocks, more = {}) => ({ name: 'demo', age: 3, stale: false, blocks, ...more });

test('tile shows its name and only the blocks that fit, with the number of hidden ones', () => {
  const blocks = [meter('a', 0.5, 'half'), meter('b', 1, 'full'), note('later')];
  const whole = tile(theme, view(blocks), 4, {});
  assert.deepEqual(texts(whole), ['demo', '', 'a', 'half', 'b', 'full', 'later']);
  const cut = tile(theme, view(blocks), 2, {});
  assert.deepEqual(texts(cut), ['demo', '+2', 'a', 'half']);
  assert.equal(cut.props.style.flex, `2 1 ${2 * ROW + 6}px`);
});

test('tile marks a module that stopped reporting', () => {
  const stale = tile(theme, view([note('x')], { stale: true, age: 300 }), 3, {});
  assert.ok(texts(stale).includes('300s'));
  assert.ok(stale.props.style.border.includes('E'));
});

test('meter fills its bar by its part and colours it by its tone', () => {
  const made = tile(theme, view([meter('a', 0.25, 't', { tone: 'warn', extra: 0.5 })]), 3, {});
  const fills = styled(made, (style) => style.position === 'absolute');
  assert.deepEqual(fills.map((fill) => [fill.props.style.width, fill.props.style.background]), [['75%', 'W'], ['25%', 'W']]);
});

test('split draws one cell per head for small counts and proportional slices otherwise', () => {
  const cells = tile(theme, view([{ kind: 'split', items: [slice('x', 3), slice('y', 1)] }]), 3, {});
  assert.deepEqual(styled(cells, (style) => style.height === 10).map((cell) => cell.props.style.background), ['I', 'I', 'I', 'M']);
  const wide = tile(theme, view([{ kind: 'split', items: [slice('x', 300), slice('y', 100)] }]), 3, {});
  assert.deepEqual(styled(wide, (style) => style.height === 10).map((cell) => cell.props.style.flex), ['300 1 0', '100 1 0']);
});

test('legend names a slice in its colour and warns in the tone of the slice', () => {
  const made = tile(theme, view([{ kind: 'legend', index: 1, label: 'faction X (refused)', value: 2, tone: 'warn', tip: 'why' }]), 3, {});
  assert.deepEqual(texts(made).slice(2), ['faction X (refused)', '2']);
  assert.equal(styled(made, (style) => style.width === 8)[0].props.style.background, 'M');
  assert.equal(styled(made, (style) => style.color === 'W').length, 1);
});

test('stats draw a sparkline only for a tracked number with a history', () => {
  const blocks = [{ kind: 'stats', items: [stat('respect', 5, { track: 5 }), stat('plain', 1)] }];
  const lines = (node) => all(node).filter((part) => part.type === 'polyline');
  assert.equal(lines(tile(theme, view(blocks), 3, { 'demo/respect': [1, 2, 3] })).length, 1);
  assert.equal(lines(tile(theme, view(blocks), 3, { 'demo/respect': [1] })).length, 0);
  assert.equal(lines(tile(theme, view(blocks), 3, {})).length, 0);
});

test('columnsOf draws the tiles in the packed order', () => {
  const views = [view([note('one')], { name: 'a' }), view([note('two')], { name: 'b' }), view([note('three')], { name: 'c' })];
  const made = columnsOf(theme, views, [[{ name: 'a', rows: 2 }, { name: 'b', rows: 2 }], [{ name: 'c', rows: 2 }]], {});
  assert.equal(made.children.length, 2);
  assert.deepEqual(made.children.map((column) => texts(column).filter((text) => text !== '')), [['a', 'one', 'b', 'two'], ['c', 'three']]);
});

test('a long note wraps over its two rows', () => {
  const made = tile(theme, view([note('install ahead: sold everything for the install', { label: 'why' })]), 3, {});
  assert.equal(styled(made, (style) => style.WebkitLineClamp === 2).length, 1);
  assert.equal(styled(tile(theme, view([note('short', { label: 'why' })]), 3, {}), (style) => style.WebkitLineClamp === 2).length, 0);
});
