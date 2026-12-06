import assert from 'node:assert/strict';
import { test } from 'node:test';
import { idleTask, planSleeves, sameTask, sleeveTask } from './sleeves.js';

const skills = (n) => ({ strength: n, defense: n, dexterity: n, agility: n });
const sleeve = (over = {}) => ({ shock: 0, sync: 100, skills: skills(100), ...over });
const view = (over = {}) => ({ sleeve: sleeve(), index: 0, karmaDone: false, money: 1e9, factions: [], companies: [], ...over });

test('sleeveTask recovers and synchronises first', () => {
  assert.deepEqual(sleeveTask(view({ sleeve: sleeve({ shock: 99 }) })), { type: 'recover' });
  assert.deepEqual(sleeveTask(view({ sleeve: sleeve({ shock: 90 }), karmaDone: true })), { type: 'recover' });
  assert.deepEqual(sleeveTask(view({ sleeve: sleeve({ sync: 50 }) })), { type: 'sync' });
});

test('sleeveTask trains weak sleeves, then farms karma with homicide', () => {
  const weak = sleeve({ skills: { ...skills(40), dexterity: 5 } });
  assert.deepEqual(sleeveTask(view({ sleeve: weak })), { type: 'gym', stat: 'dex' });
  assert.deepEqual(sleeveTask(view({ sleeve: weak, money: 100 })), { type: 'crime', crime: 'Mug' });
  assert.deepEqual(sleeveTask(view()), { type: 'crime', crime: 'Homicide' });
});

test('sleeveTask sends sleeves to different factions once the karma is done', () => {
  const done = view({ karmaDone: true, factions: ['NiteSec', 'CyberSec'] });
  assert.deepEqual(sleeveTask(done), { type: 'faction', faction: 'NiteSec' });
  assert.deepEqual(sleeveTask({ ...done, index: 1 }), { type: 'faction', faction: 'CyberSec' });
  assert.deepEqual(sleeveTask({ ...done, index: 2 }), { type: 'crime', crime: 'Homicide' });
});

test('sameTask compares a running task with a wanted one', () => {
  assert.equal(sameTask({ type: 'RECOVERY' }, { type: 'recover' }), true);
  assert.equal(sameTask({ type: 'SYNCHRO' }, { type: 'sync' }), true);
  assert.equal(sameTask({ type: 'CRIME', crimeType: 'Homicide' }, { type: 'crime', crime: 'Homicide' }), true);
  assert.equal(sameTask({ type: 'CRIME', crimeType: 'Mug' }, { type: 'crime', crime: 'Homicide' }), false);
  assert.equal(sameTask({ type: 'CLASS', classType: 'str' }, { type: 'gym', stat: 'str' }), true);
  assert.equal(sameTask({ type: 'FACTION', factionName: 'NiteSec' }, { type: 'faction', faction: 'NiteSec' }), true);
  assert.equal(sameTask(null, { type: 'sync' }), false);
});

test('idleTask trains the player to gang strength, then commits homicide', () => {
  assert.deepEqual(idleTask({ skills: { ...skills(40), agility: 3 }, money: 1e7 }), { type: 'gym', stat: 'agi' });
  assert.deepEqual(idleTask({ skills: skills(2), money: 10 }), { type: 'crime', crime: 'Mug' });
  assert.deepEqual(idleTask({ skills: skills(30), money: 10 }), { type: 'crime', crime: 'Homicide' });
});

test('sleeveTask fills up with company work once factions are covered', () => {
  const done = view({ karmaDone: true, factions: ['NiteSec'], companies: ['ECorp', 'NWO'] });
  assert.deepEqual(sleeveTask({ ...done, index: 1 }), { type: 'company', company: 'ECorp' });
  assert.deepEqual(sleeveTask({ ...done, index: 2 }), { type: 'company', company: 'NWO' });
  assert.deepEqual(sleeveTask({ ...done, index: 3 }), { type: 'crime', crime: 'Homicide' });
  assert.equal(sameTask({ type: 'COMPANY', companyName: 'NWO' }, { type: 'company', company: 'NWO' }), true);
  assert.equal(sameTask({ type: 'COMPANY', companyName: 'NWO' }, { type: 'company', company: 'ECorp' }), false);
});

test('idleTask works for a company once the gang exists', () => {
  const skilled = { skills: skills(30), money: 10 };
  assert.deepEqual(idleTask({ ...skilled, karmaDone: true, companies: ['ECorp'] }), { type: 'company', company: 'ECorp' });
  assert.deepEqual(idleTask({ ...skilled, karmaDone: false, companies: ['ECorp'] }), { type: 'crime', crime: 'Homicide' });
});

test('planSleeves keeps sleeves on work that is still wanted and never doubles a faction or company', () => {
  const busy = (current) => ({ ...sleeve(), current });
  const sleeves = [busy(null), busy({ type: 'FACTION', factionName: 'Ishima' }), busy({ type: 'COMPANY', companyName: 'NWO' }), busy({ type: 'FACTION', factionName: 'Gone' }), busy(null)];
  const plan = planSleeves({ sleeves, karmaDone: true, money: 1e9, factions: ['Ishima', 'NiteSec'], companies: ['NWO', 'ECorp'] });
  assert.deepEqual(plan, [
    { type: 'faction', faction: 'NiteSec' },
    { type: 'faction', faction: 'Ishima' },
    { type: 'company', company: 'NWO' },
    { type: 'company', company: 'ECorp' },
    { type: 'crime', crime: 'Homicide' },
  ]);
});

test('planSleeves leaves recovering sleeves alone and farms karma before the gang', () => {
  const sleeves = [{ ...sleeve({ shock: 90 }), current: null }, { ...sleeve(), current: null }];
  assert.deepEqual(planSleeves({ sleeves, karmaDone: true, money: 1e9, factions: ['NiteSec'], companies: [] }), [{ type: 'recover' }, { type: 'faction', faction: 'NiteSec' }]);
  assert.deepEqual(planSleeves({ sleeves, karmaDone: false, money: 1e9, factions: ['NiteSec'], companies: [] }), [{ type: 'crime', crime: 'Homicide' }, { type: 'crime', crime: 'Homicide' }]);
});

test('planSleeves moves sleeves off company work when factions need them more', () => {
  const atCompany = (company) => ({ ...sleeve(), current: { type: 'COMPANY', companyName: company } });
  const sleeves = [atCompany('ECorp'), atCompany('NWO')];
  const plan = planSleeves({ sleeves, karmaDone: true, money: 1e9, factions: ['NiteSec'], companies: ['ECorp', 'NWO'] });
  assert.deepEqual(plan, [{ type: 'company', company: 'ECorp' }, { type: 'faction', faction: 'NiteSec' }]);
});

test('planSleeves sends sleeves without a job to Bladeburner once the player is a member', () => {
  const idle = { ...sleeve(), current: null };
  const plan = planSleeves({ sleeves: [idle, idle, idle, idle], karmaDone: true, money: 1e9, factions: ['NiteSec'], companies: [], blade: true });
  assert.deepEqual(plan, [
    { type: 'faction', faction: 'NiteSec' },
    { type: 'blade', action: 'Infiltrate Synthoids' },
    { type: 'blade', action: 'Field Analysis' },
    { type: 'blade', action: 'Field Analysis' },
  ]);
  assert.deepEqual(planSleeves({ sleeves: [idle], karmaDone: false, money: 1e9, factions: [], companies: [], blade: true }), [{ type: 'crime', crime: 'Homicide' }]);
  assert.deepEqual(planSleeves({ sleeves: [idle], karmaDone: true, money: 1e9, factions: [], companies: [] }), [{ type: 'crime', crime: 'Homicide' }]);
});

test('sameTask recognises running Bladeburner work of a sleeve', () => {
  assert.equal(sameTask({ type: 'INFILTRATE' }, { type: 'blade', action: 'Infiltrate Synthoids' }), true);
  assert.equal(sameTask({ type: 'BLADEBURNER', actionName: 'Field Analysis' }, { type: 'blade', action: 'Field Analysis' }), true);
  assert.equal(sameTask({ type: 'BLADEBURNER', actionName: 'Training' }, { type: 'blade', action: 'Field Analysis' }), false);
  assert.equal(sameTask({ type: 'CRIME', crimeType: 'Homicide' }, { type: 'blade', action: 'Field Analysis' }), false);
});

test('shocked sleeves farm karma early and only recover fully once the gang exists', () => {
  const shocked = sleeve({ shock: 90 });
  assert.deepEqual(sleeveTask(view({ sleeve: shocked })), { type: 'crime', crime: 'Homicide' });
  assert.deepEqual(sleeveTask(view({ sleeve: sleeve({ shock: 99 }) })), { type: 'recover' });
  assert.deepEqual(sleeveTask(view({ sleeve: shocked, karmaDone: true, factions: ['NiteSec'] })), { type: 'recover' });
  assert.deepEqual(sleeveTask(view({ sleeve: sleeve({ shock: 70 }), karmaDone: true, factions: ['NiteSec'] })), { type: 'faction', faction: 'NiteSec' });
  const plan = planSleeves({ sleeves: [{ ...shocked, current: null }], karmaDone: false, money: 1e9, factions: ['NiteSec'], companies: [] });
  assert.deepEqual(plan, [{ type: 'crime', crime: 'Homicide' }]);
});
