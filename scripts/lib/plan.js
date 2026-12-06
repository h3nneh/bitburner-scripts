// Pure planning logic for the hack manager. No ns calls in here, so importing costs no RAM.
// Field names avoid ns function names (hack, grow, weaken, ...) because the game's static
// RAM check charges for those identifiers wherever they appear.

export const THREAD_RAM = 1.75;
const WEAKEN_POWER = 0.05; // security removed by one weaken thread
const GROWS_PER_WEAKEN = 12.5; // one weaken thread covers this many grow threads
const HACKS_PER_WEAKEN = 25;
const SEC_TOLERANCE = 1; // attack only when security is this close to the minimum
const MONEY_READY = 0.9; // ... and money is at least this share of the maximum
const GROW_MARGIN = 1.25; // regrow threads are padded, grow lands on raised security
const MAX_STEAL = 0.9; // one oversized hack thread never plans to take more than this
const STEAL_CAP = 0.5; // a wave takes at most this share of the money
const HORIZON_MS = 60 * 60 * 1000; // preparation longer than this makes a target worthless for now
const MAX_BATCHES = 100;
const FRACTIONS = [0.5, 0.35, 0.25, 0.15, 0.1, 0.05, 0.02]; // steal shares tried besides the largest that fits
export const STEP_MS = 40; // gap between the hack, grow and weaken landings of one batch
export const SPACING_MS = 160; // gap between batches
const IDLE = Object.freeze({ kind: 'idle', h: 0, g: 0, w: 0, count: 0 });

// Money per unit of time: weaken time grows with required level times minimum security.
export const score = (server) => server.maxMoney / (2.5 * server.reqHack * server.minSec + 500);

// RAM that workers may still take on a server. `held` is RAM set aside for other scripts:
// workers only use what lies above it, so their own usage (workerRam) counts against the rest.
const freeRam = (s, held) => (held === undefined ? s.maxRam - s.usedRam : Math.min(s.maxRam - s.usedRam, s.maxRam - held - (s.workerRam ?? 0)));

// Free worker threads per rooted host; reserve is e.g. { home: 64 }.
export const buildPool = (servers, reserve = {}) =>
  servers
    .filter((s) => s.root && s.maxRam > 0)
    .map((s) => ({ host: s.host, threads: Math.floor(Math.max(0, freeRam(s, reserve[s.host])) / THREAD_RAM) }))
    .filter((slot) => slot.threads > 0);

export const poolSize = (pool) => pool.reduce((sum, slot) => sum + slot.threads, 0);

// Takes up to `wanted` threads from the pool: { placed: [{host, threads}], rest: pool }.
export const allocate = (pool, wanted) => {
  const step = (acc, slot) => {
    const take = Math.min(slot.threads, wanted - acc.taken);
    const left = slot.threads - take;
    return {
      taken: acc.taken + take,
      placed: take > 0 ? [...acc.placed, { host: slot.host, threads: take }] : acc.placed,
      rest: left > 0 ? [...acc.rest, { host: slot.host, threads: left }] : acc.rest,
    };
  };
  const { placed, rest } = pool.reduce(step, { taken: 0, placed: [], rest: [] });
  return { placed, rest };
};

const growWithCover = (budget, growWanted) => {
  const g = Math.max(0, Math.min(growWanted, Math.floor(budget / (1 + 1 / GROWS_PER_WEAKEN))));
  return { g, w: Math.ceil(g / GROWS_PER_WEAKEN) };
};

const prepWave = (target, budget, excess, tools) => {
  const fix = Math.min(budget, Math.ceil(excess / WEAKEN_POWER));
  const growWanted = target.money < target.maxMoney ? Math.ceil(tools.growThreads(target.maxMoney / Math.max(target.money, 1))) : 0;
  const cover = growWithCover(budget - fix, growWanted);
  return { kind: 'prep', h: 0, g: cover.g, w: fix + cover.w, count: 1 };
};

const stolenBy = (h, tools) => Math.min(MAX_STEAL, h * tools.perThread);

// One batch: h hack threads, the grow threads to refill and the weaken threads to cover both.
const batchFor = (h, tools) => {
  const g = Math.ceil(tools.growThreads(1 / (1 - stolenBy(h, tools))) * GROW_MARGIN);
  return { h, g, w: Math.ceil(h / HACKS_PER_WEAKEN + g / GROWS_PER_WEAKEN) };
};

const batchSize = (batch) => batch.h + batch.g + batch.w;
export const waveSize = (wave) => batchSize(wave) * (wave.count ?? 1);

// Largest n in [low, high] that fits, for a test that only gets harder as n grows; null if none.
const largestFitting = (low, high, fits) => {
  if (!fits(low)) return null;
  const search = (a, b) => {
    if (a >= b) return a;
    const mid = Math.ceil((a + b) / 2);
    return fits(mid) ? search(mid, b) : search(a, mid - 1);
  };
  return search(low, high);
};

// Batches of one target that can be in flight at the same time: one per spacing over a weaken time.
export const slotsFor = (weakenTime, scale = 1) => Math.max(1, Math.min(MAX_BATCHES, Math.floor(weakenTime / (SPACING_MS * scale))));

// As many batches of h hack threads as fit budget and slots, with the share of the money they take.
const stack = (h, budget, tools) => {
  const batch = batchFor(h, tools);
  const count = Math.min(tools.slots ?? MAX_BATCHES, Math.floor(budget / batchSize(batch)));
  return { ...batch, count, rate: count * stolenBy(h, tools) };
};

const attackWave = (budget, tools) => {
  const most = Math.max(1, Math.floor(STEAL_CAP / tools.perThread));
  const fitting = (tools.slots ?? 1) > 0 ? largestFitting(1, most, (n) => batchSize(batchFor(n, tools)) <= budget) : null;
  if (fitting === null) return IDLE;
  const sizes = FRACTIONS.map((part) => Math.max(1, Math.floor(part / tools.perThread))).filter((h) => h < fitting);
  const best = [fitting, ...sizes].map((h) => stack(h, budget, tools)).reduce((a, b) => (b.rate > a.rate ? b : a));
  return { kind: 'attack', h: best.h, g: best.g, w: best.w, count: best.count };
};

// One wave against `target` with at most `budget` threads.
// Prep: weaken and grow start together, grow lands at 80 % of the weaken time.
// Attack: `count` batches, each landing hack, grow, weaken in that order (see delays).
// tools: { perThread: share of money one hack thread takes, growThreads: multiplier -> threads,
//          weakenTime: ms, optional }.
export const planWave = (target, budget, tools) => {
  const excess = Math.max(0, target.sec - target.minSec);
  if (excess > SEC_TOLERANCE || target.money < target.maxMoney * MONEY_READY) return prepWave(target, budget, excess, tools);
  return tools.perThread > 0 ? attackWave(budget, tools) : IDLE;
};

// Start delays so that batch k lands hack, grow, weaken STEP_MS apart, right after batch k-1.
// Hack takes a quarter and grow four fifths of the weaken time. `scale` stretches the gaps, for a
// game clock that runs faster than real time; `offset` moves the whole wave back.
export const delays = (k, weakenTime, scale = 1, offset = 0) => ({
  h: weakenTime * 0.75 + offset + k * SPACING_MS * scale,
  g: weakenTime * 0.2 + offset + (k * SPACING_MS + STEP_MS) * scale,
  w: offset + (k * SPACING_MS + 2 * STEP_MS) * scale,
});

// The worker starts of a wave: [{ kind: 'h'|'g'|'w', threads, delay, batch }].
export const jobs = (wave, weakenTime, scale = 1, offset = 0) =>
  Array.from({ length: wave.count }, (_, k) => k).flatMap((k) => {
    const wait = wave.kind === 'attack' ? delays(k, weakenTime, scale, offset) : { h: 0, g: 0, w: 0 };
    return ['h', 'g', 'w'].filter((kind) => wave[kind] > 0).map((kind) => ({ kind, threads: wave[kind], delay: wait[kind], batch: k }));
  });

// Time between the first and the last landing of a wave.
export const waveSpan = (wave, scale = 1) => (wave.kind === 'attack' ? ((wave.count - 1) * SPACING_MS + 2 * STEP_MS) * scale : 0);

// Money per ms from steady attack waves, discounted by how long preparation would take.
// intel: tools plus weakenTime in ms.
export const appraise = (target, budget, intel, horizonMs = HORIZON_MS) => {
  const wave = planWave({ ...target, sec: target.minSec, money: target.maxMoney }, budget, intel);
  if (wave.kind !== 'attack') return 0;
  const income = (wave.count * stolenBy(wave.h, intel) * target.maxMoney) / intel.weakenTime;
  const prep = prepWave(target, Infinity, Math.max(0, target.sec - target.minSec), intel);
  const prepMs = Math.ceil((prep.g + prep.w) / budget) * intel.weakenTime;
  return income * Math.max(0, 1 - prepMs / horizonMs);
};

// Hackable targets, best value first; targets without value keep the static score order.
export const rankTargets = (servers, hackLevel, budget, intelFor) => {
  const limit = Math.max(1, hackLevel / 2);
  return servers
    .filter((s) => s.root && s.maxMoney > 0 && s.reqHack <= limit)
    .map((s) => ({ ...s, value: appraise(s, Math.max(1, budget), intelFor(s)) }))
    .toSorted((a, b) => b.value - a.value || score(b) - score(a));
};

// Threads of a script with `ram` GB per thread that fit into `part` of each free slot away from home.
export const spareSlots = (pool, part, ram) =>
  pool
    .filter((slot) => slot.host !== 'home')
    .map((slot) => ({ host: slot.host, threads: Math.floor((slot.threads * THREAD_RAM * part) / ram) }))
    .filter((slot) => slot.threads > 0);

// The server to weaken for hacking experience: experience per thread grows with the security of a
// server, the time with its required level times its security. servers: [{ host, root, reqHack, minSec }].
export const xpTarget = (servers, level) => {
  const perSecond = (s) => (3 + 0.9 * s.minSec) / (2.5 * s.reqHack * s.minSec + 500);
  const open = servers.filter((s) => s.root && s.host !== 'home' && s.reqHack <= level);
  return open.reduce((best, s) => (best === null || perSecond(s) > perSecond(best) ? s : best), null)?.host ?? null;
};

const DAEDALUS_LEVEL = 2500; // hacking level at which Daedalus invites
const LAST_SERVER = 'w0r1d_d43m0n'; // appears with the red pill; hacking it ends the BitNode
const XP_SHARES = { last: 0.7, near: 0.4, far: 0.4, enough: 0.05 };
const XP_NEAR = 0.8; // share of the level asked for from which this install window can reach it

// The hacking level gates both steps to the end of the BitNode, and a thread that only trains earns
// many times the experience of one in a wave. But every install wipes the experience: 'far' below the
// level it only raises the income of this window, 'near' it is what the run waits for, and in the
// 'last' step (the red pill is installed) nothing else is left to wait for.
export const xpPhase = ({ level, servers }) => {
  const last = servers.find((s) => s.host === LAST_SERVER)?.reqHack;
  if (last !== undefined) return level < last ? 'last' : 'enough';
  if (level >= DAEDALUS_LEVEL) return 'enough';
  return level >= DAEDALUS_LEVEL * XP_NEAR ? 'near' : 'far';
};
export const needsXp = (facts) => xpPhase(facts) !== 'enough';
// Share of all threads that train hacking experience.
export const xpShare = (facts) => XP_SHARES[xpPhase(facts)];

const TOP_UP = 0.1; // share of the wanted threads that has to be missing before more are started
const TRIM = 1.25; // share of the wanted threads above which the trainers start over

// Trainers weaken one server in a loop for experience until they are stopped (a worker that is
// started anew by the manager idles between its rounds, most of the time when rounds are short).
// alive: [{ pid, threads }] still running; trained: the server they weaken; host: the server that
// trains best now (or null); wanted: threads. Returns { keep, stop, missing (threads to start) }.
export const trainerPlan = ({ alive, host, trained, wanted }) => {
  const threads = alive.reduce((sum, t) => sum + t.threads, 0);
  if (host === null) return { keep: [], stop: alive, missing: 0 };
  if (alive.length > 0 && (trained !== host || threads > wanted * TRIM)) return { keep: [], stop: alive, missing: Math.max(0, Math.floor(wanted)) };
  const missing = Math.floor(wanted - threads);
  return { keep: alive, stop: [], missing: missing >= wanted * TOP_UP && missing >= 1 ? missing : 0 };
};

