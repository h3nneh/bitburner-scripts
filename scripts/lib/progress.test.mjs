import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROGRAM_PRICES, PROGRAMS, cityToVisit, homeRamCost, invitesToAccept, nextPurchase, worthIt } from './progress.js';

const costOf = (name) => ({ 'BruteSSH.exe': 5e5, 'FTPCrack.exe': 1.5e6 })[name] ?? 1e9;

test('nextPurchase buys the router first, then programs in order', () => {
  assert.equal(nextPurchase({ hasTor: false, owned: [], money: 1e5, costOf }), null);
  assert.equal(nextPurchase({ hasTor: false, owned: [], money: 2e5, costOf }), 'tor');
  assert.equal(nextPurchase({ hasTor: true, owned: [], money: 6e5, costOf }), 'BruteSSH.exe');
  assert.equal(nextPurchase({ hasTor: true, owned: ['BruteSSH.exe'], money: 6e5, costOf }), null);
  assert.equal(nextPurchase({ hasTor: true, owned: ['BruteSSH.exe'], money: 2e6, costOf }), 'FTPCrack.exe');
  const all = ['BruteSSH.exe', 'FTPCrack.exe', 'relaySMTP.exe', 'HTTPWorm.exe', 'SQLInject.exe'];
  assert.equal(nextPurchase({ hasTor: true, owned: all, money: 1e12, costOf }), 'Formulas.exe');
  assert.equal(nextPurchase({ hasTor: true, owned: [...all, 'Formulas.exe'], money: 1e12, costOf }), null);
});

test('worthIt compares a price with a share of the money', () => {
  assert.equal(worthIt(50, 100, 0.5), true);
  assert.equal(worthIt(51, 100, 0.5), false);
  assert.equal(worthIt(Infinity, 1e30, 1), false);
});

test('invitesToAccept takes every ordinary faction and only wanted, compatible city factions', () => {
  const invites = ['CyberSec', 'Sector-12', 'Volhaven', 'Aevum'];
  assert.deepEqual(invitesToAccept(invites, [], ['Sector-12', 'Volhaven']), ['CyberSec', 'Sector-12']);
  assert.deepEqual(invitesToAccept(invites, ['Aevum'], ['Sector-12', 'Volhaven']), ['CyberSec', 'Sector-12']);
  assert.deepEqual(invitesToAccept(invites, ['Chongqing'], ['Sector-12', 'Volhaven']), ['CyberSec']);
  assert.deepEqual(invitesToAccept(invites, [], ['Volhaven']), ['CyberSec', 'Volhaven']);
});

test('cityToVisit picks a city whose faction is wanted, affordable and compatible', () => {
  const base = { money: 1e9, joined: [], wanted: ['Aevum', 'Ishima'], city: 'Sector-12', hacking: 100 };
  assert.equal(cityToVisit(base), 'Aevum');
  assert.equal(cityToVisit({ ...base, joined: ['Aevum'] }), null);
  assert.equal(cityToVisit({ ...base, wanted: ['Ishima'] }), 'Ishima');
  assert.equal(cityToVisit({ ...base, wanted: ['Ishima'], money: 1e6 }), null);
  assert.equal(cityToVisit({ ...base, wanted: ['Ishima'], joined: ['Sector-12'] }), null);
  assert.equal(cityToVisit({ ...base, wanted: ['Aevum'], city: 'Aevum' }), null);
  assert.equal(cityToVisit({ ...base, wanted: ['Tian Di Hui'], money: 2e6 }), 'Chongqing');
  assert.equal(cityToVisit({ ...base, wanted: ['Tian Di Hui'], city: 'Ishima' }), null);
});

test('the darkweb prices and the price of home RAM are known without asking the game', () => {
  assert.ok(PROGRAMS.every((name) => PROGRAM_PRICES[name] > 0));
  assert.equal(PROGRAM_PRICES['SQLInject.exe'], 250e6);
  assert.equal(Math.round(homeRamCost(8) / 1e3), 1010); // 8 GB -> 16 GB: about a million
  assert.ok(Math.abs(homeRamCost(1024) / 3.18e9 - 1) < 0.02);
  assert.equal(homeRamCost(8, 2), 2 * homeRamCost(8));
});
