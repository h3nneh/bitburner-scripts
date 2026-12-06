import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backdrop, bitverseMove, buttonWith, enter, field, fill, write, lastLines, portal, wayOut, linesAfter, menuItem, propsOf, shown, submit } from './ui.js';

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

test('enter sends a command however the page stands: opens the terminal, types, then sends', () => {
  const sent = [];
  const clicks = [];
  const input = { __reactProps$x: { value: '', onChange: (event) => { input.__reactProps$x.value = event.target.value; }, onKeyDown: () => sent.push(input.__reactProps$x.value) } };
  const menu = element('Terminal', { click: () => clicks.push('Terminal') });
  const away = fakePage({ '.MuiListItemButton-root': [menu] });
  assert.equal(enter(away, 'run main.js'), false); // another page shows: go to the terminal
  assert.deepEqual(clicks, ['Terminal']);
  const there = fakePage({ '.MuiListItemButton-root': [menu], '#terminal-input': input });
  assert.equal(enter(there, 'run main.js'), false); // typed, not yet drawn
  assert.deepEqual(sent, []);
  assert.equal(enter(there, 'run main.js'), true);
  assert.deepEqual(sent, ['run main.js']);
  assert.deepEqual(clicks, ['Terminal']);
  assert.equal(enter(fakePage({}), 'run main.js'), false); // no side bar either: wait
});

test('wayOut is the button that leaves a page without a side bar: a finished or stuck infiltration, focused work', () => {
  const menu = element('Terminal');
  const buttons = (...texts) => texts.map((text) => element(text));
  assert.equal(wayOut(fakePage({ '.MuiListItemButton-root': [menu], button: buttons('Cancel') })), undefined); // nothing to leave
  assert.equal(wayOut(fakePage({ button: buttons('Trade for 14.500k reputation', 'Sell for $8.273b', 'Quit') })).textContent, 'Sell for $8.273b');
  assert.equal(wayOut(fakePage({ button: buttons('Cancel Infiltration') })).textContent, 'Cancel Infiltration');
  assert.equal(wayOut(fakePage({ button: buttons('Start', 'Cancel') })).textContent, 'Cancel');
  assert.equal(wayOut(fakePage({ button: buttons('Stop Faction work', 'Do something else simultaneously') })).textContent, 'Do something else simultaneously');
  assert.equal(wayOut(fakePage({ button: buttons('Focus') })), undefined);
});

test('portal finds a BitNode on the BitVerse page, drawn as art or as a plain button', () => {
  const art = (label) => ({ textContent: 'O', getAttribute: (name) => (name === 'aria-label' ? label : null) });
  const plain = (text) => ({ textContent: text, getAttribute: () => null });
  const doc = fakePage({ button: [art('BitNode-1: Source Genesis'), art('BitNode-12: The Recursion'), plain('BitNode-4: The Singularity')] });
  assert.equal(portal(doc, 12).getAttribute('aria-label'), 'BitNode-12: The Recursion');
  assert.equal(portal(doc, 1).getAttribute('aria-label'), 'BitNode-1: Source Genesis'); // not BitNode-12
  assert.equal(portal(doc, 4).textContent, 'BitNode-4: The Singularity');
  assert.equal(portal(doc, 9), undefined);
});

test('bitverseMove does what remains once every script is stopped: BitNode, enter, start command', () => {
  const pressed = [];
  const button = (text, label = null) => ({ textContent: text, disabled: false, getAttribute: () => label, __reactProps$x: { onClick: () => pressed.push(label ?? text) } });
  const intro = fakePage({ button: [] });
  assert.equal(bitverseMove(intro, 12, 'run boot.js'), false); // the intro still runs: nothing to do yet
  const verse = fakePage({ button: [button('O', 'BitNode-1: Source Genesis'), button('O', 'BitNode-12: The Recursion')] });
  assert.equal(bitverseMove(verse, 12, 'run boot.js'), false);
  assert.deepEqual(pressed, ['BitNode-12: The Recursion']);
  const asked = fakePage({ button: [button('O', 'BitNode-12: The Recursion'), button('Add'), button('Enter BN12.45')] });
  assert.equal(bitverseMove(asked, 12, 'run boot.js'), false);
  assert.deepEqual(pressed.at(-1), 'Enter BN12.45');
  const sent = [];
  const input = { __reactProps$x: { value: 'run boot.js', onChange: () => {}, onKeyDown: () => sent.push('enter') } };
  assert.equal(bitverseMove(fakePage({ button: [], '#terminal-input': input }), 12, 'run boot.js'), true); // the new BitNode: start the suite
  assert.deepEqual(sent, ['enter']);
});

test('field finds an input by its placeholder and write fills it through its own handler', () => {
  const typed = [];
  const input = { getAttribute: (name) => (name === 'placeholder' ? 'Donation amount' : null), __reactProps$x: { onChange: (event) => typed.push(event.target.value) } };
  const doc = fakePage({ input: [{ getAttribute: () => null }, input] });
  assert.equal(field(doc, 'Donation amount'), input);
  assert.equal(field(doc, 'Something else'), undefined);
  assert.equal(write(input, '5000000'), true);
  assert.deepEqual(typed, ['5000000']);
  assert.equal(write({}, '1'), false);
});

test('backdrop is the dimmed background of an open dialog that closes it on a click', () => {
  const closing = { __reactProps$x: { onClick: () => {} } };
  assert.equal(backdrop(fakePage({ '.MuiBackdrop-root': [{ __reactProps$x: {} }, closing] })), closing);
  assert.equal(backdrop(fakePage({})), undefined);
});
