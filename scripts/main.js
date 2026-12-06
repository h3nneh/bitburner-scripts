// Entry point: keeps the daemons running and runs the one-shot actions in turn. Start: `run main.js`.
import { gameClock } from './lib/augs.js';
import { markText, milestones, runRows, freshNode, trialOn } from './lib/bitnodes.js';
import { HANDS_FILE, capabilities, lacking, played } from './lib/caps.js';
import { corpVerdict } from './lib/corp.js';
import { statusFile, statusText } from './lib/status.js';
import { ERRORS_FILE, errorLog, guarded, recent } from './lib/guard.js';

const UI_FILE = 'data/ui.txt'; // the page lock (lib/screen.js)
const HOME_RESERVE = 80; // GB the hack manager leaves free on home for everything else
// [script, home RAM in GB from which it is started, ...args]
const DAEMONS = [
  ['manager.js', 0, HOME_RESERVE],
  ['dash.js', 0],
  ['boost.js', 0, 100],
  ['fleet.js', 0],
  ['stocks.js', 512],
  ['bladeburner.js', 512],
  ['corp.js', 2048],
  ['go.js', 64],
  ['infil.js', 64],
  ['darknet.js', 64],
];
const ACTIONS = [
  'act/rehearse.js',
  'act/casino.js',
  'act/stanek.js',
  'act/programs.js',
  'act/home.js',
  'act/factions.js',
  'act/backdoor.js',
  'act/company.js',
  'act/graft.js',
  'act/work.js',
  'act/sleeves.js',
  'act/gang.js',
  'act/hacknet.js',
  'act/contracts.js',
  'act/augs.js',
  'hand/turn.js',
  'act/destroy.js',
  'hand/destroy.js',
];
// What a script cannot run without (see lib/caps.js); scripts not listed run everywhere.
const SINGULARITY = ['singularity'];
const HAND_TURN = 'hand/turn.js'; // does through the game's page what the Singularity actions do; runs only without them
const HAND_END = 'hand/destroy.js'; // finishes the BitNode through the page
const DESTROY = 'act/destroy.js';
const NEEDS = {
  'bladeburner.js': ['bladeburner'],
  'corp.js': ['corporation'],
  'act/stanek.js': ['stanek'],
  'act/programs.js': SINGULARITY,
  'act/home.js': SINGULARITY,
  'act/factions.js': SINGULARITY,
  'act/backdoor.js': SINGULARITY,
  'act/company.js': SINGULARITY,
  'act/graft.js': SINGULARITY,
  'act/work.js': SINGULARITY,
  'act/sleeves.js': ['sleeves'],
  'act/gang.js': ['gang'],
  'act/hacknet.js': ['hacknetServers'],
  'act/augs.js': SINGULARITY,
  'act/destroy.js': SINGULARITY,
  'act/rehearse.js': SINGULARITY,
};
const CYCLE_MS = 20000; // game time; real time is shorter while boost.js runs
const POLL_MS = 100;
const STATUS_DIR = 'status/';
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game time spent in this BitNode, see gameClock
const MARKS_FILE = 'data/marks.txt'; // { [node reset time]: milestones of this BitNode }
const DARKNET_TRIAL_FILE = 'data/darknet-trial.txt';
const RUNS_FILE = 'data/runs.txt'; // finished BitNodes, written by act/destroy.js
const SPEED_FILE = 'speed.txt';
const CAPS_FILE = 'data/caps.txt'; // what the BitNode offers, for the scripts with optional parts
const LIQUIDATE_FILE = 'data/liquidate.txt'; // request to the stock daemon, void after an install
const CHARGE_FILE = 'data/charge.txt'; // fragments the manager charges, from act/stanek.js
const ERROR_AGE_MS = 600000; // real time an exception stays on the dashboard
const ERROR_ROWS = 6;
const ACTION_LIMIT_MS = 30000; // real time one action may take
const RUN_FILE = 'data/run.txt'; // JSON list of [script, ...args] to start once, written from outside
const RESTART_FILE = 'data/restart.txt'; // JSON list of scripts to restart after an update, written from outside

// 'needs SF4' and the like when the BitNode does not offer what the script uses, otherwise null.
const blocked = (script, caps) => {
  if (script === HAND_TURN) return caps.hands ? null : 'not needed';
  if (script === HAND_END) return caps.handEnd ? null : 'not needed';
  if (script === DESTROY && caps.handEnd) return `left to ${HAND_END}`;
  const need = lacking(NEEDS[script] ?? [], caps);
  return need.length > 0 ? `needs ${need.join(', ')}` : null;
};

const ensure = (ns, [script, minRam, ...args]) => {
  if (!ns.fileExists(script, 'home')) return 'missing';
  if (ns.isRunning(script, 'home', ...args)) return 'running';
  if (ns.getServerMaxRam('home') < minRam) return `waits for ${minRam} GB home RAM`;
  return ns.run(script, 1, ...args) > 0 ? 'started' : 'no RAM';
};

const runOnce = async (ns, script) => {
  if (!ns.fileExists(script, 'home')) return 'missing';
  const pid = ns.run(script);
  if (pid === 0) return 'no RAM';
  const started = Date.now();
  while (ns.isRunning(pid) && Date.now() - started < ACTION_LIMIT_MS) await ns.sleep(POLL_MS);
  if (!ns.isRunning(pid)) return 'ok';
  ns.scriptKill(script, 'home'); // an action that hangs must not stop all the others
  return 'timed out';
};

// Kills the scripts named in the restart file (the next cycle starts them again); main.js respawns itself.
const applyRestarts = (ns) => {
  const wanted = JSON.parse(ns.read(RESTART_FILE) || '[]');
  if (wanted.length === 0) return;
  ns.write(RESTART_FILE, '[]', 'w');
  wanted.filter((script) => script !== 'main.js').forEach((script) => ns.scriptKill(script, 'home'));
  if (wanted.includes('main.js')) ns.spawn('main.js', { spawnDelay: 100 });
};

// Starts the scripts requested from outside (the Remote API cannot start scripts itself).
const applyRuns = (ns) => {
  const wanted = JSON.parse(ns.read(RUN_FILE) || '[]');
  if (wanted.length === 0) return;
  ns.write(RUN_FILE, '[]', 'w');
  wanted.forEach(([script, ...args]) => ns.run(script, 1, ...args));
};

// What has been reached in this BitNode, for the milestones of the run log.
const facts = (ns) => {
  const player = ns.getPlayer();
  const reset = ns.getResetInfo();
  return { gang: ns.gang.inGang(), '31 augs': reset.ownedAugs.size >= 31, daedalus: player.factions.includes('Daedalus'), pill: reset.ownedAugs.has('The Red Pill') };
};

// Adds the game time since the last cycle to the clock of this BitNode and shows the finished runs.
const tickNodeClock = (ns) => {
  const clock = gameClock({ state: JSON.parse(ns.read(NODE_CLOCK_FILE) || 'null'), reset: ns.getResetInfo().lastNodeReset, now: Date.now(), speed: Number(ns.read(SPEED_FILE) || 1) });
  ns.write(NODE_CLOCK_FILE, JSON.stringify(clock), 'w');
  const marks = milestones(JSON.parse(ns.read(MARKS_FILE) || 'null')?.[clock.reset] ?? {}, facts(ns), clock.minutes / 60);
  ns.write(MARKS_FILE, JSON.stringify({ [clock.reset]: marks }), 'w');
  const rows = [['this BitNode', `${(clock.minutes / 60).toFixed(1)} h game${markText(marks)}`], ...runRows(JSON.parse(ns.read(RUNS_FILE) || '[]'))];
  ns.write(statusFile('runs'), statusText(rows, Date.now()), 'w');
};

// Shows the exceptions of the last minutes on the dashboard (the scripts log them, see lib/guard.js).
const showErrors = (ns) => {
  const rows = recent(errorLog(ns.read(ERRORS_FILE)), Date.now(), ERROR_AGE_MS).slice(0, ERROR_ROWS);
  if (rows.length > 0) ns.write(statusFile('errors'), statusText(rows, Date.now()), 'w');
  else if (ns.fileExists(statusFile('errors'), 'home')) ns.rm(statusFile('errors'));
};

// One round: keeps the daemons alive, runs the actions in turn and reports.
// off: { script: why it is not started in this BitNode }.
const cycle = async (ns, caps, off) => {
  applyRestarts(ns);
  applyRuns(ns);
  const daemons = DAEMONS.map((entry) => [entry[0], blocked(entry[0], caps) ?? off[entry[0]] ?? ensure(ns, entry)]);
  const actions = [];
  for (const script of ACTIONS) actions.push([script, blocked(script, caps) ?? (await runOnce(ns, script))]);
  tickNodeClock(ns);
  showErrors(ns);
  const rows = [...daemons, ...actions].filter(([, state]) => state !== 'missing');
  ns.write(statusFile('main'), statusText(rows, Date.now()), 'w');
};

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  ns.write(LIQUIDATE_FILE, '', 'w');
  ns.write(UI_FILE, '', 'w'); // nothing started before this has the game's page
  ns.ls('home', STATUS_DIR).forEach((file) => ns.rm(file)); // cards of modules that do not run (yet) would only mislead
  const reset = ns.getResetInfo();
  if (freshNode(reset)) ns.write(CHARGE_FILE, '[]', 'w'); // the fragments of the last BitNode are gone
  const real = capabilities(reset);
  const caps = played(real, ns.read(HANDS_FILE));
  ns.write(CAPS_FILE, JSON.stringify(caps), 'w');
  // A corporation that cannot pay back within the BitNode only costs RAM and holds back cash (lib/corp.js).
  const corp = corpVerdict({ node: reset.currentNode, runs: JSON.parse(ns.read(RUNS_FILE) || '[]') });
  // The darknet module is on trial: at x100 its phishers load the game's only thread (data/darknet-trial.txt: 'on' | 'alternate' | '').
  const darknet = trialOn(ns.read(DARKNET_TRIAL_FILE), reset.ownedSF.get(reset.currentNode));
  const off = { ...(corp.worth ? {} : { 'corp.js': `waits: ${corp.reason}` }), ...(darknet ? {} : { 'darknet.js': 'off: on trial (data/darknet-trial.txt)' }) };
  const round = guarded('main.js', (game) => cycle(game, caps, off)); // an exception costs one round, not the whole suite
  while (true) {
    await round(ns);
    await ns.sleep(CYCLE_MS);
  }
}
