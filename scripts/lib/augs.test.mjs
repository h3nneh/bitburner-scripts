import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HARMONIZER, NFG, RED_PILL, available, gameClock, installState, waitsForGraft, planPurchases, priceStep, shouldInstall, stocksClear, worth } from './augs.js';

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

test('shouldInstall gives up young Daedalus reputation for a big batch', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const young = { joined: true, favor: 0, favorGain: 40, favorNeeded: 168 };
  assert.equal(shouldInstall({ names, minutes: 1, daedalus: young }), true);
  assert.equal(shouldInstall({ names: names.slice(1), minutes: 1, daedalus: young }), false);
  assert.equal(shouldInstall({ names, minutes: 1, daedalus: { ...young, favorGain: 100 } }), false);
  assert.equal(shouldInstall({ names, minutes: 1, daedalus: { ...young, favor: 168, favorGain: 10 } }), false);
});

test('gameClock adds up compressed game time and ignores the time the game was closed', () => {
  const start = gameClock({ state: null, reset: 5, now: 1000, speed: 25 });
  assert.deepEqual(start, { reset: 5, at: 1000, minutes: 0 });
  const later = gameClock({ state: start, reset: 5, now: 1000 + 60000, speed: 25 });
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
