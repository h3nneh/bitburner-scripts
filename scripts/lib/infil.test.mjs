import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOCATIONS, chooseTarget, demand, difficulty, nextTier, overheadAfter, pace, repOf, solve, standing } from './infil.js';

// Replays keys against the rules of the game's grid minigames: the cursor wraps around.
const walk = ({ x, y, width, height }, keys) =>
  keys.reduce(
    (at, key) => {
      const [dx, dy] = { a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[key] ?? [0, 0];
      const next = { x: (at.x + dx + width) % width, y: (at.y + dy + height) % height };
      return { ...next, picked: key === ' ' ? [...at.picked, `${next.x},${next.y}`] : at.picked };
    },
    { x, y, picked: [] },
  ).picked;

test('solve waits during the countdown and on the pages without a game', () => {
  assert.deepEqual(solve({ count: 3 }), { kind: 'countdown', keys: [] });
  assert.deepEqual(solve({}), { kind: 'idle', keys: [] });
});

test('solve strikes only while the guard is distracted', () => {
  assert.deepEqual(solve({ phase: 0, guardingTime: 900 }).keys, []);
  assert.deepEqual(solve({ phase: 1, guardingTime: 900 }), { kind: 'slash', keys: [' '] });
  assert.deepEqual(solve({ phase: 2, guardingTime: 900 }).keys, []);
});

test('solve closes the brackets from the inside out and skips those already closed', () => {
  assert.deepEqual(solve({ left: '[<({', right: '' }), { kind: 'bracket', keys: ['}', ')', '>', ']'] });
  assert.deepEqual(solve({ left: '[<({', right: '})' }).keys, ['>', ']']);
});

test('solve enters the rest of the cheat code', () => {
  assert.deepEqual(solve({ code: ['↑', '←', '↓', '→'], index: 1 }), { kind: 'cheat', keys: ['a', 's', 'd'] });
});

test('solve walks the short way to the positive word', () => {
  const choices = ['cruel', 'bossy', 'kind', 'aloof', 'picky', 'grumpy'];
  assert.deepEqual(solve({ choices, correctIndex: 2, index: 0 }), { kind: 'bribe', keys: ['w', 'w', ' '] });
  assert.deepEqual(solve({ choices, correctIndex: 5, index: 0 }).keys, ['s', ' ']);
  assert.deepEqual(solve({ choices, correctIndex: 2, index: 2 }).keys, [' ']);
});

test('solve types what is left of the backward text', () => {
  assert.deepEqual(solve({ answer: 'BIT APP', guess: 'BI' }), { kind: 'backward', keys: ['T', ' ', 'A', 'P', 'P'] });
});

test('solve cuts exactly the wires that have to be cut', () => {
  assert.deepEqual(solve({ wires: [{}, {}, {}, {}], wiresToCut: new Set([2, 0]), cutWires: [false, false, false, false] }), { kind: 'wires', keys: ['1', '3'] });
});

test('solve picks the wanted symbols of the grid in their order', () => {
  const grid = [['A1', 'B2', 'C3'], ['D4', 'E5', 'F6'], ['07', '18', '29']];
  const stage = { grid, answers: ['E5', '29', 'A1', 'A1'], currentAnswerIndex: 1, x: 1, y: 1 };
  const { kind, keys } = solve(stage);
  assert.equal(kind, 'cyberpunk');
  assert.deepEqual(walk({ x: 1, y: 1, width: 3, height: 3 }, keys), ['2,2', '0,0', '0,0']);
  assert.ok(keys.length <= 7);
});

test('solve marks every mine once the field is hidden, and nothing before', () => {
  const minefield = [[true, false, false], [false, false, true], [false, true, false]];
  const empty = minefield.map((row) => row.map(() => false));
  assert.deepEqual(solve({ minefield, answer: empty, memoryPhase: true, x: 0, y: 0 }), { kind: 'mines', keys: [] });
  const picked = walk({ x: 0, y: 0, width: 3, height: 3 }, solve({ minefield, answer: empty, memoryPhase: false, x: 0, y: 0 }).keys);
  assert.deepEqual(picked.toSorted(), ['0,0', '1,2', '2,1']);
  const half = [[true, false, false], [false, false, false], [false, false, false]];
  assert.deepEqual(walk({ x: 0, y: 0, width: 3, height: 3 }, solve({ minefield, answer: half, memoryPhase: false, x: 0, y: 0 }).keys).toSorted(), ['1,2', '2,1']);
});

test('difficulty falls with the combat stats, charisma and intelligence', () => {
  assert.equal(difficulty({ security: 3.2, stats: 0, intelligence: 0 }), 3.2);
  assert.ok(Math.abs(difficulty({ security: 6, stats: 1287, intelligence: 112 }) - (6 - 1287 ** 0.9 / 250 - 0.07)) < 1e-9);
  assert.equal(difficulty({ security: 3, stats: 1e6, intelligence: 0 }), 0);
});

test('repOf follows the formula of the game', () => {
  const ecorp = { levels: 37, security: 17.02 };
  const expected = 4 ** 1.1 * 17.02 ** 1.1 * 0.2 * 30 * 37 * 1.005 ** 37;
  assert.ok(Math.abs(repOf(ecorp, 0) - expected) < 1e-6);
  assert.ok(repOf({ levels: 10, security: 3.2 }, 0) < repOf({ levels: 10, security: 3.2 }, 0) + 1);
  assert.ok(repOf({ levels: 10, security: 3.2 }, 800) < repOf({ levels: 10, security: 3.2 }, 0));
});

test('demand is full on a rested market and gone after too many floors', () => {
  assert.equal(demand(0), 1);
  assert.ok(Math.abs(demand(10) - 0.9) < 1e-9);
  assert.equal(demand(40), 0);
});

test('pace finds the time between two starts that pays most per second', () => {
  const quick = pace({ levels: 10, busy: 0 });
  const long = pace({ levels: 37, busy: 0 });
  assert.ok(quick.seconds > 15 && quick.seconds < 35, String(quick.seconds));
  assert.ok(long.seconds > 50 && long.seconds < 75, String(long.seconds));
  assert.ok(long.part > 0.6 && long.part < 0.9);
  assert.ok(long.floors > 0.4 && long.floors < 0.5, String(long.floors));
  assert.equal(pace({ levels: 10, busy: 200 }).seconds, 200);
  assert.ok(pace({ levels: 10, busy: 200 }).part > 0.99);
});

test('chooseTarget takes the location that pays most among those that are not too secure', () => {
  const start = chooseTarget({ stats: 5, intelligence: 119, city: 'Sector-12', canTravel: true });
  assert.equal(start.name, 'CompuTek');
  assert.equal(chooseTarget({ stats: 5, intelligence: 119, city: 'Sector-12', canTravel: false }).name, "Joe's Guns");
  assert.equal(chooseTarget({ stats: 20000, intelligence: 119, city: 'Sector-12', canTravel: true }).name, 'ECorp');
  assert.equal(chooseTarget({ stats: 0, intelligence: 0, city: 'Chongqing', canTravel: false }), null);
  assert.ok(start.rate > 0 && start.period > 0);
});

test('chooseTarget never plans a pause longer than the market asks for, however long a run takes', () => {
  const nwo = chooseTarget({ stats: 3000, intelligence: 0, city: 'Volhaven', canTravel: true, overhead: 4 });
  const market = pace({ levels: 50, busy: 0 });
  assert.equal(nwo.name, 'NWO');
  assert.equal(nwo.period, market.seconds);
  const unhurried = (repOf({ levels: 50, security: 8.53 }, 0) * market.floors) / 50;
  assert.ok(nwo.rate < unhurried && nwo.rate > 0.9 * unhurried, `${nwo.rate} of ${unhurried}`);
  const slow = chooseTarget({ stats: 3000, intelligence: 0, city: 'Volhaven', canTravel: true, overhead: 60 });
  assert.equal(slow.period, market.seconds);
  assert.ok(slow.rate < nwo.rate);
  const quick = chooseTarget({ stats: 5, intelligence: 119, city: 'Sector-12', canTravel: true, overhead: 4 });
  assert.equal(quick.period, pace({ levels: 15, busy: 0 }).seconds);
  assert.ok(Math.abs(quick.rate - (repOf({ levels: 15, security: 3.59 }, 119) * pace({ levels: 15, busy: 0 }).floors) / 15) < 1e-9);
});

test('overheadAfter follows the measured runs slowly and never falls below zero', () => {
  const floors = overheadAfter({ overhead: 0, seconds: 100, levels: 15 }) - overheadAfter({ overhead: 0, seconds: 100, levels: 16 });
  assert.ok(floors > 0.2 && floors < 0.5, String(floors)); // a fifth of the seconds one floor takes
  const base = 15 * 5 * floors; // what the floors of the run take
  assert.ok(Math.abs(overheadAfter({ overhead: 4, seconds: base + 4, levels: 15 }) - 4) < 1e-9);
  assert.ok(Math.abs(overheadAfter({ overhead: 4, seconds: base + 14, levels: 15 }) - 6) < 1e-9);
  assert.equal(overheadAfter({ overhead: 0, seconds: 1, levels: 15 }), 0);
  assert.ok(overheadAfter({ overhead: 10, seconds: 1, levels: 15 }) < 10);
});

test('LOCATIONS knows every city of the game', () => {
  assert.deepEqual([...new Set(LOCATIONS.map(([, city]) => city))].toSorted(), ['Aevum', 'Chongqing', 'Ishima', 'New Tokyo', 'Sector-12', 'Volhaven']);
  assert.equal(LOCATIONS.length, 35);
});

test('standing tells a won infiltration from one that goes on and one that was lost', () => {
  assert.equal(standing({ clearSubscription: () => {}, stage: { count: 2 }, gameStartTimestamp: 5 }), 'running');
  assert.equal(standing({ clearSubscription: null, stage: {}, gameStartTimestamp: 5 }), 'won');
  assert.equal(standing({ clearSubscription: null, stage: { count: 3 }, gameStartTimestamp: 5 }), 'lost');
});

test('nextTier names the nearest target that pays clearly more and the stats it asks for', () => {
  const low = nextTier({ stats: 420, intelligence: 0 });
  assert.ok(low.stats > 420);
  assert.ok(chooseTarget({ stats: low.stats, intelligence: 0, city: 'Sector-12', canTravel: true }).rate >= 1.2 * chooseTarget({ stats: 420, intelligence: 0, city: 'Sector-12', canTravel: true }).rate);
  // Nothing below it pays that much more.
  assert.ok(chooseTarget({ stats: low.stats - 5, intelligence: 0, city: 'Sector-12', canTravel: true }).rate < 1.2 * chooseTarget({ stats: 420, intelligence: 0, city: 'Sector-12', canTravel: true }).rate);
  assert.equal(nextTier({ stats: 1e9, intelligence: 0 }), null);
});
