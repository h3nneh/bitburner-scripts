import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIONS, LOCK, afterRun, backdoorDone, backdoorLine, free, onArrival, stepsFor } from './hands.js';
import { cityLetter, place, press, rowButton } from './ui.js';

// A small stand-in for the page: nodes with a tag, text, children and handlers.
const node = (tag, text = '', children = [], more = {}) => {
  const made = { tag, own: text, children, parentElement: null, ...more };
  children.forEach((child) => { child.parentElement = made; });
  Object.defineProperty(made, 'textContent', { get: () => made.own + made.children.map((c) => c.textContent).join('') });
  const below = () => made.children.flatMap((c) => [c, ...c.querySelectorAll('*')]);
  made.querySelectorAll = (query) => below().filter((n) => query === '*' || query.split(',').map((q) => q.trim()).includes(n.tag));
  made.getAttribute = (name) => made.attrs?.[name] ?? null;
  return made;
};
const clicks = [];
const button = (text, more = {}) => node('button', text, [], { __reactProps$a: { onClick: (event) => clicks.push([text, event.isTrusted]) }, ...more });

test('stepsFor lists what a player would click for each action', () => {
  assert.deepEqual(stepsFor('join', ['NiteSec']), [['menu', 'Factions'], ['row', 'NiteSec', 'Join!']]);
  assert.deepEqual(stepsFor('work', ['NiteSec']), [['menu', 'Factions'], ['row', 'NiteSec', 'Details'], ['either', 'Hacking Contracts', 'Field Work', 'Security Work'], ['maybe', 'Do something else simultaneously']]);
  assert.deepEqual(stepsFor('work', ['Tetrads', 'Field Work']).at(2), ['button', 'Field Work']);
  assert.deepEqual(stepsFor('buy', ['NiteSec', 'Neural-Retention Enhancement']), [['menu', 'Factions'], ['row', 'NiteSec', 'Augments'], ['row', 'Neural-Retention Enhancement', 'Buy'], ['maybe', 'Purchase']]);
  assert.deepEqual(stepsFor('install', []), [['menu', 'Augmentations'], ['button', 'Install Augmentations'], ['button', 'Confirm']]);
  assert.deepEqual(stepsFor('travel', ['Aevum'], 'Volhaven'), [['menu', 'Travel'], ['city', 'Aevum'], ['maybe', 'Travel']]);
  assert.deepEqual(stepsFor('travel', ['Aevum'], 'Aevum'), []); // already there
  assert.deepEqual(stepsFor('ram', [], 'Sector-12'), [['menu', 'City'], ['place', 'Alpha Enterprises'], ['button', "Upgrade 'home' RAM"]]);
  assert.deepEqual(stepsFor('ram', [], 'Volhaven').slice(0, 3), [['menu', 'Travel'], ['city', 'Sector-12'], ['maybe', 'Travel']]); // the vendor is in Sector-12
  assert.deepEqual(stepsFor('tor', [], 'Sector-12').at(-1), ['button', 'Purchase TOR router']);
  assert.equal(stepsFor('nothing', []), null);
  assert.ok(Object.keys(ACTIONS).length >= 7);
});

test('rowButton finds the button that belongs to a name, not the one of a longer name', () => {
  const row = (name) => node('div', '', [node('div', '', [button('Buy')]), node('p', name)]);
  const doc = node('body', '', [node('div', '', [row('Signal Processors - Gen II'), row('Signal Processors - Gen I')]), button('Buy')]);
  const found = rowButton(doc, 'Signal Processors - Gen I', 'Buy');
  assert.equal(found.parentElement.parentElement.textContent, 'BuySignal Processors - Gen I');
  assert.equal(rowButton(doc, 'Signal Processors - Gen III', 'Buy'), undefined);
  assert.equal(rowButton(doc, 'Signal Processors - Gen I', 'Sell'), undefined);
  const levels = node('body', '', [node('div', '', [button('Buy'), node('p', 'NeuroFlux Governor - Level 39')])]);
  assert.equal(rowButton(levels, 'NeuroFlux Governor', 'Buy').own, 'Buy');
});

test('press calls the handler as a real click would and leaves disabled buttons alone', () => {
  clicks.length = 0;
  assert.equal(press(button('Join!')), true);
  assert.deepEqual(clicks, [['Join!', true]]);
  assert.equal(press(button('Buy', { disabled: true })), false);
  assert.equal(press(node('span', 'x')), false);
  assert.equal(press(undefined), false);
});

test('place and cityLetter find the spots of the two maps', () => {
  const letter = (text) => node('span', text, [], { __reactProps$a: { onClick: () => {} } });
  const doc = node('body', '', [node('span', 'T', [], { attrs: { 'aria-label': 'Alpha Enterprises' } }), node('span', 'A'), letter('A'), letter('V'), button('Powerhouse Gym')]);
  assert.equal(place(doc, 'Alpha Enterprises').own, 'T');
  assert.equal(place(doc, 'Powerhouse Gym').own, 'Powerhouse Gym'); // the list of a city without the drawn map
  assert.equal(place(doc, 'Nowhere'), undefined);
  assert.equal(typeof cityLetter(doc, 'Aevum').__reactProps$a.onClick, 'function'); // the letter that can be clicked, not the current city
  assert.equal(cityLetter(doc, 'Ishima'), undefined);
});

test('backdoorLine is what a player types to reach a server and open its back door', () => {
  assert.equal(backdoorLine(['home', 'iron-gym', 'CSEC']), 'home; connect iron-gym; connect CSEC; backdoor');
  assert.equal(backdoorLine(['home']), 'home; backdoor');
  assert.equal(backdoorDone(['Connected to CSEC', "Backdoor on 'CSEC' successful!"], 'CSEC'), true);
  assert.equal(backdoorDone(['Connected to CSEC', '[||||----] '], 'CSEC'), false);
  assert.equal(backdoorDone(["Backdoor on 'iron-gym' successful!"], 'CSEC'), false);
});

test('free tells whether the page is nobody\'s: one script at a time clicks on it', () => {
  assert.equal(free(''), true);
  assert.equal(free('casino'), false);
  assert.equal(free('hands'), false);
});

test('the casino is entered on the city map of Aevum, after a trip when the player is elsewhere', () => {
  assert.deepEqual(stepsFor('casino', [], 'Aevum'), [['menu', 'City'], ['place', 'Iker Molina Casino']]);
  assert.deepEqual(stepsFor('casino', [], 'Sector-12'), [['menu', 'Travel'], ['city', 'Aevum'], ['maybe', 'Travel'], ['menu', 'City'], ['place', 'Iker Molina Casino']]);
});

test('a crime is started at the slums of whatever city, then left running in the background', () => {
  assert.deepEqual(stepsFor('crime', ['Shoplift'], 'Volhaven'), [['menu', 'City'], ['place', 'The Slums'], ['button', 'Shoplift'], ['maybe', 'Do something else simultaneously']]);
  assert.deepEqual(stepsFor('crime', [], 'Aevum')[2], ['button', 'Shoplift']);
});

test('visit goes to a location of a city, with a trip when the player is elsewhere', () => {
  assert.deepEqual(stepsFor('visit', ['Aevum', 'ECorp'], 'Aevum'), [['menu', 'City'], ['place', 'ECorp']]);
  assert.deepEqual(stepsFor('visit', ['Volhaven', 'OmniTek Incorporated'], 'Aevum'), [['menu', 'Travel'], ['city', 'Volhaven'], ['maybe', 'Travel'], ['menu', 'City'], ['place', 'OmniTek Incorporated']]);
});

test('faction work takes the first kind of work the faction offers unless one is named', () => {
  assert.deepEqual(stepsFor('work', ['NiteSec'], 'Aevum')[2], ['either', 'Hacking Contracts', 'Field Work', 'Security Work']);
  assert.deepEqual(stepsFor('work', ['Tetrads', 'Field Work'], 'Aevum')[2], ['button', 'Field Work']);
});

test('the gym and the university are in Sector-12: train a stat or take the leadership course', () => {
  assert.deepEqual(stepsFor('gym', ['Strength'], 'Sector-12'), [['menu', 'City'], ['place', 'Powerhouse Gym'], ['button', 'Train Strength'], ['maybe', 'Do something else simultaneously']]);
  assert.deepEqual(stepsFor('study', [], 'Aevum').slice(-3), [['place', 'Rothman University'], ['button', 'Take Leadership course'], ['maybe', 'Do something else simultaneously']]);
  assert.deepEqual(stepsFor('study', [], 'Aevum')[1], ['city', 'Sector-12']);
});

test('the page lock: a script that clicks waits for the running infiltration instead of clicking into it', () => {
  assert.equal(onArrival(LOCK.free), 'take');
  assert.equal(onArrival(LOCK.infil), 'ask'); // the infiltration bot plays: ask it for the page
  assert.equal(onArrival(LOCK.hands), 'busy');
  assert.equal(onArrival(LOCK.wanted), 'busy'); // somebody else already waits
  assert.equal(afterRun(LOCK.infil), LOCK.free); // nobody asked: the page is free again
  assert.equal(afterRun(LOCK.wanted), LOCK.hands); // hands the page to the script that asked
  assert.equal(afterRun(LOCK.hands), LOCK.hands); // taken meanwhile (the bot seemed gone): not ours to give away
  assert.equal(afterRun(LOCK.free), LOCK.free);
});

test('a donation: the faction\'s page, the amount into its box, the button, and the note that follows is closed', () => {
  assert.deepEqual(stepsFor('donate', ['Daedalus', 2500000000], 'Aevum'), [['menu', 'Factions'], ['row', 'Daedalus', 'Details'], ['field', 'Donation amount', '2500000000'], ['button', 'donate'], ['dismiss']]);
});
