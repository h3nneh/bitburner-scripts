// Dev (Node, not the game): runs the real stocks.js daemon against a fake ns backed by the market model,
// for one install window, then asks for liquidation and reports profit and reaction time.
// node dev/stocks-fake.js <real ms per market tick> <window game minutes> <cash> [install state]
import { META } from './stocks-meta.js';
import { COMMISSION, ask, bid, forecast, fresh, influence, newState, tick } from './stocks-market.js';
import { main } from '../stocks.js';

const [tickArg, minutesArg, cashArg, installArg] = process.argv.slice(2);
const SPEED = 100;
const AUG = 1e12;
const DATA_COST = 35e9; // 4S TIX API in BitNode 12.17
const tickMs = Number(tickArg);
const endAt = AUG + (Number(minutesArg) * 60000) / SPEED;

const realNow = { t: AUG };
Date.now = () => realNow.t;
const stocks = fresh(META).map((s) => ({ ...s, avgLong: 0 }));
const bySym = Object.fromEntries(stocks.map((s) => [s.sym, s]));
const market = { state: newState(), next: AUG + tickMs, ticks: 0 };
const player = { cash: Number(cashArg), stock: 0, s4: false, invested: [], doneAt: null, sellAt: null };
const files = new Map(Object.entries({ 'speed.txt': String(SPEED), 'data/install.txt': installArg ?? 'hold', 'data/caps.txt': '{"shorts":true}', 'data/clock.txt': JSON.stringify({ reset: AUG, at: AUG, minutes: 0 }) }));

const pay = (amount) => {
  if (amount > player.cash) return false;
  player.cash -= amount;
  player.stock -= amount;
  return true;
};
const earn = (amount) => {
  player.cash += amount;
  player.stock += amount;
};
const open = (s, shares, isLong) => {
  const price = isLong ? ask(s) : bid(s);
  if (shares <= 0 || s.long + s.short + shares > s.maxShares || !pay(shares * price + COMMISSION)) return 0;
  influence(s, shares);
  if (isLong) [s.avgLong, s.long] = [(s.avgLong * s.long + price * shares) / (s.long + shares), s.long + shares];
  else [s.avgShort, s.short] = [(s.avgShort * s.short + price * shares) / (s.short + shares), s.short + shares];
  return price;
};
const close = (s, shares, isLong) => {
  const n = Math.min(shares, isLong ? s.long : s.short);
  if (n <= 0) return 0;
  influence(s, n);
  earn(isLong ? n * bid(s) - COMMISSION : n * (2 * s.avgShort - ask(s)) - COMMISSION);
  if (isLong) s.long -= n;
  else s.short -= n;
  return 1;
};
const value = () => stocks.reduce((sum, s) => sum + s.long * bid(s) + s.short * (2 * s.avgShort - ask(s)), 0);

const death = () => Object.assign(new Error('killed'), { pid: 1, hostname: 'home' });

const advance = (ms) => {
  realNow.t += ms;
  while (realNow.t >= market.next) {
    tick(stocks, market.state);
    market.ticks += 1;
    market.next += tickMs;
    player.invested.push(value() / Math.max(value() + player.cash, 1));
  }
  if (realNow.t >= endAt && player.sellAt === null) {
    player.sellAt = realNow.t;
    files.set('data/install.txt', 'pending'); // as act/augs.js does before it asks
    files.set('data/liquidate.txt', 'sell');
  }
  if (files.get('data/liquidate.txt') === 'done' && player.doneAt === null) player.doneAt = realNow.t;
  if (player.doneAt !== null && realNow.t > player.doneAt + 100) throw death();
};

const ns = {
  disableLog: () => {},
  read: (f) => files.get(f) ?? '',
  write: (f, text, mode) => files.set(f, mode === 'a' ? (files.get(f) ?? '') + text : text),
  sleep: async (ms) => advance(ms / SPEED),
  getServerMoneyAvailable: () => player.cash,
  getResetInfo: () => ({ lastAugReset: AUG }),
  getMoneySources: () => ({ sinceInstall: { stock: player.stock }, sinceStart: { stock: player.stock } }),
  format: { number: (x) => `${(x / 1e9).toFixed(1)}b` },
  stock: {
    hasTixApiAccess: () => true,
    hasWseAccount: () => true,
    has4SDataTixApi: () => player.s4,
    purchase4SMarketDataTixApi: () => (player.s4 = player.s4 || pay(DATA_COST)),
    getConstants: () => ({ StockMarketCommission: COMMISSION, MarketDataTixApi4SCost: 25e9, WseAccountCost: 2e8, TixApiCost: 5e9 }),
    getSymbols: () => stocks.map((s) => s.sym),
    getPosition: (sym) => [bySym[sym].long, bySym[sym].avgLong, bySym[sym].short, bySym[sym].avgShort],
    getForecast: (sym) => forecast(bySym[sym]),
    getVolatility: (sym) => bySym[sym].mv / 100,
    getAskPrice: (sym) => ask(bySym[sym]),
    getBidPrice: (sym) => bid(bySym[sym]),
    getPrice: (sym) => bySym[sym].price,
    getMaxShares: (sym) => bySym[sym].maxShares,
    buyStock: (sym, n) => open(bySym[sym], n, true),
    buyShort: (sym, n) => open(bySym[sym], n, false),
    sellStock: (sym, n) => close(bySym[sym], n, true),
    sellShort: (sym, n) => close(bySym[sym], n, false),
  },
};

try {
  await main(ns);
} catch (error) {
  if (error.message !== 'killed') throw error;
}
const start = Number(cashArg);
const mean = player.invested.reduce((a, b) => a + b, 0) / Math.max(player.invested.length, 1);
console.log(`ticks ${market.ticks}, cash ${(start / 1e9).toFixed(0)}b -> ${(player.cash / 1e9).toFixed(1)}b (stock flow ${(player.stock / 1e9).toFixed(1)}b incl. 4S ${player.s4}), open after liquidation ${(value() / 1e9).toFixed(1)}b, mean invested ${(mean * 100).toFixed(0)} %, liquidation answered after ${player.doneAt === null ? 'never' : `${((player.doneAt - player.sellAt) * SPEED / 1000).toFixed(0)} game s`}`);
console.log(JSON.parse(files.get('status/stocks.txt') ?? '{"rows":[]}').rows.map((r) => r.join('=')).join(' | '));
console.log(files.get('data/errors.txt') ?? '');
