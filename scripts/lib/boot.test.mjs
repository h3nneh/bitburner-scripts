import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bootStep } from './boot.js';

const fresh = { ram: 8, money: 1000, casino: 'open', upgrade: 'open' };

test('a fresh game earns the trip to the casino with crime first', () => {
  assert.equal(bootStep(fresh), 'crime');
  assert.equal(bootStep({ ...fresh, money: 150e3 }), 'crime');
});

test('with the money for the trip the casino is next, then home RAM as long as it is sold', () => {
  assert.equal(bootStep({ ...fresh, money: 250e3 }), 'casino');
  assert.equal(bootStep({ ...fresh, money: 1e10, casino: 'done' }), 'ram');
  assert.equal(bootStep({ ...fresh, ram: 512, money: 8e9, casino: 'done' }), 'ram');
});

test('the suite starts once home is big, or as soon as nothing more can be bought', () => {
  assert.equal(bootStep({ ...fresh, ram: 2048, money: 5e9, casino: 'done' }), 'main');
  assert.equal(bootStep({ ...fresh, ram: 256, money: 1e6, casino: 'done', upgrade: 'closed' }), 'main');
  assert.equal(bootStep({ ram: 64, money: 5e6, casino: 'open', upgrade: 'open' }), 'main'); // a later start: main.js does all this itself
});

test('a casino that cannot be won falls back to what home RAM the money buys', () => {
  assert.equal(bootStep({ ...fresh, money: 3e6, casino: 'failed' }), 'ram');
  assert.equal(bootStep({ ...fresh, ram: 16, money: 1e6, casino: 'failed', upgrade: 'closed' }), 'crime'); // too small for the suite: earn more
  assert.equal(bootStep({ ...fresh, ram: 32, money: 1e6, casino: 'failed', upgrade: 'closed' }), 'main');
});
