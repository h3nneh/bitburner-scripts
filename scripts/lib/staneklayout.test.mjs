import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRAGMENTS } from './stanekdefs.js';
import { bestBoosters, boostCounts, footprint, fullAt, layoutScore, outline, placementsOf, searchLayout, sameLayout, validLayout } from './staneklayout.js';

const byId = (id) => FRAGMENTS.find((f) => f.id === id);
const S = byId(0).shape;

test('fullAt follows the game: an S turned once stands upright', () => {
  // Worked out by hand from Fragment.fullAt: rotation 1 reads shape[1 - x][y].
  assert.deepEqual(footprint(S, 1), [[0, 0], [0, 1], [1, 1], [1, 2]]);
  assert.equal(fullAt(S, 1, 0, 1), false);
  assert.equal(fullAt(S, 5, 0, 1), false);
  assert.deepEqual(footprint(S, 0), [[1, 0], [2, 0], [0, 1], [1, 1]]);
  assert.deepEqual(footprint(S, 2), footprint(S, 0)); // an S looks the same upside down
});

test('outline lists the empty cells next to a footprint once each', () => {
  assert.deepEqual(outline([[0, 0]]).toSorted(), [[-1, 0], [0, -1], [0, 1], [1, 0]].toSorted());
  assert.equal(outline(footprint(S, 0)).length, 8); // two of them touch the S twice
});

test('placementsOf keeps every distinct footprint that fits the board', () => {
  const o = byId(21);
  assert.equal(placementsOf(o, 3, 3).length, 4); // four spots, all rotations look alike
  const s = placementsOf(byId(0), 3, 3);
  assert.equal(s.length, 4); // flat at 2 heights, upright at 2 columns
  assert.ok(s.every((p) => p.cells.every((c) => c >= 0 && c < 9)));
  assert.deepEqual(Object.keys(s[0]).toSorted(), ['cells', 'id', 'near', 'power', 'rotation', 'type', 'x', 'y']);
});

const flat = (id, x, y, rotation, width = 4) => {
  const def = byId(id);
  const cells = footprint(def.shape, rotation).map(([cx, cy]) => (y + cy) * width + x + cx);
  return { id, type: def.type, power: def.power, x, y, rotation, cells, near: [] };
};

test('boostCounts counts distinct adjacent boosters per stat fragment', () => {
  const board = { width: 4, height: 4 };
  // Hacking S at the top, a booster below it.
  const stat = { ...flat(0, 0, 0, 0), near: outline(footprint(S, 0)).filter(([x, y]) => x >= 0 && y >= 0 && x < 4 && y < 4).map(([x, y]) => y * 4 + x) };
  const boost = flat(101, 0, 2, 0);
  assert.deepEqual(boostCounts([stat, boost], board), new Map([[stat, 1]]));
  assert.deepEqual(boostCounts([stat], board), new Map([[stat, 0]]));
});

test('layoutScore weighs the logarithm of each effect', () => {
  const stat = { ...flat(0, 0, 0, 0), near: [] };
  const counts = new Map([[stat, 2]]);
  const score = layoutScore(counts, { 6: 1 }, 0.5);
  assert.ok(Math.abs(score - Math.log(1 + 0.5 * 1.1 ** 2)) < 1e-12);
  assert.equal(layoutScore(counts, { 3: 1 }, 0.5), 0); // weight 0 for unwanted types
});

test('searchLayout places the wanted fragments with boosters around them, valid and repeatable', () => {
  const opts = { width: 6, height: 5, fragments: FRAGMENTS, weights: { 6: 1 }, reference: 0.5, rounds: 200, seed: 1 };
  const found = searchLayout(opts);
  assert.ok(validLayout(found.fragments, opts.width, opts.height, FRAGMENTS));
  assert.deepEqual(found.fragments.filter((f) => f.id < 100).map((f) => f.id).toSorted(), [0, 1]);
  // Exhaustive search over every pair of spots with the exact fill: 1.02243 (2 and 4 boosters).
  assert.ok(found.score > 1.0203, JSON.stringify(found));
  assert.deepEqual(searchLayout(opts), found);
});

test('searchLayout keeps types without weight off the board and places no useless booster', () => {
  const found = searchLayout({ width: 5, height: 4, fragments: FRAGMENTS, weights: { 6: 1, 14: 0 }, reference: 0.5, rounds: 30, seed: 1 });
  assert.equal(found.fragments.some((f) => f.id === 25), false);
  const boosters = found.fragments.filter((f) => f.id >= 100).length;
  assert.ok(boosters <= found.boosts.reduce((sum, b) => sum + b.boosters, 0));
});

test('searchLayout surrounds a heavily weighted fragment with boosters', () => {
  const found = searchLayout({ width: 6, height: 5, fragments: FRAGMENTS, weights: { 6: 1, 3: 5 }, reference: 0.5, rounds: 100, seed: 1 });
  assert.ok(found.boosts.find((b) => b.id === 5).boosters >= 2, JSON.stringify(found.boosts));
});

test('bestBoosters finds the exact fill: 8 and 3 boosters around the best pair of an 8 x 7 gift', () => {
  const [width, height] = [8, 7];
  const at = (id, x, y, rotation) => placementsOf(byId(id), width, height).find((p) => p.x === x && p.y === y && p.rotation === rotation);
  const boosters = FRAGMENTS.filter((f) => f.id >= 100).flatMap((f) => placementsOf(f, width, height));
  const ctx = { width, height, weights: { 6: 1 }, reference: 0.5, boosters };
  const fill = bestBoosters([at(0, 2, 2, 0), at(1, 6, 4, 1)], ctx);
  assert.ok(Math.abs(fill.score - Math.log((1 + 0.5 * 1.1 ** 8) * (1 + 0.5 * 1.1 ** 3))) < 1e-9);
  assert.equal(bestBoosters([at(0, 2, 2, 0), at(1, 6, 4, 1)], ctx, fill.score), null); // nothing beats the floor
});

test('validLayout rejects overlaps and fragments off the board', () => {
  assert.equal(validLayout([{ id: 0, x: 0, y: 0, rotation: 0 }, { id: 1, x: 0, y: 0, rotation: 0 }], 4, 4, FRAGMENTS), false);
  assert.equal(validLayout([{ id: 6, x: 1, y: 0, rotation: 0 }], 4, 4, FRAGMENTS), false);
  assert.equal(validLayout([{ id: 6, x: 0, y: 0, rotation: 0 }], 4, 4, FRAGMENTS), true);
  assert.equal(validLayout([{ id: 6, x: 0, y: 0, rotation: 0 }, { id: 6, x: 0, y: 1, rotation: 0 }], 4, 4, FRAGMENTS), false); // limit 1
});

test('sameLayout ignores the order of the fragments', () => {
  const a = [{ id: 0, x: 0, y: 0, rotation: 0 }, { id: 100, x: 3, y: 1, rotation: 2 }];
  assert.equal(sameLayout(a, a.toReversed()), true);
  assert.equal(sameLayout(a, [a[0]]), false);
  assert.equal(sameLayout(a, [a[0], { ...a[1], rotation: 1 }]), false);
});
