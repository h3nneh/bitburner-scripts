// Dev (Node, not the game): simulates one install window of the stock market with the game's formulas
// (StockMarket.ts, Stock.ts, StockMarketHelpers.ts) and a 4S trader, to estimate the profit per window.
// node dev/stocks-sim.js <ticks per window> <capital> [runs] [minNetEdge]
import { META } from './stocks-meta.js';
import { COMMISSION, ask, bid, forecast, fresh, influence, newState, tick } from './stocks-market.js';

const [ticksArg, capitalArg, runsArg, edgeArg] = process.argv.slice(2);

const sell = (s, account) => {
  if (s.long > 0) { account.cash += s.long * bid(s) - COMMISSION; account.fees += COMMISSION; influence(s, s.long); s.long = 0; }
  if (s.short > 0) { account.cash += s.short * (2 * s.avgShort - ask(s)) - COMMISSION; account.fees += COMMISSION; influence(s, s.short); s.short = 0; }
};

// Expected relative gain per tick of a position on the side of the forecast.
const edge = (s) => (Math.abs(forecast(s) - 0.5) * 2 * s.mv) / 200;

const trade = (stocks, account, left, minNetEdge) => {
  stocks.forEach((s) => {
    const f = forecast(s);
    if ((s.long > 0 && f < 0.5) || (s.short > 0 && f > 0.5)) sell(s, account);
  });
  stocks
    .filter((s) => edge(s) * left - (2 * s.spread) / 100 > minNetEdge)
    .toSorted((a, b) => edge(b) - edge(a))
    .forEach((s) => {
      const isLong = forecast(s) > 0.5;
      const price = isLong ? ask(s) : bid(s);
      const shares = Math.min(s.maxShares - s.long - s.short, Math.floor((account.cash - COMMISSION) / price));
      if (shares <= 0 || shares * price < COMMISSION * 1000) return;
      account.cash -= shares * price + COMMISSION;
      account.fees += COMMISSION;
      influence(s, shares);
      if (isLong) s.long += shares;
      else { s.avgShort = (s.avgShort * s.short + price * shares) / (s.short + shares); s.short += shares; }
    });
};

const oneWindow = (ticks, capital, minNetEdge) => {
  const stocks = fresh(META);
  const state = newState();
  const account = { cash: capital, fees: 0 };
  for (let t = 0; t < ticks; t += 1) {
    trade(stocks, account, ticks - t, minNetEdge);
    tick(stocks, state);
  }
  stocks.forEach((s) => sell(s, account));
  return { profit: account.cash - capital, fees: account.fees };
};

const ticks = Number(ticksArg);
const capital = Number(capitalArg);
const runs = Number(runsArg ?? 200);
const results = Array.from({ length: runs }, () => oneWindow(ticks, capital, Number(edgeArg ?? 0)));
const profits = results.map((r) => r.profit).toSorted((a, b) => a - b);
const mean = profits.reduce((a, b) => a + b, 0) / runs;
const fmt = (x) => `${(x / 1e9).toFixed(1)}b`;
console.log(`ticks ${ticks} capital ${fmt(capital)}: mean ${fmt(mean)} (${((mean / capital) * 100).toFixed(2)} %), p10 ${fmt(profits[Math.floor(runs * 0.1)])}, p90 ${fmt(profits[Math.floor(runs * 0.9)])}, fees ${fmt(results[0].fees)}`);
