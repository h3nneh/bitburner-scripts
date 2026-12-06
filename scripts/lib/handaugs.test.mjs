import assert from 'node:assert/strict';
import { test } from 'node:test';
import { favorGain, installPlan } from './handaugs.js';

const skills = { strength: 50, defense: 50, dexterity: 50, agility: 50, charisma: 50, intelligence: 1 };
const offer = (name, hacking, more = {}) => ({ name, faction: 'CyberSec', rep: 50e3, price: 1e6, repReq: 1000, prereqs: [], value: hacking, hacking, stats: 0, mults: {}, ...more });
const governor = offer('NeuroFlux Governor', 0.01, { price: 1e15, repReq: 1e9 });
const factions = [{ name: 'CyberSec', joined: true, left: 9, favor: 0, rep: 50e3 }];
const base = { factions, owned: [], installed: [], money: 1e9, minutes: 30, skills, fed: 'CyberSec' };

test('favorGain follows the game: 25000 reputation are the first favor, later ones cost 2 % more each', () => {
  assert.ok(Math.abs(favorGain(0, 25000 * 0.02) - 1) < 1e-9);
  assert.ok(Math.abs(favorGain(0, 25000 * (1.02 ** 150 - 1)) - 150) < 1e-6);
  assert.ok(Math.abs(favorGain(100, 25000 * (1.02 ** 150 - 1.02 ** 100)) - 50) < 1e-6);
});

test('installPlan buys what has its reputation and installs once the batch is big enough', () => {
  const few = installPlan({ ...base, offers: [governor, offer('A', 0.05), offer('B', 0.05)] });
  assert.deepEqual(few.plan.map((p) => p.name).toSorted(), ['A', 'B']);
  assert.equal(few.go, false); // two augmentations are no batch while their number counts
  assert.equal(few.state, 'collect');
  const many = installPlan({ ...base, offers: [governor, ...['A', 'B', 'C', 'D', 'E', 'F'].map((name) => offer(name, 0.05))] });
  assert.equal(many.go, true);
  assert.equal(many.state, 'pending');
  assert.equal(many.names.length, 6);
});

test('installPlan counts what is bought already and installs with the red pill at once', () => {
  const queued = installPlan({ ...base, owned: ['A', 'B', 'C', 'D', 'E'], offers: [governor, offer('F', 0.05)] });
  assert.equal(queued.go, true); // five queued and one more to buy
  const pill = installPlan({ ...base, owned: ['The Red Pill'], offers: [governor] });
  assert.equal(pill.go, true);
});
