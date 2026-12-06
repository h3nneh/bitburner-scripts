// Shared, pure parts of the darknet workers and daemon: port numbers, file lists, the wave board and
// the plan for one darknet server. No ns calls in here.

// The workers talk through ports (they cannot read files on home). Every port holds one JSON text,
// except NEWS, a queue of JSON messages for the daemon.
export const PORTS = { passwords: 7701, wave: 7702, news: 7703, map: 7704, lab: 7705, rest: 7706 };

export const SCRIPTS = {
  crawl: 'w/dnet-crawl.js',
  phish: 'w/dnet-phish.js',
  cache: 'w/dnet-cache.js',
  free: 'w/dnet-free.js',
  lab: 'w/dnet-lab.js',
  deep: 'w/dnet-deep.js',
};

// Scripts that phish; a crawler may stop them to make room.
export const PHISHERS = [SCRIPTS.phish, SCRIPTS.deep];

// Row 8 of the darknet (and every 8th after it) never holds a server, so nothing below it is linked to
// darkweb. Servers do drift up to three rows away from their difficulty and keep their scripts, so a
// watcher on a server that drifted past the gap can start a crawler there.
export const AIR_GAP = 8;
const DRIFT = 3;
export const watches = ({ depth, difficulty }) => depth > AIR_GAP || difficulty + DRIFT > AIR_GAP;

// Everything a darknet server needs to run the workers.
export const WORKER_FILES = [...Object.values(SCRIPTS), 'lib/darknetboard.js', 'lib/darknetsolve.js', 'lib/darknetcode.js', 'lib/darknetlab.js', 'lib/darknetguard.js', 'lib/guard.js'];

export const ROOT = 'darkweb';
export const LAB_MODEL = '(The Labyrinth)';

// Game ms a phisher waits after each attack (set by the daemon, see phishRest in lib/darknet.js).
export const restOf = (text) => Math.max(0, Number(text) || 0);

export const parseJson = (text, fallback) => {
  try {
    return text === undefined ? fallback : JSON.parse(text);
  } catch {
    return fallback;
  }
};

// wave: { id, seen: [host] }. A crawler of wave `id` may visit `host` only if nobody did in this wave.
export const claim = (wave, id, host) => {
  if (wave?.id !== id || wave.seen.includes(host)) return { ok: false, wave };
  return { ok: true, wave: { ...wave, seen: [...wave.seen, host] } };
};

const running = (procs, script) => procs.filter((p) => p.filename === script);

// Phishing processes to stop, largest first, until `need` GB are free.
const toStop = (procs, ram, free, need) => {
  const size = { [SCRIPTS.phish]: ram.phish, [SCRIPTS.deep]: ram.deep };
  const phishers = procs.filter((p) => PHISHERS.includes(p.filename)).toSorted((a, b) => b.threads - a.threads);
  return phishers.reduce((acc, p) => (acc.free >= need ? acc : { free: acc.free + p.threads * size[p.filename], pids: [...acc.pids, p.pid] }), { free, pids: [] });
};

const fill = (free, ram) => (free >= ram.phish ? [{ script: SCRIPTS.phish, threads: Math.floor(free / ram.phish) }] : []);

// What a visiting crawler does on a neighbour it holds a session on.
// t: { maxRam, usedRam, procs: [{ filename, pid, threads }], caches, blocked, ram: { crawl, phish, cache, free } }
// -> { stop: [pid], start: [{ script, threads }] } in this order.
export const deployPlan = (t) => {
  if (running(t.procs, SCRIPTS.crawl).length > 0) return { stop: [], start: [] };
  const opener = t.caches > 0 && running(t.procs, SCRIPTS.cache).length === 0;
  const need = t.ram.crawl + (opener ? t.ram.cache : 0);
  const stop = toStop(t.procs, t.ram, t.maxRam - t.usedRam, need);
  if (stop.free >= need) {
    const first = opener ? [{ script: SCRIPTS.cache, threads: 1 }] : [];
    return { stop: stop.pids, start: [...first, { script: SCRIPTS.crawl, threads: 1 }, ...fill(stop.free - need, t.ram)] };
  }
  const free = t.maxRam - t.usedRam;
  if (t.blocked > 0 && running(t.procs, SCRIPTS.free).length === 0 && free >= t.ram.free) {
    return { stop: [], start: [{ script: SCRIPTS.free, threads: Math.floor(free / t.ram.free) }] };
  }
  return { stop: [], start: fill(free, t.ram) };
};

// What the resident root crawler starts on its own server (darkweb) at every wave.
export const rootPlan = ({ maxRam, usedRam, procs, caches, ram }) => {
  const free = maxRam - usedRam;
  const opener = caches > 0 && running(procs, SCRIPTS.cache).length === 0 && free >= ram.cache;
  return opener ? [{ script: SCRIPTS.cache, threads: 1 }, ...fill(free - ram.cache, ram)] : fill(free, ram);
};

// What a crawler leaves behind on its own server when it is done: its RAM goes to the labyrinth next
// door (lab: its host, or null), else to freeing blocked RAM while there is some, else to phishing,
// on servers that watch for an air gap (deep) with the watcher, which learns whether a crawler fits.
// own: the crawler's RAM. Returns { script, threads, args } or null when nothing fits.
export const endTask = ({ maxRam, usedRam, own, blocked, ram, lab = null, deep = false }) => {
  const free = maxRam - usedRam + own;
  const phish = deep ? [SCRIPTS.deep, ram.deep, [free >= ram.crawl ? 1 : 0]] : [SCRIPTS.phish, ram.phish, []];
  const choice = lab !== null ? [SCRIPTS.lab, ram.lab, [lab]] : blocked > 0 ? [SCRIPTS.free, ram.free, []] : phish;
  const [script, size, args] = choice;
  const threads = Math.floor(free / size);
  return threads >= 1 ? { script, threads, args } : null;
};

const LAB_BEAT_MS = 3000; // real ms after which a silent labyrinth walker counts as gone
const LAB_LOW_MS = 60000; // real ms the walkers pause after the lab asked for more charisma

// Whether a new walker should start on `lab`. board: { lab, open, at, low, solved } from PORTS.lab.
export const labWanted = (board, lab, now) => {
  if (board?.lab !== lab) return true;
  return !board.solved && !(now - (board.at ?? -Infinity) < LAB_BEAT_MS) && !(now - (board.low ?? -Infinity) < LAB_LOW_MS);
};
