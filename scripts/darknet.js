// Darknet daemon: keeps the root crawler running on darkweb (w/dnet-crawl.js spreads from there), collects
// what the workers report and writes the status card. Start: `run darknet.js [pause between waves, game ms]
// [phishing attacks per real second, all phishers together]`.
import { addNews, emptyTally, expRate, freshMap, phishRest, statusRows, trimSamples } from './lib/darknet.js';
import { parseJson, PHISHERS, PORTS, ROOT, SCRIPTS, WORKER_FILES } from './lib/darknetboard.js';
import { statusFile, statusText } from './lib/status.js';
import { guarded } from './lib/guard.js';

const TALLY_FILE = 'data/darknet.txt'; // the tally of the current install, so a restart keeps counting
const SPEED_FILE = 'speed.txt';
const DEFAULT_PAUSE = 50000; // game ms between two waves (0.5 s real at time compression x100)
const PHISH_BUDGET = 500; // attacks per real second; unthrottled at x100 the phishers fill the game's thread
const LOOP_MS = 250; // real ms per round of the daemon
const MAP_AGE_MS = 30000; // real ms a server stays on the map without being seen
const SAMPLE_MS = 20000; // real ms of charisma experience the rate is measured over
const EMPTY = 'NULL PORT DATA';
const LOG_FILE = 'data/darknet-log.txt'; // samples for measuring the yield over time
const LOG_EVERY_MS = 10000;
const LOG_KEEP = 2000;

const speedOf = (ns) => Math.max(1, Number(ns.read(SPEED_FILE)) || 1);

// Starts the root crawler on darkweb (with fresh copies of the workers) unless it runs.
const ensureRoot = (ns, pause, restart) => {
  const procs = ns.ps(ROOT);
  const root = procs.filter((p) => p.filename === SCRIPTS.crawl);
  if (root.length > 0 && !restart) return true;
  procs.forEach((p) => ns.kill(p.pid));
  ns.scp(WORKER_FILES, ROOT, 'home');
  return ns.exec(SCRIPTS.crawl, ROOT, 1, 0, 'root', pause) > 0;
};

const drain = (ns, tally, minute) => {
  let next = tally;
  for (let text = ns.readPort(PORTS.news); text !== EMPTY; text = ns.readPort(PORTS.news)) next = addNews(next, parseJson(text, null), minute);
  return next;
};

// Drops servers that went offline or were not seen for a while from the shared map, and their passwords.
const prune = (ns, now) => {
  const seen = freshMap(parseJson(ns.peek(PORTS.map), {}), now, MAP_AGE_MS);
  const map = Object.fromEntries(Object.entries(seen).filter(([host]) => ns.serverExists(host)));
  const passwords = Object.fromEntries(Object.entries(parseJson(ns.peek(PORTS.passwords), {})).filter(([host]) => host in map));
  ns.clearPort(PORTS.map);
  ns.writePort(PORTS.map, JSON.stringify(map));
  ns.clearPort(PORTS.passwords);
  ns.writePort(PORTS.passwords, JSON.stringify(passwords));
  return map;
};

// { threads, phishers, processes }: phishing threads, the servers they run on and their processes.
const phishing = (ns, hosts) => {
  const lists = [ROOT, ...hosts].map((host) => ns.ps(host).filter((p) => PHISHERS.includes(p.filename)));
  return { threads: lists.flat().reduce((sum, p) => sum + p.threads, 0), phishers: lists.filter((list) => list.length > 0).length, processes: lists.flat().length };
};

const setRest = (ns, rest) => {
  ns.clearPort(PORTS.rest);
  ns.writePort(PORTS.rest, String(Math.round(rest)));
};

// Appends a sample to the measurement log; the caller calls it every LOG_EVERY_MS real ms.
const logSample = (ns, now, sample) => {
  const log = parseJson(ns.read(LOG_FILE), []);
  ns.write(LOG_FILE, JSON.stringify([...log, { at: now, ...sample }].slice(-LOG_KEEP)), 'w');
  return now;
};

const report = (ns, view) => ns.write(statusFile('darknet'), statusText(statusRows(view), Date.now()), 'w');

/** @param {NS} ns */
export const main = guarded('darknet.js', async (ns) => {
  ns.disableLog('ALL');
  const pause = Number(ns.args[0] ?? DEFAULT_PAUSE);
  const budget = Number(ns.args[1] ?? PHISH_BUDGET);
  if (!ns.serverExists(ROOT)) return report(ns, { tally: emptyTally(0), map: {}, charisma: 0, rate: 0, threads: 0, phishers: 0, running: false });
  let restart = true;
  let samples = [];
  let logged = 0;
  while (true) {
    const now = Date.now();
    const install = ns.getResetInfo().lastAugReset;
    const saved = parseJson(ns.read(TALLY_FILE), null);
    const speed = speedOf(ns);
    const running = ensureRoot(ns, pause, restart);
    restart = false;
    if (saved?.install !== install) [PORTS.lab, PORTS.map, PORTS.passwords].forEach((port) => ns.clearPort(port)); // a new network and maze
    const tally = drain(ns, saved?.install === install ? saved : emptyTally(install), ((now - install) * speed) / 60000);
    ns.write(TALLY_FILE, JSON.stringify(tally), 'w');
    const map = prune(ns, now);
    const player = ns.getPlayer();
    samples = trimSamples([...samples, { at: now, exp: player.exp.charisma }], now, SAMPLE_MS);
    const { processes, ...phish } = phishing(ns, Object.keys(map));
    setRest(ns, phishRest({ processes, charisma: player.skills.charisma, speed, budget }));
    const labCells = Object.keys(parseJson(ns.peek(PORTS.lab), {})?.open ?? {}).length;
    const view = { tally, map, charisma: player.skills.charisma, rate: expRate(samples, speed), ...phish, running, labCells };
    report(ns, view);
    const minute = Math.round(((now - install) * speed) / 60000);
    if (now - logged >= LOG_EVERY_MS) logged = logSample(ns, now, { install, minute, cha: view.charisma, exp: Math.round(player.exp.charisma), rate: Math.round(view.rate), ...phish, servers: Object.keys(map).length, caches: tally.caches, karma: tally.karma, money: Math.round(tally.money) });
    await ns.sleep(LOOP_MS * speed);
  }
});
