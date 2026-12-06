import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GOVERNOR_GAIN, HARMONIZER, NFG, RED_PILL, available, daedalusOpen, gameClock, governorLevels, hackingGain, installState, waitsForGraft, planPurchases, priceStep, shouldInstall, stocksClear, worth, statGain, STAT_WEIGHTS, pendingAugs, savesFor, detours, statDetour } from './augs.js';

const offer = (name, price, over = {}) => ({ name, faction: 'F', price, repReq: 10, rep: 100, prereqs: [], ...over });

test('available keeps unowned augmentations with enough reputation, once each', () => {
  const offers = [
    offer('A', 100),
    offer('A', 100, { faction: 'G', rep: 5 }),
    offer('B', 50, { rep: 5 }),
    offer('C', 10),
    offer(NFG, 1),
  ];
  assert.deepEqual(available(offers, ['C']).map((o) => `${o.name}@${o.faction}`), ['A@F']);
});

test('planPurchases buys everything affordable, the most expensive first, and applies the price step', () => {
  const offers = [offer('cheap', 10), offer('mid', 100), offer('top', 1000)];
  assert.deepEqual(planPurchases(offers, [], 1e9, 2), [
    { name: 'top', faction: 'F', cost: 1000 },
    { name: 'mid', faction: 'F', cost: 200 },
    { name: 'cheap', faction: 'F', cost: 40 },
  ]);
  assert.deepEqual(planPurchases(offers, [], 5, 2), []);
});

test('planPurchases spends tight money on the most value per price', () => {
  const offers = [offer('combat', 1000, { value: 0.1 }), offer('hacking', 600, { value: 0.5 }), offer('speed', 300, { value: 0.2 }), offer('useless', 50, { value: 0 })];
  // 1000 would take all the money; hacking and speed together (600 + 2·300) cost 1200.
  assert.deepEqual(planPurchases(offers, [], 1250, 2).map((p) => p.name), ['hacking', 'speed']);
  // What is left goes to the next best that still fits, here the useless one (600 + 600 + 4·50).
  assert.deepEqual(planPurchases(offers, [], 1400, 2).map((p) => p.name), ['hacking', 'speed', 'useless']);
  assert.deepEqual(planPurchases(offers, [], 700, 2).map((p) => p.name), ['hacking', 'useless']);
});

test('worth weighs what the run is waiting for: hacking level first', () => {
  assert.ok(worth({ hacking: 1.1 }, 'a') > worth({ strength: 1.1, defense: 1.1, dexterity: 1.1, agility: 1.1 }, 'b'));
  assert.ok(worth({ hacking_exp: 1.2 }, 'a') > worth({ company_rep: 3 }, 'b'));
  assert.equal(worth({ company_rep: 3, crime_money: 2 }, 'a'), 0);
  assert.ok(worth({}, RED_PILL) > worth({ hacking: 2 }, 'a'));
  assert.ok(worth({}, HARMONIZER) > worth({ strength: 1.2 }, 'a'));
});

test('priceStep follows Source-File 11', () => {
  assert.equal(priceStep(0), 1.9);
  assert.equal(priceStep(3), 1.9 * 0.93);
  assert.equal(priceStep(undefined), 1.9);
});

test('planPurchases respects prerequisites', () => {
  const offers = [offer('gen2', 1000, { prereqs: ['gen1'] }), offer('gen1', 100)];
  assert.deepEqual(planPurchases(offers, [], 1e9, 2).map((p) => p.name), ['gen1', 'gen2']);
  assert.deepEqual(planPurchases([offers[0]], [], 1e9, 2), []);
  assert.deepEqual(planPurchases([offers[0]], ['gen1'], 1e9, 2).map((p) => p.name), ['gen2']);
});

test('shouldInstall waits for a worthwhile batch unless a long time passes or the red pill is there', () => {
  assert.equal(shouldInstall({ names: [], minutes: 99999 }), false);
  assert.equal(shouldInstall({ names: ['a'], minutes: 200 }), false);
  assert.equal(shouldInstall({ names: ['a', 'b', 'c', 'd', 'e', 'f'], minutes: 1 }), true);
  assert.equal(shouldInstall({ names: ['a', 'b', 'c', 'd', 'e'], minutes: 1 }), false);
  assert.equal(shouldInstall({ names: ['a', 'b', 'c'], minutes: 601 }), true);
  assert.equal(shouldInstall({ names: ['a', 'b'], minutes: 601 }), false);
  assert.equal(shouldInstall({ names: ['a'], minutes: 3001 }), true);
  assert.equal(shouldInstall({ names: [RED_PILL], minutes: 0 }), true);
});

test('shouldInstall installs at once when the batch reaches the number of augmentations Daedalus asks for', () => {
  assert.equal(shouldInstall({ names: ['a', 'b'], minutes: 1, installed: 29, required: 31 }), true);
  assert.equal(shouldInstall({ names: ['a'], minutes: 1, installed: 29, required: 31 }), false);
  assert.equal(shouldInstall({ names: ['a', 'b'], minutes: 1, installed: 31, required: 31 }), false);
});

test('shouldInstall keeps the Daedalus reputation until an install unlocks donations', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const daedalus = { joined: true, favor: 0, favorGain: 100, favorNeeded: 150 };
  assert.equal(shouldInstall({ names, minutes: 999, daedalus }), false);
  assert.equal(shouldInstall({ names: [], minutes: 0, daedalus: { ...daedalus, favorGain: 150 } }), true);
  assert.equal(shouldInstall({ names, minutes: 999, daedalus: { ...daedalus, favor: 150, favorGain: 30 } }), false);
  assert.equal(shouldInstall({ names: [RED_PILL], minutes: 0, daedalus }), true);
  assert.equal(shouldInstall({ names, minutes: 1, daedalus: { ...daedalus, joined: false } }), true);
});

test('installState tells the other actions what the player is needed for', () => {
  assert.equal(installState({ install: true, daedalus: { joined: true } }), 'pending');
  assert.equal(installState({ install: false, daedalus: { joined: true } }), 'hold');
  assert.equal(installState({ install: false, daedalus: { joined: false } }), '');
  assert.equal(installState({ install: false }), '');
  assert.equal(installState({ install: false, installed: 20, queued: 3, required: 31 }), 'collect');
  assert.equal(installState({ install: false, installed: 31, queued: 0, required: 31 }), '');
});

test('shouldInstall never gives up Daedalus reputation for a batch', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  // Measured: the install banks little favor and costs about 0.7 game hours until Daedalus is joined again.
  const early = { joined: true, favor: 0, favorGain: 40, favorNeeded: 168 };
  assert.equal(shouldInstall({ names, minutes: 1, daedalus: early, gain: 9 }), false);
  assert.equal(shouldInstall({ names, minutes: 9999, daedalus: early }), false);
});

test('shouldInstall asks for hacking multiplier, not for a number, once Daedalus has its count', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  // Every install wipes hacking experience, Stanek's charge, money and servers: six augmentations
  // that raise the hacking multiplier by 2 % are not worth it, two that raise it by 30 % are.
  assert.equal(shouldInstall({ names, minutes: 60, installed: 40, required: 31, gain: 0.02 }), false);
  assert.equal(shouldInstall({ names: ['a', 'b'], minutes: 60, installed: 40, required: 31, gain: 0.3 }), true);
  // After two game hours half of it is enough: waiting longer than an install costs gains nothing.
  assert.equal(shouldInstall({ names, minutes: 60, installed: 40, required: 31, gain: 0.1 }), false);
  assert.equal(shouldInstall({ names, minutes: 121, installed: 40, required: 31, gain: 0.1 }), true);
  assert.equal(shouldInstall({ names, minutes: 121, installed: 40, required: 31, gain: 0.02 }), false);
  assert.equal(shouldInstall({ names: [], minutes: 60, installed: 40, required: 31, gain: 0.3 }), false);
  // While the count is not reached the number decides, and so it does without a worth.
  assert.equal(shouldInstall({ names, minutes: 1, installed: 10, required: 31, gain: 0 }), true);
  assert.equal(shouldInstall({ names, minutes: 1, installed: 40, required: 31 }), true);
  // A long wait still ends it.
  assert.equal(shouldInstall({ names: ['a', 'b', 'c'], minutes: 601, installed: 40, required: 31, gain: 0.01 }), true);
});

test('governorLevels counts the NeuroFlux levels the money and the reputation allow', () => {
  // Price and reputation rise by 14 % per level, the price also by the step of every purchase.
  assert.equal(governorLevels({ price: 100, repReq: 10, rep: 1000, money: 99, step: 2 }), 0);
  assert.equal(governorLevels({ price: 100, repReq: 10, rep: 1000, money: 100, step: 2 }), 1);
  assert.equal(governorLevels({ price: 100, repReq: 10, rep: 1000, money: 100 + 228, step: 2 }), 2);
  assert.equal(governorLevels({ price: 100, repReq: 10, rep: 11, money: 1e9, step: 2 }), 1);
  assert.equal(governorLevels({ price: 100, repReq: 10, rep: 5, money: 1e9, step: 2 }), 0);
  assert.equal(GOVERNOR_GAIN, Math.log(1.01));
  assert.equal(hackingGain({ hacking: 1.2, strength: 3 }), Math.log(1.2));
  assert.equal(hackingGain({}), 0);
});

test('gameClock does not count a sleeping computer as game time', () => {
  const state = { reset: 5, at: 1000, minutes: 10 };
  // A gap of hours (suspend) counts as a few seconds of real time, whatever the speed.
  assert.equal(gameClock({ state, reset: 5, now: 1000 + 6 * 3600000, speed: 100 }).minutes, 10 + (30000 / 60000) * 100);
  assert.equal(gameClock({ state, reset: 5, now: 1000 + 20000, speed: 100 }).minutes, 10 + (20000 / 60000) * 100);
});

test('gameClock adds up compressed game time and ignores the time the game was closed', () => {
  const start = gameClock({ state: null, reset: 5, now: 1000, speed: 25 });
  assert.deepEqual(start, { reset: 5, at: 1000, minutes: 0 });
  const later = gameClock({ state: start, reset: 5, now: 1000 + 60000, speed: 25, maxGapMs: 120000 });
  assert.equal(later.minutes, 25);
  const afterNight = gameClock({ state: later, reset: 5, now: later.at + 8 * 3600000, speed: 25, maxGapMs: 120000 });
  assert.equal(afterNight.minutes, 25 + 50);
  assert.deepEqual(gameClock({ state: afterNight, reset: 6, now: 99, speed: 25 }), { reset: 6, at: 99, minutes: 0 });
});

test('waitsForGraft lets a running graft finish unless the red pill is waiting', () => {
  assert.equal(waitsForGraft({ names: ['a'], grafting: true }), true);
  assert.equal(waitsForGraft({ names: ['a', RED_PILL], grafting: true }), false);
  assert.equal(waitsForGraft({ names: ['a'], grafting: false }), false);
});

test('available holds back the other Shadows of Anarchy augmentations until the harmonizer is bought', () => {
  const offer = (name, rep = 100) => ({ name, faction: 'Shadows of Anarchy', price: 1, repReq: 50, rep, prereqs: [] });
  const offers = [offer('SoA - Might of Ares'), offer(HARMONIZER), { ...offer('Other'), faction: 'CyberSec' }];
  // Each one multiplies the price of the rest; the harmonizer is the one that raises the reputation per infiltration.
  assert.deepEqual(available(offers, []).map((o) => o.name), [HARMONIZER, 'Other']);
  assert.deepEqual(available(offers, [HARMONIZER]).map((o) => o.name), ['SoA - Might of Ares', 'Other']);
  // Still held back while the reputation for the harmonizer is missing: it comes with the next runs.
  assert.deepEqual(available([offer('SoA - Might of Ares'), offer(HARMONIZER, 10)], []).map((o) => o.name), []);
});

test('stocksClear: an install needs no sale when the stock daemon is off, has sold or holds nothing', () => {
  assert.equal(stocksClear({ running: false, flag: '', value: '5' }), true);
  assert.equal(stocksClear({ running: true, flag: 'done', value: '5' }), true);
  assert.equal(stocksClear({ running: true, flag: '', value: '0' }), true);
  assert.equal(stocksClear({ running: true, flag: 'sell', value: '120' }), false);
  assert.equal(stocksClear({ running: true, flag: '', value: '' }), false);
});

test('statGain is the mean logarithm of the five stat multipliers that decide the infiltration target', () => {
  assert.equal(statGain({}), 0);
  assert.ok(Math.abs(statGain({ strength: 2, defense: 2, dexterity: 2, agility: 2, charisma: 2 }) - Math.log(2)) < 1e-12);
  assert.ok(Math.abs(statGain({ agility: 2, hacking: 5 }) - Math.log(2) / 5) < 1e-12);
});

test('shouldInstall: while Daedalus reputation is earned, one install pays when it lifts the infiltration to a much better target', () => {
  const daedalus = { joined: true, favor: 100, favorGain: 60, favorNeeded: 256 };
  const base = { names: ['a'], minutes: 30, daedalus, installed: 50, required: 30, gain: 0.5 };
  assert.equal(shouldInstall(base), false);
  assert.equal(shouldInstall({ ...base, lift: { now: 140, then: 290 } }), true);
  // A slightly better target does not pay for the reset.
  assert.equal(shouldInstall({ ...base, lift: { now: 140, then: 176 } }), false);
  // Nor does it when the favor is almost there: the install that unlocks donations comes anyway.
  assert.equal(shouldInstall({ ...base, daedalus: { ...daedalus, favorGain: 150 }, lift: { now: 140, then: 290 } }), false);
  // Nothing to buy, nothing to install.
  assert.equal(shouldInstall({ ...base, names: [], lift: { now: 140, then: 290 } }), false);
});

test('shouldInstall skips the install for donations when the red pill is almost earned directly', () => {
  // The favor Daedalus asks for grows by a tenth of reputation per BitNode level, the red pill by 2 %.
  const daedalus = { joined: true, favor: 213, favorGain: 60, favorNeeded: 271, rep: 4.2e6, pillRep: 4.5e6 };
  const base = { names: ['a'], minutes: 30, daedalus, installed: 80, required: 30, gain: 0.1 };
  assert.equal(shouldInstall(base), false);
  assert.equal(shouldInstall({ ...base, daedalus: { ...daedalus, rep: 3e6 } }), true);
  // Without the figures the favor decides as before.
  assert.equal(shouldInstall({ ...base, daedalus: { joined: true, favor: 213, favorGain: 60, favorNeeded: 271 } }), true);
});

test('worth with the stat weights ranks what lifts the infiltration target', () => {
  const combat = { strength: 1.3, defense: 1.3 };
  const hacker = { hacking: 1.3 };
  assert.ok(worth(combat, 'x') < worth(hacker, 'x'));
  assert.ok(worth(combat, 'x', STAT_WEIGHTS) > worth(hacker, 'x', STAT_WEIGHTS));
  assert.equal(worth({}, RED_PILL, STAT_WEIGHTS), 100);
});

test('pendingAugs names the hacking augmentations of the faction being fed that an install would throw away', () => {
  const offers = [
    { name: 'near', faction: 'A', hacking: Math.log(1.3), rep: 363e3, repReq: 471e3, price: 4e9 },
    { name: 'far', faction: 'A', hacking: Math.log(1.15), rep: 363e3, repReq: 1649e3, price: 8e9 },
    { name: 'weak', faction: 'A', hacking: Math.log(1.02), rep: 363e3, repReq: 400e3, price: 1e9 },
    { name: 'earned', faction: 'A', hacking: Math.log(1.1), rep: 363e3, repReq: 330e3, price: 30e9 },
    { name: 'elsewhere', faction: 'B', hacking: Math.log(1.1), rep: 150e3, repReq: 188e3, price: 1e9 },
    { name: 'planned', faction: 'A', hacking: Math.log(1.1), rep: 363e3, repReq: 400e3, price: 1e9 },
    { name: 'owned', faction: 'A', hacking: Math.log(1.1), rep: 363e3, repReq: 400e3, price: 1e9 },
  ];
  // Reputation is wiped by an install: 'near' is 108k away and the infiltrations pay into its faction.
  // What has its reputation but not the money is not waited for (measured: that doubled the windows).
  assert.deepEqual(pendingAugs({ offers, owned: ['owned'], planned: ['planned'], fed: 'A' }), ['near']);
  assert.deepEqual(pendingAugs({ offers, owned: [], planned: [], fed: 'B' }), ['elsewhere']);
  assert.deepEqual(pendingAugs({ offers, owned: [], planned: [], fed: '' }), []);
});

test('shouldInstall waits for the hacking augmentations whose reputation is nearly earned, but not forever', () => {
  const base = { names: ['a', 'b'], minutes: 60, installed: 40, required: 31, gain: 0.3 };
  assert.equal(shouldInstall(base), true);
  assert.equal(shouldInstall({ ...base, pending: ['near'] }), false);
  assert.equal(shouldInstall({ ...base, pending: ['near'], minutes: 250 }), true);
  // While the number of augmentations counts nothing is held back.
  assert.equal(shouldInstall({ names: ['a', 'b', 'c', 'd', 'e', 'f'], minutes: 10, installed: 10, required: 31, pending: ['near'] }), true);
});

test('planPurchases fits the augmentations that matter before the cheap ones that crowd them out', () => {
  // Every purchase multiplies the later prices: five cheap ones of little worth would leave no room for the big one.
  const big = offer('big', 4e9, { value: 0.26 });
  const small = [1, 2, 3, 4, 5].map((i) => offer(`small${i}`, 50e6, { value: 0.01 }));
  const plan = planPurchases([...small, big], [], 4.5e9, 1.767);
  assert.ok(plan.map((p) => p.name).includes('big'), plan.map((p) => p.name).join(','));
  // The money left over still goes to the small ones that fit.
  assert.ok(plan.length > 1);
});

test('savesFor tells whether the money for the hacking augmentations that have their reputation is close', () => {
  assert.equal(savesFor({ cost: 45e9, money: 15e9 }), true);
  assert.equal(savesFor({ cost: 45e9, money: 5e9 }), false);
  assert.equal(savesFor({ cost: 45e9, money: 50e9 }), false);
  assert.equal(savesFor({ cost: 0, money: 0 }), false);
});

test('planPurchases takes the prerequisites along that an augmentation that matters needs', () => {
  // Gen V (+30 % hacking) needs Gen IV, which is worth little by itself, which needs Gen III.
  const three = offer('Gen III', 1e9, { value: 0.086 });
  const four = offer('Gen IV', 1.2e9, { value: 0.03, prereqs: ['Gen III'] });
  const five = offer('Gen V', 4.3e9, { value: 0.26, prereqs: ['Gen IV'] });
  const cheap = [1, 2, 3, 4].map((i) => offer(`cheap${i}`, 0.9e9, { value: 0.05 }));
  const plan = planPurchases([...cheap, three, four, five], [], 17e9, 1.767); // the chain costs 1 + 1.2 x 1.77 + 4.3 x 3.12 = 16.5
  assert.ok(['Gen III', 'Gen IV', 'Gen V'].every((name) => plan.some((p) => p.name === name)), plan.map((p) => p.name).join(','));
  // A prerequisite nobody offers keeps the augmentation out.
  assert.deepEqual(planPurchases([offer('orphan', 1e6, { value: 1, prereqs: ['missing'] })], [], 1e9, 1.767), []);
});

test('statDetour finds the reputation that opens the stat augmentations, the cheapest gain first', () => {
  const stat = (name, faction, rep, repReq, stats) => offer(name, 1e9, { faction, rep, repReq, stats });
  const offers = [
    stat('Legs', 'Syndicate', 5e3, 300e3, 0.12),
    stat('Legs', 'gang', 290e3, 300e3, 0.12), // the infiltrations cannot pay into the gang
    stat('Spine', 'Syndicate', 5e3, 90e3, 0.11),
    stat('Heart', 'Volhaven', 0, 2e6, 0.4), // out of reach
    stat('Owned', 'Syndicate', 5e3, 50e3, 0.3),
    stat('Planned', 'Syndicate', 5e3, 50e3, 0.3),
    stat('Ready', 'Tetrads', 50e3, 40e3, 0.2), // has its reputation: the plan takes it
    stat('Brain', 'Syndicate', 5e3, 10e3, 0), // raises no stat
    stat('Ribs', 'Tetrads', 50e3, 70e3, 0.05),
  ];
  const detour = statDetour({ offers, owned: ['Owned'], planned: ['Planned'], closed: ['gang'], reach: 400e3 });
  assert.deepEqual(detour.levels, { Syndicate: 300e3, Tetrads: 70e3 });
  assert.ok(Math.abs(detour.gain - 0.28) < 1e-9);
  // With less reputation to spend only what pays most per reputation is taken.
  assert.deepEqual(statDetour({ offers, owned: ['Owned'], planned: ['Planned'], closed: ['gang'], reach: 110e3 }).levels, { Tetrads: 70e3, Syndicate: 90e3 });
  assert.deepEqual(statDetour({ offers: [], owned: [], planned: [] }), { gain: 0, levels: {} });
});

test('detours pays the stat augmentations first when they lift the infiltrations and the plan alone does not', () => {
  const daedalus = { joined: true, favor: 3, favorGain: 17, favorNeeded: 299 };
  const levels = { Syndicate: 300e3 };
  assert.equal(detours({ daedalus, levels, lift: { now: 142, then: 146 }, reached: { now: 142, then: 291 }, level: 2600 }), true);
  assert.equal(detours({ daedalus, levels, lift: { now: 142, then: 291 }, reached: { now: 142, then: 291 }, level: 2600 }), false); // the install comes now
  assert.equal(detours({ daedalus, levels, lift: { now: 142, then: 146 }, reached: { now: 142, then: 187 }, level: 2600 }), false); // not worth a reset
  assert.equal(detours({ daedalus, levels: {}, lift: { now: 142, then: 146 }, reached: { now: 142, then: 291 }, level: 2600 }), false);
  assert.equal(detours({ daedalus: { ...daedalus, favor: 250, favorGain: 40 }, levels, lift: { now: 142, then: 146 }, reached: { now: 142, then: 291 }, level: 2600 }), false); // the donations are near
  // Before Daedalus invites: once the hacking level is close and the augmentations are collected.
  const before = { ...daedalus, joined: false };
  assert.equal(detours({ daedalus: before, levels, lift: { now: 142, then: 146 }, reached: { now: 142, then: 291 }, level: 2100, installed: 48, required: 31 }), true);
  assert.equal(detours({ daedalus: before, levels, lift: { now: 142, then: 146 }, reached: { now: 142, then: 291 }, level: 1500, installed: 48, required: 31 }), false);
  assert.equal(detours({ daedalus: before, levels, lift: { now: 142, then: 146 }, reached: { now: 142, then: 291 }, level: 2100, installed: 20, required: 31 }), false);
});

test('daedalusOpen: Daedalus holds installs back only until its red pill is installed', () => {
  assert.equal(daedalusOpen(true, ['BitWire']), true);
  assert.equal(daedalusOpen(false, ['BitWire']), false);
  assert.equal(daedalusOpen(true, ['BitWire', RED_PILL]), false); // the rest of the run waits for the hacking level
  const joinedAgain = { joined: daedalusOpen(true, [RED_PILL]), favor: 241, favorGain: 7, favorNeeded: 150 };
  assert.equal(shouldInstall({ names: ['a'], minutes: 60, daedalus: joinedAgain, installed: 64, required: 30, gain: Math.log(1.5) }), true);
  assert.equal(installState({ install: false, daedalus: joinedAgain, installed: 64, required: 30 }), '');
});
