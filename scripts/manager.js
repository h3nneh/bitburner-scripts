// Hack manager: roots what it can, then runs waves of hack/grow/weaken workers
// from every rooted server against the best targets; a share of the threads trains hacking experience.
// Start: `run manager.js [home reserve GB] [notrain]`.
import { crawl, routes } from './lib/net.js';
import { SPACING_MS, THREAD_RAM, allocate, buildPool, jobs, planWave, poolSize, rankTargets, slotsFor, spareSlots, waveSize, waveSpan, trainerPlan, xpPhase, xpShare, xpTarget } from './lib/plan.js';
import { specRows } from './lib/specs.js';
import { statusFile, statusText } from './lib/status.js';
import { guarded } from './lib/guard.js';

export const STATUS = 'status.txt';
const WORKERS = { h: 'w/hack.js', g: 'w/grow.js', w: 'w/weaken.js' };
const MAX_OFFSET_MS = 600000; // longest extra delay for a wave appended behind others
const REP_WORKER = 'w/rep.js'; // raises the reputation gain of faction work while it runs
const REP_RAM = 4;
const REP_PART = 0.2; // share of the idle threads that boost reputation (the boost grows only with their logarithm)
// The experience row of the status: fleet.js buys servers while it says 'training' (measured: without
// them the income of an install window fell to a third), with all the money in the 'last step'.
const XP_ROW = { last: 'last step', near: 'training', far: 'training', enough: 'enough' };
const TRAINER = 'w/train.js'; // weakens in a loop for experience
const XP_TAG = 'xp'; // last argument of these workers, tells them apart from the waves
const CHARGE_WORKER = 'w/charge.js'; // charges one fragment of Stanek's Gift
const CHARGE_RAM = 2;
const CHARGE_PART = 0.6;
const CHARGE_REPEATS = 8; // charges per round: a round starts only every few game seconds
const SPARE_SHARE = 0.1; // share of all threads kept from the waves for charging while no charge runs
const CHARGE_FILE = 'data/charge.txt'; // [{ x, y }] fragment roots, from act/stanek.js
const HOME_RESERVE = 12; // default: the manager itself plus room for ad-hoc scripts
const RESERVE_CAP = 1280; // home keeps half its RAM for the other modules, up to this
const HOME_FILE = 'data/home.txt'; // { cores } of the home computer, from act/home.js
const SPEED_FILE = 'speed.txt'; // factor by which the game clock runs faster than real time
const DOORS = ['CSEC', 'avmnite-02h', 'I.I.I.I', 'run4theh111z', 'The-Cave', 'w0r1d_d43m0n']; // backdoor targets
const HACKNET_PREFIX = 'hacknet-server-'; // these earn hashes and reject the hacking functions
const NOTHING = { h: 0, g: 0, w: 0, count: 0 };
const TICK_MS = 1000;
const CRACKERS = [
  ['BruteSSH.exe', (ns, host) => ns.brutessh(host)],
  ['FTPCrack.exe', (ns, host) => ns.ftpcrack(host)],
  ['relaySMTP.exe', (ns, host) => ns.relaysmtp(host)],
  ['HTTPWorm.exe', (ns, host) => ns.httpworm(host)],
  ['SQLInject.exe', (ns, host) => ns.sqlinject(host)],
];

const facts = (ns, host) => ({
  host,
  root: ns.hasRootAccess(host),
  maxRam: ns.getServerMaxRam(host),
  usedRam: ns.getServerUsedRam(host),
  maxMoney: ns.getServerMaxMoney(host),
  money: ns.getServerMoneyAvailable(host),
  sec: ns.getServerSecurityLevel(host),
  minSec: ns.getServerMinSecurityLevel(host),
  reqHack: ns.getServerRequiredHackingLevel(host),
  ports: ns.getServerNumPortsRequired(host),
});

const tryRoot = (ns, server, owned) => {
  if (server.root || server.ports > owned.length) return server.root;
  owned.forEach(([, open]) => open(ns, server.host));
  return Boolean(ns.nuke(server.host));
};

// Copies the workers to newly rooted servers; returns the hosts that have them.
const deploy = (ns, servers, ready) => {
  const fresh = servers.filter((s) => s.root && s.maxRam > 0 && s.host !== 'home' && !ready.includes(s.host));
  const done = fresh.filter((s) => ns.scp([...Object.values(WORKERS), TRAINER, REP_WORKER, CHARGE_WORKER], s.host, 'home'));
  return [...ready, ...done.map((s) => s.host)];
};

const intelFor = (ns, scale = 1) => (target) => ({
  scale,
  perThread: ns.hackAnalyze(target.host),
  growThreads: (mult) => ns.growthAnalyze(target.host, mult),
  weakenTime: ns.getWeakenTime(target.host),
});

// Starts the workers of a wave; returns the remaining pool and the pid of the last job, which lands last.
const launch = (ns, pool, target, wave, id, intel, offset) =>
  jobs(wave, intel.weakenTime, intel.scale, offset).reduce(
    (acc, job) => {
      const { placed, rest } = allocate(acc.pool, job.threads);
      const pids = placed.map((slot) => ns.exec(WORKERS[job.kind], slot.host, slot.threads, target, job.delay, `${id}.${job.batch}`));
      return { pool: rest, pid: pids.findLast((pid) => pid > 0) ?? acc.pid };
    },
    { pool, pid: 0 },
  );

// The waves of a target that are still running: { list, batches, threads }.
const airborne = (ns, acc, host) => {
  const list = (acc.flights[host] ?? []).filter((flight) => ns.isRunning(flight.pid));
  return { list, batches: list.reduce((sum, f) => sum + f.count, 0), threads: list.reduce((sum, f) => sum + f.size, 0) };
};

// What to launch now. While waves are in flight only further attack batches may be appended,
// and only when the server looks prepared, i.e. no batch is landing right now.
const nextWave = (target, acc, intel, air) => {
  const budget = Math.max(0, poolSize(acc.pool) - acc.owed);
  const wave = planWave(target, budget, { ...intel, slots: intel.slots - air.batches });
  return air.list.length > 0 && wave.kind !== 'attack' ? NOTHING : wave;
};

// Plans one target. Better targets come first; whatever they still lack of a full stream of
// batches is `owed` to them and held back from the targets after them.
const engage = (ns, acc, target, vnow) => {
  const base = intelFor(ns, acc.scale)(target);
  const intel = { ...base, slots: slotsFor(base.weakenTime, acc.scale) };
  const air = airborne(ns, acc, target.host);
  const steady = waveSize(planWave({ ...target, sec: target.minSec, money: target.maxMoney }, acc.capacity, intel));
  const ideal = air.list.length > 0 ? steady : Math.max(steady, waveSize(planWave(target, acc.capacity, intel)));
  const wave = nextWave(target, acc, intel, air);
  const owed = acc.owed + Math.max(0, ideal - air.threads - waveSize(wave));
  if (waveSize(wave) === 0) return { ...acc, owed, flights: { ...acc.flights, [target.host]: air.list } };
  const queue = (acc.tails[target.host] ?? 0) + SPACING_MS * acc.scale - (vnow + intel.weakenTime);
  const offset = air.list.length > 0 ? Math.min(MAX_OFFSET_MS, Math.max(0, queue)) : 0;
  const started = launch(ns, acc.pool, target.host, wave, acc.wave, intel, offset);
  const flight = { pid: started.pid, count: wave.count, size: waveSize(wave), kind: wave.kind };
  return {
    ...acc,
    owed,
    pool: started.pool,
    wave: acc.wave + 1,
    flights: { ...acc.flights, [target.host]: [...air.list, flight] },
    tails: { ...acc.tails, [target.host]: vnow + intel.weakenTime + offset + waveSpan(wave, acc.scale) },
  };
};

// Connect paths (without home) to the servers that want a manual backdoor.
const doors = (ns, servers) => {
  const paths = routes((host) => ns.scan(host));
  return servers
    .filter((s) => DOORS.includes(s.host))
    .map((s) => ({ host: s.host, root: s.root, reqHack: s.reqHack, path: paths[s.host].slice(1) }));
};

// Share (%) of the threads the trainers leave that is in use: what fleet.js buys servers by.
const wavesUse = (status, training) => Math.round((100 * Math.max(0, status.capacity - status.free - training)) / Math.max(1, status.capacity - training));

const report = (ns, servers, level, targets, end, now, training = 0) => {
  const rows = targets.slice(0, 8).map((t) => ({
    host: t.host,
    money: Math.round((100 * t.money) / t.maxMoney),
    max: t.maxMoney,
    value: Math.round(t.value * 1000),
    sec: Number((t.sec - t.minSec).toFixed(2)),
    flights: (end.flights[t.host] ?? []).map((f) => `${f.kind} x${f.count}`),
    threads: (end.flights[t.host] ?? []).reduce((sum, f) => sum + f.size, 0),
  }));
  const status = {
    at: now,
    level,
    money: ns.getServerMoneyAvailable('home'),
    rooted: servers.filter((s) => s.root).length,
    servers: servers.length,
    free: poolSize(end.pool),
    capacity: end.capacity,
    waves: end.wave,
    targets: rows,
    doors: doors(ns, servers),
  };
  ns.write(STATUS, JSON.stringify(status), 'w');
  const lines = rows.filter((r) => r.threads > 0).map((r) => [r.host, `${r.money} % money, +${r.sec} sec, ${r.threads} threads in ${r.flights.length} waves`]);
  const head = [['rooted', `${status.rooted}/${status.servers}`], ['threads', `${status.capacity - status.free}/${status.capacity} busy`], ['waves', status.waves], ['waves use', `${wavesUse(status, training)} % of their threads`], ['experience', XP_ROW[xpPhase({ level, servers })]]];
  ns.write(statusFile('hack'), statusText([...head, ...lines], now), 'w');
};

// Runs `script` on a part of the threads nobody needs, unless an earlier round still runs. Returns the pids.
const spend = (ns, pool, running, extra) => {
  const alive = running.filter((pid) => ns.isRunning(pid));
  if (alive.length > 0) return alive;
  return spareSlots(pool, extra.part, extra.ram).map((slot) => ns.exec(extra.script, slot.host, slot.threads, ...extra.args)).filter((pid) => pid > 0);
};

// Keeps `wanted` threads weakening `host` in a loop for hacking experience (see trainerPlan).
// running: { list: [{ pid, threads }], host } of the last tick. Returns { trainers, trained (their
// server), rest (the pool that is left for the waves), training (threads at work) }.
const train = (ns, pool, running, host, wanted) => {
  const alive = running.list.filter((t) => ns.isRunning(t.pid));
  const plan = trainerPlan({ alive, host, trained: running.host, wanted });
  plan.stop.forEach((t) => ns.kill(t.pid));
  const { placed, rest } = plan.missing > 0 ? allocate(pool, plan.missing) : { placed: [], rest: pool };
  const fresh = placed.map((slot) => ({ pid: ns.exec(TRAINER, slot.host, slot.threads, host, XP_TAG), threads: slot.threads })).filter((t) => t.pid > 0);
  const trainers = [...plan.keep, ...fresh];
  return { trainers, trained: host, rest, training: trainers.reduce((sum, t) => sum + t.threads, 0) };
};

// Idle threads boost the reputation gain and charge Stanek's Gift, one fragment per round (data/charge.txt repeats the weighty ones).
const useSpare = (ns, pool, state) => {
  const boosters = spend(ns, pool, state.boosters ?? [], { script: REP_WORKER, ram: REP_RAM, part: REP_PART, args: [] });
  const roots = JSON.parse(ns.read(CHARGE_FILE) || '[]');
  const turn = state.turn ?? 0;
  const before = state.chargers ?? [];
  if (roots.length === 0) return { boosters, chargers: before, turn };
  const root = roots[turn % roots.length];
  const chargers = spend(ns, pool, before, { script: CHARGE_WORKER, ram: CHARGE_RAM, part: CHARGE_PART, args: [root.x, root.y, CHARGE_REPEATS] });
  const fresh = chargers.some((pid) => !before.includes(pid));
  return { boosters, chargers, turn: fresh ? turn + 1 : turn };
};

export const tick = (ns, state, now) => {
  const reserve = { home: Math.min(RESERVE_CAP, Math.max(state.reserve ?? HOME_RESERVE, ns.getServerMaxRam('home') / 2)) };
  const owned = CRACKERS.filter(([file]) => ns.fileExists(file, 'home'));
  const workerRam = ns.ps('home').filter((proc) => [...Object.values(WORKERS), TRAINER].includes(proc.filename)).reduce((sum, proc) => sum + proc.threads * THREAD_RAM, 0);
  const seen = crawl((host) => ns.scan(host).filter((name) => !name.startsWith(HACKNET_PREFIX))).map((host) => facts(ns, host));
  const servers = seen.map((s) => ({ ...s, root: tryRoot(ns, s, owned), workerRam: s.host === 'home' ? workerRam : 0 }));
  const ready = deploy(ns, servers, state.ready);
  const level = ns.getHackingLevel();
  const usable = servers.filter((s) => s.host === 'home' || ready.includes(s.host));
  const capacity = poolSize(buildPool(usable.map((s) => ({ ...s, usedRam: 0, workerRam: 0 })), reserve));
  const scale = Math.max(1, Number(ns.read(SPEED_FILE)) || 1);
  const targets = rankTargets(servers, level, capacity, intelFor(ns, scale));
  const { trainers, trained, rest, training } = train(ns, buildPool(usable, reserve), { list: state.trainers ?? [], host: state.trained }, xpTarget(servers, level), state.train === false ? 0 : Math.floor(capacity * xpShare({ level, servers })));
  // Stanek's Gift counts the largest charge: without threads of its own it would get none once the waves fill the RAM.
  const waiting = JSON.parse(ns.read(CHARGE_FILE) || '[]').length > 0 && !(state.chargers ?? []).some((pid) => ns.isRunning(pid));
  const kept = allocate(rest.filter((slot) => slot.host !== 'home'), waiting ? Math.floor(capacity * SPARE_SHARE) : 0); // chargers run away from home
  const start = { pool: [...rest.filter((slot) => slot.host === 'home'), ...kept.rest], capacity, scale, owed: 0, wave: state.wave, flights: state.flights ?? {}, tails: state.tails ?? {} };
  // Game-time clock: advances `scale` times faster than real time, also across speed changes.
  const clock = (state.clock ?? 0) + (now - (state.at ?? now)) * scale;
  const end = targets.reduce((acc, target) => engage(ns, acc, target, clock), start);
  report(ns, servers, level, targets, end, now, training);
  const home = JSON.parse(ns.read(HOME_FILE) || 'null');
  ns.write(statusFile('specs'), statusText(specRows({ servers, home, training, capacity, busy: capacity - poolSize(end.pool) }), now), 'w');
  const extras = useSpare(ns, [...kept.placed, ...allocate(end.pool, end.owed).rest], state);
  return { ...state, ...extras, trainers, trained, ready, wave: end.wave, flights: end.flights, tails: end.tails, clock, at: now };
};

/** @param {NS} ns */
export const main = guarded('manager.js', async (ns) => {
  ns.disableLog('ALL');
  // Trainers of an earlier manager would run on unseen and keep their threads.
  crawl((host) => ns.scan(host)).forEach((host) => ns.ps(host).filter((proc) => proc.filename === TRAINER).forEach((proc) => ns.kill(proc.pid)));
  let state = { ready: [], wave: 0, reserve: Number(ns.args[0] ?? HOME_RESERVE), train: ns.args[1] !== 'notrain' };
  while (true) {
    state = tick(ns, state, Date.now());
    await ns.sleep(TICK_MS);
  }
});
