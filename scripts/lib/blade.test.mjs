import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestCity, chooseAction, nextSkill } from './blade.js';

const action = (over = {}) => ({ type: 'Contracts', name: 'Tracking', chance: [0.9, 0.9], count: 10, rankGain: 1, time: 10000, ...over });
const view = (over = {}) => ({ stamina: [100, 100], chaos: 0, current: null, blackOp: null, actions: [action()], ...over });

test('chooseAction rests when stamina is low and keeps resting until it is high again', () => {
  const rest = { type: 'General', name: 'Hyperbolic Regeneration Chamber' };
  assert.deepEqual(chooseAction(view({ stamina: [40, 100] })), rest);
  assert.deepEqual(chooseAction(view({ stamina: [80, 100], current: rest })), rest);
  assert.deepEqual(chooseAction(view({ stamina: [80, 100] })), { type: 'Contracts', name: 'Tracking' });
});

test('chooseAction calms a chaotic city and analyses uncertain estimates', () => {
  assert.deepEqual(chooseAction(view({ chaos: 80 })), { type: 'General', name: 'Diplomacy' });
  assert.deepEqual(chooseAction(view({ actions: [action({ chance: [0.5, 0.9] })] })), { type: 'General', name: 'Field Analysis' });
});

test('chooseAction prefers a ready black op, then the best rank per time', () => {
  const ops = [action(), action({ type: 'Operations', name: 'Assassination', rankGain: 10, time: 20000 }), action({ type: 'Operations', name: 'Raid', rankGain: 99, chance: [0.3, 0.3] }), action({ name: 'Retirement', rankGain: 50, count: 0 })];
  assert.deepEqual(chooseAction(view({ actions: ops })), { type: 'Operations', name: 'Assassination' });
  const blackOp = { name: 'Operation Typhoon', chance: [0.97, 0.99], rankOk: true };
  assert.deepEqual(chooseAction(view({ actions: ops, blackOp })), { type: 'Black Operations', name: 'Operation Typhoon' });
  assert.deepEqual(chooseAction(view({ actions: ops, blackOp: { ...blackOp, rankOk: false } })), { type: 'Operations', name: 'Assassination' });
});

test('chooseAction trains when nothing is safe enough', () => {
  assert.deepEqual(chooseAction(view({ actions: [action({ chance: [0.3, 0.3] })] })), { type: 'General', name: 'Training' });
});

test('nextSkill buys the affordable skill with the best weight per cost and respects caps', () => {
  const skills = [{ name: "Blade's Intuition", level: 5, cost: 30 }, { name: 'Cloak', level: 0, cost: 10 }, { name: 'Overclock', level: 90, cost: 1 }, { name: 'Datamancer', level: 0, cost: 1 }];
  assert.equal(nextSkill(skills, 100), 'Cloak');
  assert.equal(nextSkill(skills, 5), null);
});

test('bestCity moves only when the current city has run low on synthoids', () => {
  const cities = [{ name: 'Aevum', population: 5e8 }, { name: 'Ishima', population: 3e9 }];
  assert.equal(bestCity(cities, 'Aevum'), 'Ishima');
  assert.equal(bestCity([{ name: 'Aevum', population: 2e9 }, cities[1]], 'Aevum'), 'Aevum');
});

test('chooseAction heals a hurt player before the next risky action', () => {
  const rest = { type: 'General', name: 'Hyperbolic Regeneration Chamber' };
  assert.deepEqual(chooseAction(view({ hp: [200, 1000] })), rest);
  assert.deepEqual(chooseAction(view({ hp: [800, 1000], current: rest })), rest);
  assert.deepEqual(chooseAction(view({ hp: [800, 1000] })), { type: 'Contracts', name: 'Tracking' });
});

test('chooseAction takes no chances while one failure would send the player to hospital', () => {
  const risky = [action({ chance: [0.85, 0.85] })];
  assert.deepEqual(chooseAction(view({ hp: [30, 30], actions: risky })), { type: 'General', name: 'Training' });
  assert.deepEqual(chooseAction(view({ hp: [300, 300], actions: risky })), { type: 'Contracts', name: 'Tracking' });
  assert.deepEqual(chooseAction(view({ hp: [30, 30], actions: [action({ chance: [0.99, 0.99] })] })), { type: 'Contracts', name: 'Tracking' });
});
