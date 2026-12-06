import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRAGMENTS } from './stanekdefs.js';
import { BOOSTER, addSample, afterCharge, chargeGain, chargeList, coreBonus, fragmentEffects, giftEffect, nodePowerOf, pickCharge, typeEffect } from './stanek.js';

const close = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const withDef = (f) => ({ ...FRAGMENTS.find((d) => d.id === f.id), ...f });

// ns.stanek.activeFragments() in BitNode 12.37 (StaneksGiftPowerMultiplier 1.02^37), the first-fit
// layout of the old act/stanek.js, 30 game minutes after an install. chargedEffect is the game's own.
const NODE_POWER = 2.08068509059002;
const ACTIVE = [
  { id: 0, x: 0, y: 0, rotation: 0, highestCharge: 614, numCharge: 665.8816164495177, chargedEffect: 1.3136572804739985 },
  { id: 1, x: 2, y: 0, rotation: 1, highestCharge: 614, numCharge: 654.5758346905545, chargedEffect: 1.313282088964756 },
  { id: 5, x: 4, y: 0, rotation: 0, highestCharge: 614, numCharge: 681.3231881107515, chargedEffect: 1.4084083585992144 },
  { id: 6, x: 7, y: 0, rotation: 1, highestCharge: 614, numCharge: 670.4150040716632, chargedEffect: 1.6276121305216877 },
  { id: 7, x: 3, y: 1, rotation: 3, highestCharge: 614, numCharge: 664.3902687296475, chargedEffect: 1.1724844710082183 },
  { id: 25, x: 5, y: 1, rotation: 3, highestCharge: 614, numCharge: 696.5219869706924, chargedEffect: 1.1730548212373275 },
  { id: 30, x: 0, y: 2, rotation: 1, highestCharge: 614, numCharge: 679.7880700325784, chargedEffect: 1.138208728804009 },
  { id: 28, x: 2, y: 3, rotation: 1, highestCharge: 614, numCharge: 680.4576547231292, chargedEffect: 1.7602003192070494 },
  { id: 100, x: 3, y: 4, rotation: 2, highestCharge: 0, numCharge: 0, chargedEffect: 1 },
  { id: 100, x: 5, y: 4, rotation: 2, highestCharge: 0, numCharge: 0, chargedEffect: 1 },
  { id: 105, x: 0, y: 4, rotation: 1, highestCharge: 0, numCharge: 0, chargedEffect: 1 },
].map(withDef);

test('giftEffect is the formula of CotMG/formulas/effect.ts', () => {
  close(giftEffect(614, 665.8816164495177, 1, 1, NODE_POWER), 1.3136572804739985);
  assert.equal(giftEffect(0, 0, 1, 1, NODE_POWER), 1);
  close(giftEffect(99, 4, 2, 1.1, 1), 1 + (Math.log(100) / 60) * 2 * 1.1);
});

test('fragmentEffects reproduces the effects the game reports, boosters included', () => {
  const effects = fragmentEffects(ACTIVE, NODE_POWER);
  assert.equal(effects.length, 8);
  effects.forEach((e) => close(e.effect, ACTIVE.find((f) => f.x === e.x && f.y === e.y).chargedEffect));
  assert.ok(effects.some((e) => e.boosters > 0)); // the fixture covers the booster product
});

test('typeEffect multiplies the effects of one type: the gift part of the hacking multiplier', () => {
  const effects = fragmentEffects(ACTIVE, NODE_POWER);
  close(typeEffect(effects, 6), 1.3136572804739985 * 1.313282088964756);
  assert.equal(typeEffect(effects, 12), 1);
});

test('afterCharge follows StaneksGift.charge: the charge mass is kept when the record rises', () => {
  assert.deepEqual(afterCharge({ highestCharge: 0, numCharge: 0 }, 100), { highestCharge: 100, numCharge: 1 });
  assert.deepEqual(afterCharge({ highestCharge: 100, numCharge: 3 }, 50), { highestCharge: 100, numCharge: 3.5 });
  assert.deepEqual(afterCharge({ highestCharge: 100, numCharge: 3 }, 400), { highestCharge: 400, numCharge: 1.75 });
});

test('coreBonus is 1 + (cores - 1) / 16', () => {
  assert.equal(coreBonus(1), 1);
  assert.equal(coreBonus(5), 1.25);
});

test('chargeGain: a bigger record beats more of the same charges, an unwanted type gains nothing', () => {
  const f = { highestCharge: 600, numCharge: 2000, power: 1, boost: 1.1 ** 4, type: 6 };
  const big = chargeGain(f, 50000, 1, NODE_POWER);
  const small = chargeGain(f, 600, 1, NODE_POWER);
  assert.ok(big > 0 && small > 0 && big > 10 * small);
  assert.equal(chargeGain(f, 50000, 0, NODE_POWER), 0);
});

const stat = (over) => ({ x: 0, y: 0, type: 6, power: 1, boost: 1, highestCharge: 0, numCharge: 0, ...over });

test('pickCharge chooses the charge of the highest weighted gain, null when it is too small', () => {
  const weights = { 6: 1, 3: 0.15 };
  const stats = [stat({ x: 0, highestCharge: 50000, numCharge: 30 }), stat({ x: 4, highestCharge: 100, numCharge: 900 }), stat({ x: 8, type: 3, power: 1.3 })];
  assert.deepEqual(pickCharge(stats, 50000, weights, NODE_POWER), { x: 4, y: 0 });
  assert.deepEqual(pickCharge([stats[0], stats[2]], 50000, weights, NODE_POWER), { x: 8, y: 0 }); // first charge of the speed fragment
  assert.equal(pickCharge([stats[0]], 10, weights, NODE_POWER), null);
  assert.equal(pickCharge([], 50000, weights, NODE_POWER), null);
});

test('chargeList repeats each wanted fragment by its weighted share, spread over the list', () => {
  const weights = { 6: 1, 3: 0.15 };
  const stats = [stat({ x: 0, boost: 1.1 ** 8 }), stat({ x: 4, boost: 1.1 ** 3 }), stat({ x: 8, type: 3, power: 1.3, boost: 1.1 ** 2 }), stat({ x: 9, type: 14 })];
  const list = chargeList(stats, weights);
  const count = (x) => list.filter((r) => r.x === x).length;
  assert.equal(count(9), 0); // no weight, no charge
  assert.equal(count(8), 1);
  assert.ok(count(0) >= count(4) && count(4) >= 4, JSON.stringify(list));
  assert.notDeepEqual(list.slice(0, 2), [{ x: 0, y: 0 }, { x: 0, y: 0 }]); // interleaved
  assert.deepEqual(list[0], { x: 0, y: 0 });
});

test('chargeList without weighted fragments charges every stat fragment once', () => {
  assert.deepEqual(chargeList([stat({ x: 1, type: 14 }), stat({ x: 2, type: BOOSTER })], { 6: 1 }), [{ x: 1, y: 0 }]);
});

test('nodePowerOf reads the BitNode power back from a charged fragment, 1 while none is charged', () => {
  close(nodePowerOf(ACTIVE), NODE_POWER, 1e-9);
  assert.equal(nodePowerOf(ACTIVE.map((f) => ({ ...f, highestCharge: 0, numCharge: 0, chargedEffect: 1 }))), 1);
});

test('addSample keeps one sample per interval and the newest entries', () => {
  const a = addSample([], [10, 5, 1.5], 2, 3);
  assert.deepEqual(a, [[10, 5, 1.5]]);
  assert.equal(addSample(a, [11, 6, 1.6], 2, 3), a); // too soon
  const b = [[1], [3], [5]].reduce((list, s) => addSample(list, s, 2, 3), a);
  assert.deepEqual(b, [[1], [3], [5]]); // a new BitNode starts at a smaller clock
  assert.deepEqual(addSample(b, [7], 2, 3), [[3], [5], [7]]);
});
