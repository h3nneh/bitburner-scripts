import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cityFactionsWanted, due, gift, offersFrom, ownedFrom, playerTask, repNeeds } from './handplan.js';

const factions = [
  { name: 'CyberSec', joined: true, left: 2, favor: 0, rep: 5000 },
  { name: 'NiteSec', joined: false, left: null, favor: null, rep: null },
];
const lists = {
  CyberSec: [
    { name: 'BitWire', price: 10e6, rep: 3750, owned: false, buyable: true },
    { name: 'Synaptic Enhancement Implant', price: 7.5e6, rep: 2000, owned: true, buyable: false },
    { name: 'Cranial Signal Processors - Gen II', price: 125e6, rep: 18750, owned: false, buyable: false },
  ],
};

test('offersFrom joins what the pages show with the table of multipliers', () => {
  const offers = offersFrom(factions, lists);
  assert.equal(offers.length, 3);
  const wire = offers.find((o) => o.name === 'BitWire');
  assert.deepEqual({ faction: wire.faction, rep: wire.rep, price: wire.price, repReq: wire.repReq, prereqs: wire.prereqs }, { faction: 'CyberSec', rep: 5000, price: 10e6, repReq: 3750, prereqs: [] });
  assert.ok(wire.hacking > 0 && wire.value > 0);
  assert.deepEqual(offers.find((o) => o.name.endsWith('Gen II')).prereqs, ['Cranial Signal Processors - Gen I']);
});

test('ownedFrom: installed augmentations plus those the pages mark as owned', () => {
  assert.deepEqual(ownedFrom(lists, ['NeuroFlux Governor', 'Synaptic Enhancement Implant']), ['NeuroFlux Governor', 'Synaptic Enhancement Implant']);
  assert.deepEqual(ownedFrom(lists, []), ['Synaptic Enhancement Implant']);
});

test('repNeeds lists per joined faction the reputation its wanted augmentations ask for', () => {
  const offers = offersFrom(factions, lists);
  assert.deepEqual(repNeeds(factions, offers, ['Synaptic Enhancement Implant'], { BitWire: 2 }), [{ name: 'CyberSec', rep: 5000, goals: [3750, 18750], worths: [2, 0] }]);
});

test('cityFactionsWanted: the city factions that still sell something not owned', () => {
  const all = cityFactionsWanted([]);
  assert.ok(all.includes('Sector-12') && all.includes('Tian Di Hui'));
  assert.ok(!cityFactionsWanted(['CashRoot Starter Kit']).includes('Sector-12') || all.length >= cityFactionsWanted(['CashRoot Starter Kit']).length);
});

test('due: the pages are read again after an install, a new faction or some time', () => {
  const state = { key: 'CyberSec|3', minutes: 100 };
  assert.equal(due({ state, key: 'CyberSec|3', minutes: 105, every: 10 }), false);
  assert.equal(due({ state, key: 'CyberSec|3', minutes: 111, every: 10 }), true);
  assert.equal(due({ state, key: 'CyberSec,NiteSec|3', minutes: 101, every: 10 }), true);
  assert.equal(due({ state: {}, key: 'x', minutes: 0, every: 10 }), true);
  assert.equal(due({ state, key: 'CyberSec|3', minutes: 5, every: 10 }), true); // the clock started over
});

const person = (level, money = 1e9) => ({
  skills: { strength: level, defense: level, dexterity: level, agility: level, charisma: level, intelligence: 1 },
  exp: { strength: 0, defense: 0, dexterity: 0, agility: 0, charisma: 0 },
  mults: { strength_exp: 1, defense_exp: 1, dexterity_exp: 1, agility_exp: 1, charisma_exp: 1 },
  money,
});

test('playerTask: faction work when a faction needs it, otherwise the gym or crime', () => {
  assert.deepEqual(playerTask({ work: 'CyberSec', player: person(400), infiltrating: false }), { key: 'faction CyberSec', action: 'work', args: ['CyberSec'] });
  const idle = playerTask({ work: null, player: person(5), infiltrating: false });
  assert.equal(idle.action, 'gym'); // weak stats and money: train
  assert.equal(playerTask({ work: null, player: person(5, 0), infiltrating: false }).action, 'crime');
  assert.deepEqual(playerTask({ work: null, player: person(2000), infiltrating: false }), { key: 'crime Homicide', action: 'crime', args: ['Homicide'] });
});

test('playerTask: while infiltrations run, stats that open the next target come first', () => {
  const task = playerTask({ work: null, player: person(5), infiltrating: true });
  assert.ok(['gym', 'study'].includes(task.action));
  assert.match(task.key, /^training /);
  const rich = playerTask({ work: null, player: person(5, 1e6), infiltrating: true });
  assert.ok(!rich.key.startsWith('training ')); // the fees must not eat the first money
});

test('gift: the donation that buys the red pill\'s reputation once Daedalus takes donations', () => {
  const daedalus = (favor, rep) => [{ name: 'Daedalus', joined: true, favor, rep }];
  const offers = [{ name: 'The Red Pill', faction: 'Daedalus', repReq: 2.5e6 }];
  const facts = { offers, owned: [], money: 1e13, repMult: 2, favorNeeded: 150 };
  assert.deepEqual(gift({ ...facts, factions: daedalus(150, 500e3) }), { faction: 'Daedalus', amount: 1.05e12 }); // 2m reputation at 2 per million, and a margin
  assert.equal(gift({ ...facts, factions: daedalus(149, 500e3) }), null); // no donations yet
  assert.equal(gift({ ...facts, factions: daedalus(150, 2.5e6) }), null); // nothing missing
  assert.equal(gift({ ...facts, factions: daedalus(150, 500e3), owned: ['The Red Pill'] }), null);
  assert.equal(gift({ ...facts, factions: [{ name: 'Daedalus', joined: false, favor: 150, rep: 0 }] }), null);
  assert.deepEqual(gift({ ...facts, factions: daedalus(150, 500e3), money: 1e11 }), { faction: 'Daedalus', amount: 9e10 }); // what there is, less a rest: the reputation stays
  assert.equal(gift({ ...facts, factions: daedalus(150, 500e3), money: 1e5 }), null);
});
