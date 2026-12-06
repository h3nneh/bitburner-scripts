import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOOSTER, chargeable, placementOrder, spots } from './stanek.js';

const fragment = (id, type, over = {}) => ({ id, type, power: 1, limit: 1, shape: [[true]], ...over });

test('placementOrder puts the wanted stat fragments first, in priority order, boosters apart', () => {
  const fragments = [fragment(100, BOOSTER), fragment(25, 14), fragment(5, 3), fragment(0, 6), fragment(1, 6), fragment(10, 7)];
  assert.deepEqual(placementOrder(fragments, [6, 3, 14]), { stats: [0, 1, 5, 25], boosters: [100] });
});

test('spots lists every position and rotation of the gift', () => {
  const list = spots(2, 3);
  assert.equal(list.length, 2 * 3 * 4);
  assert.deepEqual(list[0], [0, 0, 0]);
  assert.deepEqual(list.at(-1), [1, 2, 3]);
});

test('chargeable lists stat fragments, least charged first', () => {
  const active = [{ x: 0, y: 0, type: 6, numCharge: 5 }, { x: 2, y: 0, type: BOOSTER, numCharge: 0 }, { x: 3, y: 1, type: 3, numCharge: 1 }];
  assert.deepEqual(chargeable(active), [{ x: 3, y: 1 }, { x: 0, y: 0 }]);
});
