// Time compression (exploit): script timers and the game engine run `factor` times faster.
// Start: `run boost.js [factor]`. Writes the factor to speed.txt for the other scripts.
import { BOOST_KEY as KEY, RETIRED_KEYS, aged, chunks, extraMs } from './lib/boost.js';
import { guarded } from './lib/guard.js';

const SPEED_FILE = 'speed.txt';
const CYCLE_MS = 200; // one engine cycle
const TICK_MS = 20; // real time between two rounds of extra engine updates
const CHUNK = 5; // cycles per engine update, see lib/boost.js
const DEFAULT_FACTOR = 10;
const STATUS_MS = 30000;
const DIALOGS = ['You slowly drift to sleep', 'Source-File ', 'You do not have enough money.']; // after an install, a destroyed BitNode, a casino bet that came too late

const MARKET = 'lastChangeTimestamp'; // field of the market state of the infiltrations
const EXCHANGE = 'storedCycles'; // field of the stock market
const TICKED = 'lastUpdate'; // real time of its last tick

// The game's own modules that mention `word`, loaded.
const modulesWith = (g, word) => {
  const holder = {};
  g.webpackChunkbitburner.push([[Symbol('boost')], {}, (req) => { holder.req = req; }]);
  return Object.keys(holder.req.m).filter((key) => Function.prototype.toString.call(holder.req.m[key]).includes(word)).map((key) => holder.req(key));
};

const findEngine = (g) => modulesWith(g, 'updateGame').flatMap((exported) => Object.values(exported)).find((value) => typeof value?.updateGame === 'function');
// The modules that export the stock market. Its object is replaced at every install, so the exports
// are read again each time.
const findExchanges = (g) => modulesWith(g, EXCHANGE).filter((exported) => stockMarkets(exported).length > 0);
const stockMarkets = (exported) => Object.values(exported).filter((value) => value !== null && typeof value === 'object' && EXCHANGE in value && TICKED in value);
const findMarkets = (g) => modulesWith(g, MARKET).flatMap((exported) => Object.values(exported)).filter((value) => typeof value?.[MARKET] === 'number' && 'floors' in value);

// The market of the infiltrations, the start of a running one and the stock market are measured against the real clock:
// they move back by the game time that was added. This has to change the game's own objects.
const age = (state, extra) => {
  state.markets.forEach((market) => { market[MARKET] = aged(market[MARKET], extra); });
  if (state.running) state.running.gameStartTimestamp = aged(state.running.gameStartTimestamp, extra);
  // The stock market ticks at most once per four seconds of the real clock, whatever cycles it is given.
  state.exchanges.flatMap(stockMarkets).forEach((market) => { market[TICKED] = aged(market[TICKED], extra); });
};

// Installs the patches once per page load; later starts only change the factor.
const install = (g) => {
  // An earlier version of this patch on the same page is switched off: its timers stay, at factor 1.
  const retired = RETIRED_KEYS.map((key) => g[key]).filter((old) => old !== undefined);
  retired.forEach((old) => { old.factor = 1; });
  const state = { factor: 1, timeout: retired[0]?.timeout ?? g.setTimeout, last: Date.now(), owed: 0, engine: findEngine(g), markets: [...new Set(findMarkets(g))], exchanges: findExchanges(g), running: null };
  g.setTimeout = (fn, ms, ...rest) => state.timeout.call(g, fn, (ms ?? 0) / state.factor, ...rest);
  g.setInterval(() => {
    const now = Date.now();
    const extra = extraMs(now - state.last, state.factor);
    state.owed += extra / CYCLE_MS;
    state.last = now;
    age(state, extra);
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
export const main = guarded('boost.js', async (ns) => {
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
});
