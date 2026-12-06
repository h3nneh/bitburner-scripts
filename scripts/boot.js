// Entry point for a small home computer: `run boot.js`. main.js does not fit into the 8 GB a first
// game starts with, so this earns the trip to the casino with crime, wins the casino's limit, puts it
// into home RAM and starts main.js; on a big home it starts main.js at once. Everything goes through
// the game's page, nothing needs a Source-File. Args: home RAM to assume (GB, for a rehearsal).
import { bootStep } from './lib/boot.js';
import { statusFile } from './lib/status.js';

const SPEED = ['boost.js', 1, 100]; // script, threads, time compression
const MAIN = 'main.js';
const CASINO = 'act/casino.js';
const HAND = 'hand/do.js';
const HAND_FILE = 'data/hand.txt';
const LOG = 'data/boot.txt';
const POLL_MS = 500;
const CRIME_POLLS = 600; // five game minutes of crime before another look
const CASINO_TRIES = 3;
const TRIP = 2e5 + 1000; // as in lib/boot.js: what the casino needs to start
const STEPS = 60; // an upper bound, in case nothing makes progress

const money = (ns) => ns.getServerMoneyAvailable('home');
const ran = async (ns, script, ...args) => {
  const pid = ns.run(script, 1, ...args);
  while (pid !== 0 && ns.isRunning(pid)) await ns.sleep(POLL_MS);
  return pid !== 0;
};
const crime = async (ns) => {
  await ran(ns, HAND, 'crime', 'Shoplift');
  for (let i = 0; i < CRIME_POLLS && money(ns) < TRIP; i += 1) await ns.sleep(POLL_MS);
};
const casinoDone = (ns) => ns.read(statusFile('casino')).includes('limit reached');

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  ns.run(...SPEED);
  ns.write(statusFile('casino'), '', 'w'); // a card left from before the reset would say the limit is reached
  const state = { tries: 0, upgrade: 'open', bought: 0 };
  for (let step = 0; step < STEPS; step += 1) {
    const ram = ns.args[0] === undefined ? ns.getServerMaxRam('home') : Number(ns.args[0]) * 2 ** state.bought;
    const casino = casinoDone(ns) ? 'done' : state.tries >= CASINO_TRIES ? 'failed' : 'open';
    const next = bootStep({ ram, money: money(ns), casino, upgrade: state.upgrade });
    ns.write(LOG, `${JSON.stringify({ step, ram, money: Math.round(money(ns)), casino, upgrade: state.upgrade, next })}\n`, step === 0 ? 'w' : 'a');
    if (next === 'main') break;
    if (next === 'crime') {
      await crime(ns);
      state.upgrade = 'open';
    } else if (next === 'casino') {
      await ran(ns, CASINO);
      state.tries += 1;
    } else {
      await ran(ns, HAND, 'ram');
      const bought = ns.read(HAND_FILE).includes('"ok":true');
      state.upgrade = bought ? 'open' : 'closed';
      state.bought += bought ? 1 : 0;
    }
  }
  ns.run(MAIN);
}
