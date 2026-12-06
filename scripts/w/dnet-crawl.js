// Darknet crawler. As the root on darkweb (args: 0, 'root', pause in ms) it starts a wave every pause;
// as a node (args: wave id, 'node') it visits the neighbours of its server once: cracks their passwords,
// starts the workers on them and finally hands its own RAM to a labyrinth walker, to freeing blocked RAM
// or to phishing.
import { claim, deployPlan, endTask, LAB_MODEL, labWanted, parseJson, PORTS, ROOT, rootPlan, SCRIPTS, watches, WORKER_FILES } from '../lib/darknetboard.js';
import { feedbackFor, learn, needsFeedback, nextGuess, startSolving } from '../lib/darknetsolve.js';
import { reported } from '../lib/darknetguard.js';
import { isDeath } from '../lib/guard.js';

const AUTH_FAILURE = 401;
const TIMEOUT = 408;
const LOW_CHARISMA = 451;
const MAX_TRIES = 150;
const RETRIES = 3;
const LOG_LINES = 8;

const board = (ns, port, fallback) => parseJson(ns.peek(port), fallback);
const put = (ns, port, value) => {
  ns.clearPort(port);
  ns.writePort(port, JSON.stringify(value));
};
const tell = (ns, news) => ns.writePort(PORTS.news, JSON.stringify(news));

const tryPassword = async (ns, host, guess) => {
  let result = { success: false, code: TIMEOUT };
  for (let i = 0; i < RETRIES && result.code === TIMEOUT; i += 1) result = await ns.dnet.authenticate(host, guess);
  return result;
};

// The server's answer to a failed guess; 'blind' when the charisma is too low to read the logs.
const answerTo = async (ns, host, guess) => {
  const result = await ns.dnet.heartbleed(host, { logsToCapture: LOG_LINES });
  if (result.code === LOW_CHARISMA) return 'blind';
  return result.success ? feedbackFor(result.logs, guess) : null;
};

const crack = async (ns, host, details) => {
  let state = startSolving({ ...details, host });
  for (let tries = 1; tries <= MAX_TRIES; tries += 1) {
    const guess = nextGuess(state);
    if (guess === null) return { password: null, tries, why: 'gave up' };
    const result = await tryPassword(ns, host, guess);
    if (result.success) return { password: guess, tries };
    if (result.code !== AUTH_FAILURE) return { password: null, tries, why: `code ${result.code}` };
    const answer = needsFeedback(state) ? await answerTo(ns, host, guess) : null;
    if (answer === 'blind') return { password: null, tries, why: 'charisma' };
    state = learn(state, guess, answer);
  }
  return { password: null, tries: MAX_TRIES, why: 'too many tries' };
};

// A session on `host` for this script: the known password first, else the solver.
const session = async (ns, host, details) => {
  const known = board(ns, PORTS.passwords, {})[host];
  if (known !== undefined && ns.dnet.connectToSession(host, known).success) return true;
  const result = await crack(ns, host, details);
  const base = { host, model: details.modelId, depth: details.depth, tries: result.tries };
  if (result.password === null) {
    tell(ns, { ...base, k: 'fail', why: result.why });
    return false;
  }
  put(ns, PORTS.passwords, { ...board(ns, PORTS.passwords, {}), [host]: result.password });
  tell(ns, { ...base, k: 'crack' });
  return true;
};

const record = (ns, host, details, admin, parent) => {
  const entry = { d: details.depth, m: details.modelId, k: details.difficulty, c: details.requiredCharismaSkill, r: ns.getServerMaxRam(host), b: details.blockedRam, a: admin, p: parent, at: Date.now() };
  put(ns, PORTS.map, { ...board(ns, PORTS.map, {}), [host]: entry });
};

const deploy = (ns, host, id, ram) => {
  ns.scp(WORKER_FILES, host); // unchanged files stay as they are, changed ones arrive with the next wave
  const files = ns.ls(host, '.cache');
  const target = { maxRam: ns.getServerMaxRam(host), usedRam: ns.getServerUsedRam(host), procs: ns.ps(host), caches: files.length, blocked: ns.dnet.getBlockedRam(host), ram };
  const plan = deployPlan(target);
  plan.stop.forEach((pid) => ns.kill(pid));
  plan.start.forEach(({ script, threads }) => ns.exec(script, host, threads, ...(script === SCRIPTS.crawl ? [id, 'node'] : [host])));
};

// The labyrinth: once solved, any word opens it; until then a walker may start next door (see finish).
const labSession = async (ns, host) => {
  if (!ns.hasRootAccess(host)) return false;
  return (await tryPassword(ns, host, 'go north')).success;
};

// Returns the host of an unsolved labyrinth that wants a walker, else null.
const visit = async (ns, here, host, id, ram) => {
  try {
    const details = ns.dnet.getServerDetails(host);
    if (!details.isOnline) return null;
    const lab = details.modelId === LAB_MODEL;
    const admin = lab ? await labSession(ns, host) : await session(ns, host, details);
    record(ns, host, details, admin, here);
    if (admin) deploy(ns, host, id, ram);
    return lab && !admin && labWanted(board(ns, PORTS.lab, {}), host, Date.now()) ? host : null;
  } catch (error) {
    if (isDeath(error)) throw error;
    tell(ns, { k: 'error', host, message: String(error?.message ?? error).slice(0, 200) });
    return null;
  }
};

// Visits every neighbour no other crawler of this wave has claimed; stops when a newer wave began.
// Returns the host of a labyrinth next door that wants a walker, or null.
const sweep = async (ns, here, id, ram) => {
  let lab = null;
  for (const host of ns.dnet.probe()) {
    if (host === ROOT) continue;
    const wave = board(ns, PORTS.wave, null);
    const claimed = claim(wave, id, host);
    if (wave?.id !== id) return lab;
    if (!claimed.ok) continue;
    put(ns, PORTS.wave, claimed.wave);
    lab = (await visit(ns, here, host, id, ram)) ?? lab;
  }
  return lab;
};

const ramOf = (ns) => Object.fromEntries(Object.entries(SCRIPTS).map(([key, script]) => [key, ns.getScriptRam(script)]));

const topUp = (ns, here, ram) => {
  const files = ns.ls(here, '.cache');
  const plan = rootPlan({ maxRam: ns.getServerMaxRam(here), usedRam: ns.getServerUsedRam(here), procs: ns.ps(here), caches: files.length, ram });
  plan.forEach(({ script, threads }) => ns.exec(script, here, threads, here));
};

const rootLoop = async (ns, here, ram, pause) => {
  while (true) {
    const id = Date.now();
    put(ns, PORTS.wave, { id, seen: [here] });
    topUp(ns, here, ram);
    await sweep(ns, here, id, ram);
    tell(ns, { k: 'wave', id, ms: Date.now() - id });
    await ns.sleep(pause);
  }
};

const finish = (ns, here, ram, lab) => {
  const deep = watches(ns.dnet.getServerDetails(here));
  const task = endTask({ maxRam: ns.getServerMaxRam(here), usedRam: ns.getServerUsedRam(here), own: ram.crawl, blocked: ns.dnet.getBlockedRam(here), ram, lab, deep });
  if (task === null) return;
  if (task.script === SCRIPTS.lab) {
    const old = board(ns, PORTS.lab, {});
    put(ns, PORTS.lab, { ...(old.lab === lab ? old : { open: {} }), lab, at: Date.now() }); // one walker at a time
  }
  ns.spawn(task.script, { threads: task.threads, spawnDelay: 0 }, ...(task.script === SCRIPTS.lab ? task.args : [here, ...task.args]));
};

/** @param {NS} ns */
export const main = reported('w/dnet-crawl.js', async (ns) => {
  ns.disableLog('ALL');
  const [id, role = 'node', pause = 1000] = ns.args;
  const here = ns.getHostname();
  const ram = ramOf(ns);
  if (role === 'root') return rootLoop(ns, here, ram, Number(pause));
  const lab = await sweep(ns, here, id, ram);
  finish(ns, here, ram, lab);
  return undefined;
});
