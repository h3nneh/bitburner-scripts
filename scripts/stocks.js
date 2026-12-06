// Daemon: trades the stock market, long and short, with 4S forecasts when available, but only where the
// expected gain before the next install beats the spread. Positions are lost on an augmentation install:
// `data/liquidate.txt` = 'sell' (or install state 'pending') makes it sell everything at once.
import { bestBet, entries, estimate, exits, holdings, ledger, raiseCash, remember, swing, valueOf } from './lib/stocks.js';
import { blocker, cardRows, dataWorth, idleCash, keepSamples, stance, tickMinutes, ticksLeft, turnBook, windowMinutes } from './lib/stocksplan.js';
import { statusFile, statusText } from './lib/status.js';
import { guarded } from './lib/guard.js';

const FLAG = 'data/liquidate.txt'; // 'sell' from act/augs.js, answered with 'done'
const INSTALL_FILE = 'data/install.txt'; // 'pending' | 'hold' | 'collect' | '', from act/augs.js
const CLOCK_FILE = 'data/clock.txt'; // game minutes since the install, from act/augs.js
const BOOK_FILE = 'data/stocks-book.txt'; // install window lengths, see turnBook
const CAPS_FILE = 'data/caps.txt'; // from main.js: short selling needs BitNode 8 or its Source-File at level 2
const WANTED_FILE = 'data/wanted.txt'; // cash another module is waiting for (a number), e.g. the corporation's seed money
const SPEED_FILE = 'speed.txt';
const VALUE_FILE = 'data/stocks-value.txt'; // what the open positions would bring now, for planners that count only cash
const HISTORY = 40; // ticks of price history for the estimate without 4S data
const NEEDED = 20;
const POLL_MS = 5000; // game time between two looks; the flag must be answered without waiting for a tick
const STAMPS = 8; // ticks kept for the market pace
const WINDOWS = 6; // install windows kept for the expected window length
const BOOK_STEP = 0.5; // game minutes between two writes of the window book
const WINDOW_FALLBACK = 30; // game minutes
const FLOOR_MINUTES = 2; // the window may always last this much longer
const LINDY = 0.5; // see ticksLeft
const IDLE_SPAN = 5; // game minutes cash must lie unspent before it goes into stocks
const MARGIN = 0.002; // expected gain beyond spread and commission an entry must promise
const FAST_TICK = 0.5; // game minutes per tick below which the market counts as fast
const INVEST_STATES = ['hold']; // install states in which money may go into stocks, see stance
const DATA_SHARE = { fast: 0.25, slow: 0.01 }; // share of the cash 4S data may cost
const KEY_SYMBOLS = ['ECP', 'FSIG']; // their prices tell that the market ticked

const gameNow = (speed) => (Date.now() * speed) / 60000;

const sinceInstall = (ns, speed) => {
  const clock = JSON.parse(ns.read(CLOCK_FILE) || 'null');
  if (clock?.reset !== ns.getResetInfo().lastAugReset) return 0;
  return clock.minutes + ((Date.now() - clock.at) * speed) / 60000;
};

const look = (ns, history) => {
  const s = ns.stock;
  const exact = s.has4SDataTixApi();
  return s.getSymbols().map((sym) => {
    const [long, longPrice, short, shortPrice] = s.getPosition(sym);
    const past = history[sym] ?? [];
    const forecast = exact ? s.getForecast(sym) : estimate(past, NEEDED);
    const volatility = exact ? s.getVolatility(sym) : 2 * swing(past);
    return { sym, forecast, volatility, ask: s.getAskPrice(sym), bid: s.getBidPrice(sym), maxShares: s.getMaxShares(sym), long, longPrice, short, shortPrice };
  });
};

const close = (ns, order) => (order.side === 'long' ? ns.stock.sellStock(order.sym, order.shares) : ns.stock.sellShort(order.sym, order.shares));
const open = (ns, order) => (order.side === 'long' ? ns.stock.buyStock(order.sym, order.shares) : ns.stock.buyShort(order.sym, order.shares));

const cash = (ns) => ns.getServerMoneyAvailable('home');

// One market tick: close what turned, free wanted cash, open what pays before the install.
const trade = (ns, stocks, plan) => {
  (plan.invest ? exits(stocks, 0.01) : holdings(stocks)).forEach((order) => close(ns, order)); // held cash counts for the augmentations
  const wanted = Number(ns.read(WANTED_FILE)) || 0;
  raiseCash(stocks, wanted - cash(ns)).forEach((order) => close(ns, order));
  const commission = ns.stock.getConstants().StockMarketCommission;
  const budget = plan.invest ? Math.min(cash(ns), plan.idle) - wanted : 0;
  const rules = { threshold: plan.exact ? 0.05 : 0.15, commission, canShort: plan.canShort, minOrder: commission * 200, ticks: plan.ticks, margin: MARGIN };
  const orders = entries(stocks, budget, rules);
  orders.forEach((order) => open(ns, order));
  return { budget, orders };
};

const buyData = (ns, plan) => {
  const s = ns.stock;
  const cost = s.getConstants().MarketDataTixApi4SCost; // before the BitNode multiplier; a failed purchase costs nothing
  if (s.has4SDataTixApi() || !dataWorth({ invest: plan.invest, cash: cash(ns), cost, fast: plan.fast, fastShare: DATA_SHARE.fast, slowShare: DATA_SHARE.slow })) return;
  s.purchase4SMarketDataTixApi();
};

const topRows = (ns, stocks) =>
  stocks
    .filter((s) => s.long + s.short > 0)
    .toSorted((a, b) => valueOf([b]) - valueOf([a]))
    .slice(0, 3)
    .map((s) => [s.sym, `${s.long > 0 ? 'long' : 'short'} ${ns.format.number(valueOf([s]))} · forecast ${(s.forecast * 100).toFixed(0)} %`]);

const report = (ns, stocks, plan, why) => {
  const src = ns.getMoneySources();
  const value = valueOf(stocks);
  const mode = plan.sell ? 'sold for the install' : !plan.tix ? 'no market access' : plan.exact ? '4S data' : 'estimates';
  const rows = cardRows({ mode, why, value, cash: cash(ns), perTick: plan.perTick, ticks: plan.ticks, pnl: ledger(src.sinceInstall.stock, src.sinceStart.stock, value), top: topRows(ns, stocks), fmt: (x) => ns.format.number(x) });
  ns.write(statusFile('stocks'), statusText(rows, Date.now()), 'w');
  ns.write(VALUE_FILE, String(Math.floor(value)), 'w');
};

// Why the trader holds nothing although it may invest.
const explain = (plan, stocks, result, history) => {
  if (!plan.invest || result.orders.length > 0 || holdings(stocks).length > 0) return plan.why;
  if (result.budget <= 0) return 'no idle cash: everything was spent within the last minutes';
  const have = Math.max(0, (history[stocks[0]?.sym] ?? []).length - 1);
  return blocker({ best: bestBet(stocks, plan.ticks, plan.canShort), ticks: plan.ticks, needed: { have, need: NEEDED }, warm: plan.exact || have >= NEEDED });
};

const sellAll = (ns, history) => {
  holdings(look(ns, history)).forEach((order) => close(ns, order));
  ns.write(VALUE_FILE, '0', 'w');
  if (ns.read(FLAG) === 'sell') ns.write(FLAG, 'done', 'w');
};

// Market access, where the BitNode does not grant it (Source-File 8 does at every install).
const buyAccess = (ns) => {
  const s = ns.stock;
  const c = s.getConstants();
  const affordable = cash(ns) * DATA_SHARE.slow >= c.WseAccountCost + c.TixApiCost;
  if (affordable && !s.hasWseAccount()) s.purchaseWseAccount();
  if (affordable && !s.hasTixApiAccess()) s.purchaseTixApi();
};

const keep = (ns, book) => {
  ns.write(BOOK_FILE, JSON.stringify(book), 'w');
  return book;
};

const priceKey = (ns) => (ns.stock.hasTixApiAccess() ? KEY_SYMBOLS.map((sym) => ns.stock.getPrice(sym)).join() : '');

/** @param {NS} ns */
export const main = guarded('stocks.js', async (ns) => {
  ns.disableLog('ALL');
  const canShort = JSON.parse(ns.read(CAPS_FILE) || '{}').shorts === true;
  let book = turnBook(JSON.parse(ns.read(BOOK_FILE) || 'null'), ns.getResetInfo().lastAugReset, WINDOWS);
  let history = {};
  let stamps = [];
  let samples = [];
  let key = '';
  while (true) {
    const speed = Number(ns.read(SPEED_FILE) || 1);
    const flag = ns.read(FLAG);
    const install = ns.read(INSTALL_FILE);
    if (flag === 'done' && install !== 'pending') ns.write(FLAG, '', 'w'); // the install was called off
    const tix = ns.stock.hasTixApiAccess();
    const pace = tickMinutes(stamps, speed) ?? book.perTick ?? null;
    const fast = pace !== null && pace < FAST_TICK;
    const position = stance({ flag, install, tix, fast, investStates: INVEST_STATES });
    if (position.sell && tix && flag !== 'done') sellAll(ns, history);
    const since = sinceInstall(ns, speed);
    if (since - book.minutes >= BOOK_STEP) book = keep(ns, { ...book, minutes: since });
    samples = keepSamples(samples, { minute: gameNow(speed), cash: cash(ns) }, IDLE_SPAN);
    const now = priceKey(ns);
    if (now === key || !tix) {
      if (!tix) buyAccess(ns);
      if (!tix) report(ns, [], { tix, sell: false, perTick: null, ticks: 0 }, position.why);
      await ns.sleep(POLL_MS);
      continue;
    }
    key = now;
    stamps = [...stamps, Date.now()].slice(-STAMPS);
    history = remember(history, Object.fromEntries(ns.stock.getSymbols().map((sym) => [sym, ns.stock.getPrice(sym)])), HISTORY);
    const perTick = tickMinutes(stamps, speed) ?? book.perTick ?? null;
    if (perTick !== null && perTick !== book.perTick) book = keep(ns, { ...book, perTick });
    const ticks = ticksLeft({ since, length: windowMinutes(book.lengths, WINDOW_FALLBACK), perTick, floorMinutes: FLOOR_MINUTES, lindy: LINDY });
    const plan = { ...position, tix, fast, perTick, ticks, canShort, exact: ns.stock.has4SDataTixApi(), idle: idleCash(samples, gameNow(speed), IDLE_SPAN) };
    const stocks = look(ns, history);
    const result = position.sell ? { budget: 0, orders: [] } : trade(ns, stocks, plan);
    buyData(ns, plan);
    report(ns, look(ns, history), plan, position.sell ? position.why : explain(plan, stocks, result, history));
    await ns.sleep(POLL_MS);
  }
});
