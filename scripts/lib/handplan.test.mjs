import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cityFactionsWanted, due, offersFrom, ownedFrom, repNeeds } from './handplan.js';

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
