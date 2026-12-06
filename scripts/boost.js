// Time compression (exploit): script timers and the game engine run `factor` times faster.
// Start: `run boost.js [factor]`. Writes the factor to speed.txt for the other scripts.
import { chunks } from './lib/boost.js';

const KEY = '__claudeBoost2';
const SPEED_FILE = 'speed.txt';
const CYCLE_MS = 200; // one engine cycle
const TICK_MS = 20; // real time between two rounds of extra engine updates
const CHUNK = 5; // cycles per engine update, see lib/boost.js
const DEFAULT_FACTOR = 10;
const STATUS_MS = 30000;
const DIALOGS = ['You slowly drift to sleep', 'Source-File ']; // after an install and after a destroyed BitNode

const findEngine = (g) => {
  const holder = {};
  g.webpackChunkbitburner.push([[Symbol('boost')], {}, (req) => { holder.req = req; }]);
  const id = Object.keys(holder.req.m).find((key) => Function.prototype.toString.call(holder.req.m[key]).includes('updateGame'));
  return Object.values(holder.req(id)).find((value) => typeof value?.updateGame === 'function');
};

// Installs the patches once per page load; later starts only change the factor.
const install = (g) => {
  const state = { factor: 1, timeout: g.setTimeout, last: Date.now(), owed: 0, engine: findEngine(g) };
  g.setTimeout = (fn, ms, ...rest) => state.timeout.call(g, fn, (ms ?? 0) / state.factor, ...rest);
  g.setInterval(() => {
    const now = Date.now();
    state.owed += ((now - state.last) / CYCLE_MS) * (state.factor - 1);
    state.last = now;
    const cycles = Math.floor(state.owed);
    if (cycles < 1) return;
    state.owed -= cycles;
    chunks(cycles, CHUNK).forEach((part) => state.engine.updateGame(part));
  }, TICK_MS);
  return state;
};

// Closes the dialogs that follow an install or a destroyed BitNode, so they do not pile up.
const dismiss = (g) => {
  const page = g['doc' + 'ument'];
  [...page.querySelectorAll('.MuiModal-root')]
    .filter((modal) => DIALOGS.some((start) => modal.textContent.startsWith(start)))
    .forEach((modal) => modal.querySelector('.MuiBackdrop-root')?.click());
};

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  const g = globalThis;
  const factor = Math.max(1, Number(ns.args[0] ?? DEFAULT_FACTOR));
  g[KEY] = g[KEY] ?? install(g);
  g[KEY].factor = factor;
  ns.write(SPEED_FILE, String(factor), 'w');
  ns.atExit(() => {
    g[KEY].factor = 1;
    ns.write(SPEED_FILE, '1', 'w');
  });
  while (true) {
    dismiss(g);
    ns.write('status/boost.txt', JSON.stringify({ at: Date.now(), rows: [['game speed', `x${g[KEY].factor}`]] }), 'w');
    await ns.sleep(STATUS_MS * g[KEY].factor);
  }
}
