import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buttonWith, fill, lastLines, linesAfter, menuItem, propsOf, shown, submit } from './ui.js';

const element = (text, more = {}) => ({ textContent: text, ...more });
const fakePage = (found) => ({ querySelectorAll: (query) => found[query] ?? [], getElementById: (id) => found[`#${id}`] ?? null });

test('propsOf finds the handlers React keeps on an element', () => {
  const props = { onClick: () => 'clicked' };
  assert.equal(propsOf({ other: 1, __reactProps$abc: props }), props);
  assert.equal(propsOf({ other: 1 }), undefined);
  assert.equal(propsOf(null), undefined);
});

test('menuItem and buttonWith find by their exact or leading text', () => {
  const doc = fakePage({ '.MuiListItemButton-root': [element(' Terminal '), element('5Create Program')], button: [element('Install Augmentations'), element('Join!')] });
  assert.equal(menuItem(doc, 'Terminal').textContent, ' Terminal ');
  assert.equal(menuItem(doc, 'Create Program').textContent, '5Create Program'); // a badge precedes the name
  assert.equal(menuItem(doc, 'Factions'), undefined);
  assert.equal(buttonWith(doc, 'Install').textContent, 'Install Augmentations');
  assert.equal(buttonWith(doc, 'Leave'), undefined);
});

test('lastLines reads the end of the terminal and linesAfter what a command printed', () => {
  const doc = fakePage({ '#terminal li': ['a', '[home /]> hostname', 'home', '[home /]> buy -l', 'BruteSSH.exe - $0', 'FTPCrack.exe - $1.5m'].map((text) => element(text)) });
  assert.deepEqual(lastLines(doc, 2), ['BruteSSH.exe - $0', 'FTPCrack.exe - $1.5m']);
  assert.deepEqual(linesAfter(doc, 'buy -l'), ['BruteSSH.exe - $0', 'FTPCrack.exe - $1.5m']);
  assert.deepEqual(linesAfter(doc, 'hostname'), ['home', '[home /]> buy -l', 'BruteSSH.exe - $0', 'FTPCrack.exe - $1.5m']);
  assert.equal(linesAfter(doc, 'scan'), null); // the command is not on the terminal (yet)
});

test('fill and submit put a command into the terminal through its own handlers', () => {
  const calls = [];
  const input = { __reactProps$x: { value: '', onChange: (event) => calls.push(['change', event.target.value]), onKeyDown: (event) => calls.push(['key', event.key]) } };
  const doc = fakePage({ '#terminal-input': input });
  assert.equal(fill(doc, 'home'), true);
  assert.equal(submit(doc, 'home'), false); // the page has not drawn the text yet
  input.__reactProps$x.value = 'home';
  assert.equal(submit(doc, 'home'), true);
  assert.deepEqual(calls, [['change', 'home'], ['key', 'Enter']]);
  assert.equal(fill(fakePage({}), 'home'), false); // not on the terminal page
  assert.equal(submit(fakePage({}), 'home'), false);
});

test('shown waits turn by turn until something is found', async () => {
  const scope = { MessageChannel };
  let calls = 0;
  assert.equal(await shown(scope, () => (calls += 1) >= 3 && 'there'), 'there');
  assert.equal(await shown(scope, () => null, 5), null);
});
