import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_MEMBERS, affordableGear, assignments, shouldAscend, shouldFight } from './gang.js';

const member = (name, str, over = {}) => ({ name, str, def: str, dex: str, agi: str, upgrades: [], augmentations: [], ...over });
const gains = (m, task) => {
  const table = { 'Mug People': [1, 5, 0.1], Terrorism: [10, 0, 5], 'Human Trafficking': [3, 50, 2] };
  const [respect, money, wanted] = table[task];
  return { respect: respect * m.str, money: money * m.str, wanted };
};
const tasks = ['Mug People', 'Terrorism', 'Human Trafficking'];
const gang = (over = {}) => ({ wantedPenalty: 1, wantedLevel: 1, territory: 0.1, ...over });

test('assignments trains weak members and sends the rest for respect while the gang is small', () => {
  const plan = assignments({ members: [member('a', 50), member('b', 900)], gang: gang(), gains, tasks });
  assert.deepEqual(plan, { a: 'Train Combat', b: 'Terrorism' });
});

test('assignments earns money and builds territory power once the gang is full', () => {
  const members = Array.from({ length: MAX_MEMBERS }, (_, i) => member(`m${i}`, 1000 + i));
  const plan = assignments({ members, gang: gang(), gains, tasks });
  const counts = Object.values(plan).reduce((acc, task) => ({ ...acc, [task]: (acc[task] ?? 0) + 1 }), {});
  assert.deepEqual(counts, { 'Territory Warfare': 6, 'Human Trafficking': 6 });
  const owned = assignments({ members, gang: gang({ territory: 1 }), gains, tasks });
  assert.ok(Object.values(owned).every((task) => task === 'Human Trafficking'));
});

test('assignments lowers the wanted level when the penalty bites', () => {
  const members = [member('a', 900), member('b', 800), member('c', 700), member('d', 600)];
  const plan = assignments({ members, gang: gang({ wantedPenalty: 0.5, wantedLevel: 500 }), gains, tasks });
  assert.equal(plan.d, 'Vigilante Justice');
  assert.equal(plan.a, 'Terrorism');
});

test('shouldAscend needs a clear multiplier gain', () => {
  assert.equal(shouldAscend(undefined), false);
  assert.equal(shouldAscend({ str: 1.2, def: 1.2, dex: 1.2, agi: 1.2 }), false);
  assert.equal(shouldAscend({ str: 1.7, def: 1.1, dex: 1.1, agi: 1.1 }), true);
});

test('affordableGear lists missing equipment within the budget, cheapest first', () => {
  const m = member('a', 1, { upgrades: ['Bat'], augmentations: ['Arm'] });
  const prices = { Bat: 1, Katana: 50, Tank: 5000, Arm: 10, Leg: 20 };
  assert.deepEqual(affordableGear(m, prices, 1000, 0.1), ['Leg', 'Katana']);
});

test('shouldFight needs good odds against every rival', () => {
  assert.equal(shouldFight([0.7, 0.8]), true);
  assert.equal(shouldFight([0.7, 0.4]), false);
  assert.equal(shouldFight([]), false);
});
