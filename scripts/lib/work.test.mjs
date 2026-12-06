import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseByWorth, chooseFaction, missingRep, nextRep, trainingTask, worthPerRep, worthWorking, detourFaction } from './work.js';

const faction = (name, rep, goals) => ({ name, rep, goals });

test('missingRep is the distance to the highest goal', () => {
  assert.equal(missingRep(faction('a', 100, [50, 400])), 300);
  assert.equal(missingRep(faction('a', 500, [50, 400])), 0);
  assert.equal(missingRep(faction('a', 0, [])), 0);
});

test('chooseFaction works for the faction that is closest to having everything', () => {
  const factions = [faction('far', 0, [1e6]), faction('near', 9000, [10000]), faction('done', 500, [100])];
  assert.equal(chooseFaction(factions).name, 'near');
  assert.equal(chooseFaction([faction('done', 500, [100])]), null);
  assert.equal(chooseFaction([]), null);
});

test('chooseFaction skips factions that cannot be worked for', () => {
  const factions = [faction('Bladeburners', 0, [10]), faction('Slum Snakes', 0, [10]), faction('ok', 0, [1000])];
  assert.equal(chooseFaction(factions, ['Slum Snakes']).name, 'ok');
});

test('chooseFaction works for Daedalus first: its red pill ends the BitNode', () => {
  const factions = [faction('near', 9000, [10000]), faction('Daedalus', 0, [2.5e6])];
  assert.equal(chooseFaction(factions).name, 'Daedalus');
  assert.equal(chooseFaction([faction('near', 9000, [10000]), faction('Daedalus', 3e6, [2.5e6])]).name, 'near');
});

test('nextRep is the distance to the cheapest augmentation that is still out of reach', () => {
  assert.equal(nextRep(faction('a', 100, [50, 400, 900])), 300);
  assert.equal(nextRep(faction('a', 1000, [50, 400])), 0);
});

test('chooseFaction collects the cheapest next augmentation while the number of augmentations counts', () => {
  const factions = [faction('deep', 0, [5000, 6000]), faction('quick', 9000, [10000, 1e6])];
  assert.equal(chooseFaction(factions).name, 'deep');
  assert.equal(chooseFaction(factions, [], true).name, 'quick');
});

test('worthWorking leaves the reputation to the infiltrations while the player can earn karma instead', () => {
  const some = faction('a', 0, [100]);
  assert.equal(worthWorking({ choice: some, karmaDone: false, infiltrating: false }), true);
  assert.equal(worthWorking({ choice: some, karmaDone: false, infiltrating: true }), false);
  assert.equal(worthWorking({ choice: some, karmaDone: true, infiltrating: true }), true);
  assert.equal(worthWorking({ choice: faction('Daedalus', 0, [100]), karmaDone: false, infiltrating: true }), true);
  assert.equal(worthWorking({ choice: null, karmaDone: true, infiltrating: false }), false);
});

test('worthPerRep is the best worth a reputation level opens per reputation still missing', () => {
  const f = { name: 'a', rep: 100, goals: [50, 200, 1100], worths: [9, 0.1, 0.5] };
  // 200 opens 0.1 for 100 reputation; 1100 opens 0.1 + 0.5 for 1000: the first pays more.
  assert.equal(worthPerRep(f), 0.1 / 100);
  assert.equal(worthPerRep({ name: 'a', rep: 100, goals: [200, 1100], worths: [0, 5] }), 5 / 1000);
  assert.equal(worthPerRep({ name: 'a', rep: 5000, goals: [200], worths: [1] }), 0);
  assert.equal(worthPerRep({ name: 'a', rep: 0, goals: [200] }), 0);
});

test('chooseByWorth sends the reputation where it buys the most worth, Daedalus first', () => {
  const combat = { name: 'combat', rep: 0, goals: [1000], worths: [0.05] };
  const hacking = { name: 'hacking', rep: 0, goals: [50000], worths: [5] };
  assert.equal(chooseByWorth([combat, hacking]).name, 'hacking');
  assert.equal(chooseByWorth([combat, hacking], ['hacking']).name, 'combat');
  assert.equal(chooseByWorth([combat, hacking, { name: 'Daedalus', rep: 0, goals: [2.5e6], worths: [100] }]).name, 'Daedalus');
  assert.equal(chooseByWorth([{ name: 'Shadows of Anarchy', rep: 0, goals: [10], worths: [9] }]), null);
});

test('chooseByWorth falls back to the cheapest next augmentation when nothing has a known worth', () => {
  const factions = [{ name: 'deep', rep: 0, goals: [500, 9000] }, { name: 'quick', rep: 0, goals: [100, 90000] }];
  assert.equal(chooseByWorth(factions).name, 'quick');
  assert.equal(chooseByWorth([]), null);
});

const stat = (name, skill, exp, over = {}) => ({ name, short: name.slice(0, 3), skill, exp, expMult: 1, ...over });

test('trainingTask trains where a second of training raises the stat sum most', () => {
  // Level = M·(32·ln(exp + 534.6) − 200): a stat with little experience or a high multiplier gains most.
  const fresh = ['strength', 'defense', 'dexterity', 'agility', 'charisma'].map((name) => stat(name, 3, 0));
  assert.deepEqual(trainingTask({ stats: fresh, goal: 1000, rate: 10, limit: 36000 }), { stat: 'str', name: 'strength' });
  // 291 at 10 000 exp is the same multiplier (3) as 3 at none: the untrained one comes first.
  const mixed = [stat('strength', 291, 10000), stat('defense', 3, 0), stat('charisma', 150, 900)];
  assert.deepEqual(trainingTask({ stats: mixed, goal: 600, rate: 10, limit: 36000 }), { stat: 'def', name: 'defense' });
  // The same experience, but strength has three times the multiplier.
  const strong = [stat('agility', 100, 10000), stat('strength', 300, 10000)];
  assert.deepEqual(trainingTask({ stats: strong, goal: 500, rate: 10, limit: 36000 }), { stat: 'str', name: 'strength' });
  assert.equal(trainingTask({ stats: mixed, goal: 400, rate: 10, limit: 36000 }), null);
});

test('trainingTask gives up when the goal is out of reach in the time allowed', () => {
  const fresh = ['strength', 'defense'].map((name) => stat(name, 3, 0));
  assert.equal(trainingTask({ stats: fresh, goal: 400, rate: 10, limit: 60 }), null);
  assert.notEqual(trainingTask({ stats: fresh, goal: 400, rate: 10, limit: 36000 }), null);
  // A higher experience multiplier shortens it.
  assert.notEqual(trainingTask({ stats: fresh.map((s) => ({ ...s, expMult: 100 })), goal: 400, rate: 10, limit: 60 }), null);
});

test('detourFaction names the faction of the detour that is nearest to its reputation', () => {
  const factions = [{ name: 'Syndicate', rep: 5e3 }, { name: 'Tetrads', rep: 50e3 }, { name: 'Aevum', rep: 1e3 }];
  assert.equal(detourFaction({ Syndicate: 300e3, Tetrads: 70e3 }, factions), 'Tetrads');
  assert.equal(detourFaction({ Syndicate: 300e3, Tetrads: 40e3 }, factions), 'Syndicate');
  assert.equal(detourFaction({ Tetrads: 40e3, Gone: 1e6 }, factions), null);
  assert.equal(detourFaction({}, factions), null);
  assert.equal(detourFaction({ Bladeburners: 60e3 }, [{ name: 'Bladeburners', rep: 5e3 }]), null); // takes no reputation from infiltrations
});
