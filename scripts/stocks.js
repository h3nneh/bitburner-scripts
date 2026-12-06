// Daemon: trades the stock market every tick, long and short, with 4S forecasts when available.
// Positions are lost on an augmentation install, so `data/liquidate.txt` = 'sell' makes it sell everything.
import { entries, estimate, exits, holdings, raiseCash, remember, swing, valueOf } from './lib/stocks.js';
import { statusFile, statusText } from './lib/status.js';
import { guarded } from './lib/guard.js';

const FLAG = 'data/liquidate.txt';
const CAPS_FILE = 'data/caps.txt'; // from main.js: short selling needs BitNode 8 or its Source-File at level 2
const WANTED_FILE = 'data/wanted.txt'; // cash another module is waiting for (a number), e.g. the corporation's seed money
const HISTORY = 40; // ticks of price history for the estimate without 4S data
const NEEDED = 20;
const CASH_PART = 0.3; // share of the net worth that stays in cash
const EXIT_MARGIN = 0.01;
const DATA_PART = 0.9; // access and data may cost this share of the money

const access = (ns) => {
  const s = ns.stock;
  const c = s.getConstants();
  const money = ns.getServerMoneyAvailable('home') * DATA_PART;
  if (!s.hasWseAccount() && money >= c.WseAccountCost) s.purchaseWseAccount();
  if (!s.hasTixApiAccess() && money >= c.TixApiCost) s.purchaseTixApi();
  if (s.hasTixApiAccess() && !s.has4SDataTixApi() && money >= c.MarketDataTixApi4SCost) s.purchase4SMarketDataTixApi();
  return s.hasTixApiAccess();
};

const look = (ns, history) => {
  const s = ns.stock;
  const exact = s.has4SDataTixApi();
  return s.getSymbols().map((sym) => {
    const [long, longPrice, short, shortPrice] = s.getPosition(sym);
    const past = history[sym] ?? [];
    const forecast = exact ? s.getForecast(sym) : estimate(past, NEEDED);
    const volatility = exact ? s.getVolatility(sym) : swing(past);
    return { sym, forecast, volatility, ask: s.getAskPrice(sym), bid: s.getBidPrice(sym), maxShares: s.getMaxShares(sym), long, longPrice, short, shortPrice };
  });
};

const close = (ns, order) => (order.side === 'long' ? ns.stock.sellStock(order.sym, order.shares) : ns.stock.sellShort(order.sym, order.shares));
const open = (ns, order) => (order.side === 'long' ? ns.stock.buyStock(order.sym, order.shares) : ns.stock.buyShort(order.sym, order.shares));

const trade = (ns, stocks, threshold, canShort) => {
  exits(stocks, EXIT_MARGIN).forEach((order) => close(ns, order));
  const wanted = Number(ns.read(WANTED_FILE)) || 0;
  raiseCash(stocks, wanted - ns.getServerMoneyAvailable('home')).forEach((order) => close(ns, order));
  const cash = ns.getServerMoneyAvailable('home');
  const commission = ns.stock.getConstants().StockMarketCommission;
  const budget = cash - Math.max(wanted, (cash + valueOf(stocks)) * CASH_PART);
  entries(stocks, budget, { threshold, commission, canShort, minOrder: commission * 200 }).forEach((order) => open(ns, order));
};

const report = (ns, stocks, mode) => {
  const held = holdings(stocks);
  const top = stocks.filter((s) => s.long + s.short > 0).toSorted((a, b) => b.long * b.bid + b.short * b.ask - (a.long * a.bid + a.short * a.ask)).slice(0, 5);
  const rows = [
    ['mode', mode],
    ['positions', held.length],
    ['value', ns.format.number(valueOf(stocks))],
    ...top.map((s) => [s.sym, `${s.long > 0 ? 'long' : 'short'} ${ns.format.number(s.long * s.bid + s.short * s.ask)} · forecast ${(s.forecast * 100).toFixed(0)} %`]),
  ];
  ns.write(statusFile('stocks'), statusText(rows, Date.now()), 'w');
};

/** @param {NS} ns */
export const main = guarded('stocks.js', async (ns) => {
  ns.disableLog('ALL');
  let history = {};
  const canShort = JSON.parse(ns.read(CAPS_FILE) || '{}').shorts === true;
  while (true) {
    if (!access(ns)) {
      ns.write(statusFile('stocks'), statusText([['mode', 'no TIX API access yet']], Date.now()), 'w');
      await ns.sleep(60000);
      continue;
    }
    const before = look(ns, history);
    history = remember(history, Object.fromEntries(before.map((s) => [s.sym, (s.ask + s.bid) / 2])), HISTORY);
    const selling = ns.read(FLAG) !== '';
    if (selling) holdings(before).forEach((order) => close(ns, order));
    else trade(ns, before, ns.stock.has4SDataTixApi() ? 0.05 : 0.15, canShort);
    if (selling) ns.write(FLAG, 'done', 'w');
    report(ns, look(ns, history), selling ? 'sold everything for the install' : ns.stock.has4SDataTixApi() ? 'trading with 4S data' : 'trading on estimates');
    await ns.stock.nextUpdate();
  }
});
