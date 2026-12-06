import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hero, strip } from './dashhead.js';
import { race } from './dashtop.js';

// A stand-in for React: elements are plain objects.
globalThis.React = { createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat().filter((child) => child !== null && child !== undefined) }) };

const theme = { primary: 'P', primarylight: 'PL', primarydark: 'PD', secondary: 'S', success: 'OK', warning: 'W', error: 'E', info: 'I', well: 'WELL', welllight: 'WL', money: 'M', hack: 'H', cha: 'C', int: 'N', hp: 'HP', combat: 'CB', backgroundprimary: 'BG' };
const all = (node) => (typeof node !== 'object' ? [node] : [node, ...node.children.flatMap(all)]);
const texts = (node) => all(node).filter((part) => typeof part !== 'object').map(String);
const titled = (node) => all(node).filter((part) => typeof part === 'object' && part.props.title !== undefined);

const top = {
  node: 'BN12.6',
  speed: 100,
  minutes: 600,
  real: 4.2,
  install: 45,
  steps: [{ label: 'Daedalus', done: true, part: 1, detail: '4 h' }, { label: 'The Red Pill', done: false, part: 0.25, detail: '500k/2m rep' }, { label: 'w0r1d_d43m0n', done: false, part: 0, detail: 'hack 900' }],
  figures: [{ label: 'money', value: '$245t', line: [1, 2, 3] }, { label: 'augs', value: '12', line: [] }],
  race: race({ runs: [{ node: 12, level: 5, gameHours: 20, realMinutes: 17, marks: { gang: 15 } }], now: { label: '12.6', hours: 4, marks: {} }, limit: 5 }),
};

test('hero shows the BitNode, its game time, the steps and the runs', () => {
  const words = texts(hero(theme, top, 1000));
  ['BN12.6', '4 min real · x100', '10.0', 'game time', '45 min', 'Daedalus', 'The Red Pill', '500k/2m rep', 'w0r1d_d43m0n', '$245t', '12', '12.6', '12.5', '20.0', 'gang'].forEach((word) => assert.ok(words.includes(word), `${word} in ${words.join('|')}`));
});

test('hero marks the finished steps and fills the bar of the open ones', () => {
  const made = hero(theme, top, 1000);
  assert.ok(texts(made).includes('✓'));
  const bars = all(made).filter((part) => typeof part === 'object' && part.props.style?.position === 'absolute' && part.props.style.width === '25%');
  assert.equal(bars.length, 1);
});

test('hero measures the game time against the best finished run', () => {
  const filled = (made, part) => all(made).filter((piece) => typeof piece === 'object' && piece.props.style?.position === 'absolute' && piece.props.style.width === part);
  assert.equal(filled(hero(theme, top, 1000), '50%').length, 1);
  assert.equal(filled(hero(theme, top, 1000), '50%')[0].props.style.background, 'P');
  assert.equal(filled(hero(theme, { ...top, minutes: 1500 }, 1000), '100%').filter((piece) => piece.props.style.background === 'E').length, 1);
  assert.equal(filled(hero(theme, { ...top, race: { ...top.race, best: null } }, 1000), '50%').length, 0);
});

test('hero drops the runs when the window is narrow', () => {
  assert.ok(!texts(hero(theme, top, 700)).includes('12.5'));
  assert.ok(texts(hero(theme, top, 700)).includes('BN12.6'));
});

test('hero explains a run of a finished BitNode in its tooltip', () => {
  assert.ok(titled(hero(theme, top, 1000)).some((part) => part.props.title === 'BN12.5: 20.0 h game, 17 min real'));
  assert.ok(titled(hero(theme, top, 1000)).some((part) => part.props.title === 'gang after 15 h'));
});

test('strip shows one dot per script and spells out only the troubles', () => {
  const dots = [{ label: 'manager', text: 'running', tone: 'good', daemon: true }, { label: 'augs', text: 'ok', tone: 'good', daemon: false }, { label: 'stocks', text: 'no RAM', tone: 'bad', daemon: true }];
  const made = strip(theme, dots, [{ text: 'stocks no RAM', tone: 'bad' }]);
  assert.deepEqual(titled(made).map((part) => [part.props.title, part.props.style.background]), [['manager: running', 'OK'], ['augs: ok', 'OK'], ['stocks: no RAM', 'E']]);
  assert.deepEqual(texts(made), ['2/3 scripts ok', 'stocks no RAM']);
  assert.deepEqual(texts(strip(theme, dots.slice(0, 2), [])), ['2/2 scripts ok']);
});
