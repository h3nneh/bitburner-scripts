import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPACING_MS, STEP_MS, jobs, slotsFor, waveSpan, spareSlots, allocate, appraise, buildPool, delays, planWave, poolSize, rankTargets, score, waveSize, needsXp, xpShare, xpTarget, trainerPlan, xpPhase } from './plan.js';

const server = (over = {}) => ({
  host: 'x', root: true, maxRam: 16, usedRam: 0, maxMoney: 1e6, money: 1e6, sec: 5, minSec: 5, reqHack: 1, ports: 0, ...over,
});
const tools = (perThread = 0.01, growPerDouble = 10) => ({
  perThread,
  growThreads: (mult) => Math.log2(mult) * growPerDouble,
});

const intel = (over = {}) => ({ ...tools(0.01, 10), weakenTime: 10000, ...over });

test('appraise is the steady income of a prepared target', () => {
  const value = appraise(server(), 67, intel());
  assert.equal(value, (0.5 * 1e6) / 10000);
  assert.equal(appraise(server(), 670, intel({ slots: 10 })), (10 * 0.5 * 1e6) / 10000);
  assert.equal(appraise(server(), 670, intel({ slots: 2 })), (2 * 0.5 * 1e6) / 10000);
  assert.equal(appraise(server(), 2, intel()), 0);
});

test('appraise discounts targets that take long to prepare', () => {
  const ready = appraise(server(), 100, intel());
  const drained = appraise(server({ money: 1e3 }), 100, intel());
  const hopeless = appraise(server({ money: 1 }), 10, intel({ growThreads: (mult) => Math.log2(mult) * 5000 }));
  assert.ok(drained < ready && drained > 0);
  assert.equal(hopeless, 0);
});

test('rankTargets keeps rooted money servers within half the hacking level, best value first', () => {
  const servers = [
    server({ host: 'poor', maxMoney: 1e3 }),
    server({ host: 'rich', maxMoney: 1e9 }),
    server({ host: 'slow', maxMoney: 1e12, money: 1 }),
    server({ host: 'hard', maxMoney: 1e12, reqHack: 80 }),
    server({ host: 'locked', maxMoney: 1e12, root: false }),
    server({ host: 'empty', maxMoney: 0 }),
  ];
  const intelFor = (s) => intel(s.host === 'slow' ? { growThreads: (mult) => Math.log2(mult) * 1e6 } : {});
  assert.deepEqual(rankTargets(servers, 100, 1000, intelFor).map((s) => s.host), ['rich', 'poor', 'slow']);
  assert.deepEqual(rankTargets(servers, 160, 1000, intelFor).map((s) => s.host), ['hard', 'rich', 'poor', 'slow']);
  assert.ok(rankTargets(servers, 100, 1000, intelFor)[0].value > 0);
});

test('rankTargets allows level 1 servers at hacking level 1', () => {
  assert.equal(rankTargets([server()], 1, 100, () => intel()).length, 1);
});

test('score prefers money and penalises security and level', () => {
  assert.ok(score(server({ maxMoney: 2e6 })) > score(server()));
  assert.ok(score(server({ minSec: 50, reqHack: 100 })) < score(server()));
});

test('buildPool counts whole threads on rooted servers after the reserve', () => {
  const pool = buildPool(
    [server({ host: 'home', maxRam: 8, usedRam: 1 }), server({ host: 'a', maxRam: 16, usedRam: 2 }), server({ host: 'b', root: false }), server({ host: 'c', maxRam: 0 })],
    { home: 6 },
  );
  assert.deepEqual(pool, [{ host: 'home', threads: 1 }, { host: 'a', threads: 8 }]);
  assert.equal(poolSize(pool), 9);
  assert.deepEqual(buildPool([server({ host: 'home', maxRam: 8, usedRam: 7 })], { home: 2 }), []);
  const busy = server({ host: 'home', maxRam: 128, usedRam: 90, workerRam: 60 });
  assert.deepEqual(buildPool([busy], { home: 64 }), [{ host: 'home', threads: 2 }]);
  assert.deepEqual(buildPool([{ ...busy, workerRam: 64 }], { home: 64 }), []);
  assert.equal(poolSize([]), 0);
});

test('allocate spreads threads over hosts and returns the rest without mutating', () => {
  const pool = Object.freeze([Object.freeze({ host: 'a', threads: 3 }), Object.freeze({ host: 'b', threads: 5 })]);
  const { placed, rest } = allocate(pool, 4);
  assert.deepEqual(placed, [{ host: 'a', threads: 3 }, { host: 'b', threads: 1 }]);
  assert.deepEqual(rest, [{ host: 'b', threads: 4 }]);
  assert.deepEqual(allocate(pool, 100).rest, []);
  assert.deepEqual(allocate(pool, 0), { placed: [], rest: [...pool] });
});

test('planWave weakens first when security is high, then grows with cover', () => {
  const wave = planWave(server({ sec: 15, money: 5e5 }), 300, tools());
  assert.equal(wave.kind, 'prep');
  assert.equal(wave.h, 0);
  assert.equal(wave.g, 10);
  assert.equal(wave.w, 200 + 1);
});

test('planWave prep never exceeds the budget', () => {
  const wave = planWave(server({ sec: 15, money: 1 }), 50, tools());
  assert.deepEqual(wave, { kind: 'prep', h: 0, g: 0, w: 50, count: 1 });
  const grow = planWave(server({ money: 1 }), 27, tools());
  assert.deepEqual(grow, { kind: 'prep', h: 0, g: 25, w: 2, count: 1 });
});

test('planWave attacks a prepared server with hack, regrow and weaken', () => {
  const wave = planWave(server(), 67, tools(0.01, 10));
  assert.equal(wave.kind, 'attack');
  assert.equal(wave.count, 1);
  assert.equal(wave.h, 50);
  assert.equal(wave.g, Math.ceil(10 * 1.25));
  assert.equal(wave.w, Math.ceil((50 * 0.002 + wave.g * 0.004) / 0.05));
});

test('planWave steals less when the budget is small and idles when nothing fits', () => {
  const small = planWave(server(), 12, tools(0.01, 10));
  assert.equal(small.kind, 'attack');
  assert.ok(waveSize(small) <= 12);
  assert.ok(small.h >= 1);
  assert.deepEqual(planWave(server(), 2, tools(0.01, 10)), { kind: 'idle', h: 0, g: 0, w: 0, count: 0 });
  assert.equal(planWave(server(), 1000, tools(0)).kind, 'idle');
});

test('planWave fills a small budget with the largest attack that fits', () => {
  const wave = planWave(server(), 56, tools(0.004, 0.2));
  const size = waveSize(wave);
  assert.equal(wave.kind, 'attack');
  assert.ok(size <= 56 && size >= 54, `size ${size}`);
});

test('planWave uses a single thread when one thread already steals a lot', () => {
  const wave = planWave(server(), 1000, tools(0.7, 10));
  assert.equal(wave.h, 1);
  assert.ok(wave.g >= 18);
});

test('planWave stacks several batches when the budget allows, up to the limit', () => {
  const wave = planWave(server(), 670, tools(0.01, 10));
  assert.equal(wave.kind, 'attack');
  assert.ok(wave.count >= 10, JSON.stringify(wave));
  assert.ok(waveSize(wave) <= 670);
  assert.ok(wave.count * wave.h * 0.01 >= 5);
  assert.deepEqual(planWave(server(), 1e9, tools(0.01, 10)), { kind: 'attack', h: 50, g: 13, w: 4, count: 100 });
});

test('planWave prefers many small batches when regrowing is expensive', () => {
  const wave = planWave(server(), 3000, tools(0.001, 400));
  assert.ok(wave.count > 2, JSON.stringify(wave));
  assert.ok(waveSize(wave) <= 3000);
  assert.ok(wave.h * 0.001 < 0.3);
});

test('planWave does not attack while security is clearly raised', () => {
  assert.equal(planWave(server({ sec: 5.5 }), 1000, tools()).kind, 'attack');
  assert.deepEqual(planWave(server({ sec: 7 }), 1000, tools()), { kind: 'prep', h: 0, g: 0, w: 40, count: 1 });
});

test('jobs lists every batch with its delays, prep waves start at once', () => {
  const attack = jobs({ kind: 'attack', h: 5, g: 2, w: 1, count: 2 }, 40000);
  assert.equal(attack.length, 6);
  assert.deepEqual(attack[0], { kind: 'h', threads: 5, delay: 30000, batch: 0 });
  assert.deepEqual(attack[5], { kind: 'w', threads: 1, delay: SPACING_MS + 2 * STEP_MS, batch: 1 });
  assert.deepEqual(jobs({ kind: 'prep', h: 0, g: 3, w: 1, count: 1 }, 40000), [
    { kind: 'g', threads: 3, delay: 0, batch: 0 },
    { kind: 'w', threads: 1, delay: 0, batch: 0 },
  ]);
  assert.deepEqual(jobs({ kind: 'idle', h: 0, g: 0, w: 0, count: 0 }, 40000), []);
});

test('waveSpan is the time from the first to the last landing', () => {
  assert.equal(waveSpan({ kind: 'prep', count: 1 }), 0);
  assert.equal(waveSpan({ kind: 'attack', count: 3 }), 2 * SPACING_MS + 2 * STEP_MS);
  assert.equal(waveSpan({ kind: 'attack', count: 3 }, 10), (2 * SPACING_MS + 2 * STEP_MS) * 10);
});

test('slotsFor is the number of batches that fit into one weaken time', () => {
  assert.equal(slotsFor(10 * SPACING_MS), 10);
  assert.equal(slotsFor(10 * SPACING_MS, 5), 2);
  assert.equal(slotsFor(1), 1);
  assert.equal(slotsFor(1e12), 100);
});

test('planWave launches no more batches than there are slots', () => {
  assert.equal(planWave(server(), 1e9, { ...tools(0.01, 10), slots: 3 }).count, 3);
  assert.equal(planWave(server(), 1e9, { ...tools(0.01, 10), slots: 0 }).kind, 'idle');
});

test('jobs shifts an appended wave behind the ones in flight', () => {
  const list = jobs({ kind: 'attack', h: 1, g: 1, w: 1, count: 1 }, 40000, 1, 5000);
  assert.deepEqual(list.map((j) => j.delay), [35000, 13000 + STEP_MS, 5000 + 2 * STEP_MS]);
});

test('delays land hack, grow and weaken of each batch in order, batches apart', () => {
  const W = 40000;
  const lands = (k) => {
    const d = delays(k, W);
    return [d.h + W / 4, d.g + W * 0.8, d.w + W];
  };
  assert.deepEqual(lands(0), [W, W + STEP_MS, W + 2 * STEP_MS]);
  assert.deepEqual(lands(3), [W + 3 * SPACING_MS, W + 3 * SPACING_MS + STEP_MS, W + 3 * SPACING_MS + 2 * STEP_MS]);
  assert.ok(SPACING_MS > 2 * STEP_MS);
  assert.ok(Object.values(delays(0, W)).every((ms) => ms >= 0));
  assert.equal(delays(2, W, 10).w, (2 * SPACING_MS + 2 * STEP_MS) * 10);
  assert.equal(jobs({ kind: 'attack', h: 1, g: 1, w: 1, count: 2 }, W, 10)[5].delay, (SPACING_MS + 2 * STEP_MS) * 10);
});

test('spareSlots turns a part of the free threads into threads of a bigger script', () => {
  const pool = [{ host: 'home', threads: 100 }, { host: 'a', threads: 16 }, { host: 'b', threads: 3 }];
  assert.deepEqual(spareSlots(pool, 0.5, 4), [{ host: 'a', threads: 3 }]);
  assert.deepEqual(spareSlots(pool, 1, 4), [{ host: 'a', threads: 7 }, { host: 'b', threads: 1 }]);
});

test('xpTarget takes the rooted server whose weakening brings most experience per second', () => {
  const server = (host, reqHack, minSec, root = true) => ({ host, reqHack, minSec, root });
  const servers = [server('home', 1, 1), server('n00dles', 1, 1), server('joesguns', 10, 5), server('max-hardware', 80, 5), server('ecorp', 1200, 33), server('locked', 5, 5, false)];
  assert.equal(xpTarget(servers, 500), 'joesguns');
  assert.equal(xpTarget(servers, 5), 'n00dles');
  assert.equal(xpTarget([server('home', 1, 1)], 500), null);
});

test('xpShare reserves many threads for experience below the level the BitNode asks for, few above', () => {
  const daemon = { host: 'w0r1d_d43m0n', reqHack: 3600 };
  assert.equal(xpShare({ level: 1700, servers: [] }), 0.4);
  assert.equal(xpShare({ level: 2500, servers: [] }), 0.05);
  assert.equal(xpShare({ level: 2500, servers: [daemon] }), 0.7);
  assert.equal(xpShare({ level: 3600, servers: [daemon] }), 0.05);
});

test('needsXp tells whether the hacking level is still below what the BitNode asks for', () => {
  assert.equal(needsXp({ level: 100, servers: [] }), true);
  assert.equal(needsXp({ level: 2500, servers: [] }), false);
});

test('trainerPlan keeps running trainers, tops them up and starts over when the target or the share changes', () => {
  const alive = [{ pid: 1, threads: 60 }, { pid: 2, threads: 40 }];
  // Close enough: nothing to do.
  assert.deepEqual(trainerPlan({ alive, host: 'a', trained: 'a', wanted: 105 }), { keep: alive, stop: [], missing: 0 });
  // The fleet grew: only the difference is started.
  assert.deepEqual(trainerPlan({ alive, host: 'a', trained: 'a', wanted: 300 }), { keep: alive, stop: [], missing: 200 });
  // Far too many (the level is reached, the share dropped): start over with what is wanted.
  assert.deepEqual(trainerPlan({ alive, host: 'a', trained: 'a', wanted: 10 }), { keep: [], stop: alive, missing: 10 });
  // Another server trains better now.
  assert.deepEqual(trainerPlan({ alive, host: 'b', trained: 'a', wanted: 100 }), { keep: [], stop: alive, missing: 100 });
  assert.deepEqual(trainerPlan({ alive: [], host: null, trained: undefined, wanted: 100 }), { keep: [], stop: [], missing: 0 });
  assert.deepEqual(trainerPlan({ alive: [], host: 'a', trained: undefined, wanted: 100 }), { keep: [], stop: [], missing: 100 });
});

test('xpPhase tells how much the hacking experience of this install window is worth', () => {
  const daemon = { host: 'w0r1d_d43m0n', reqHack: 5000 };
  // Far below the level Daedalus asks for, an install will wipe the experience before it counts.
  assert.equal(xpPhase({ level: 1500, servers: [] }), 'far');
  assert.equal(xpPhase({ level: 2000, servers: [] }), 'near');
  assert.equal(xpPhase({ level: 2500, servers: [] }), 'enough');
  // With the red pill installed nothing but the level is left to wait for.
  assert.equal(xpPhase({ level: 2600, servers: [daemon] }), 'last');
  assert.equal(xpPhase({ level: 5000, servers: [daemon] }), 'enough');
  assert.equal(xpShare({ level: 2600, servers: [daemon] }), 0.7);
  assert.equal(xpShare({ level: 1500, servers: [] }), 0.4);
});
