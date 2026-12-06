// Pure trading policy for the stock market. No ns calls in here.
// stock: { sym, forecast (0..1), volatility, ask, bid, maxShares, long, longPrice, short, shortPrice }

// Price history per symbol with the newest `limit` prices.
export const remember = (history, prices, limit) => Object.fromEntries(Object.entries(prices).map(([sym, price]) => [sym, [...(history[sym] ?? []), price].slice(-limit)]));

const moves = (prices) => prices.slice(1).map((price, i) => price - prices[i]);

// Forecast without 4S data: the share of rising ticks; 0.5 until `needed` moves are known.
export const estimate = (prices, needed) => {
  const steps = moves(prices);
  return steps.length < needed ? 0.5 : steps.filter((step) => step > 0).length / steps.length;
};

// Mean relative move per tick; half of what the game calls volatility (the largest move).
export const swing = (prices) => {
  const steps = moves(prices);
  return steps.length === 0 ? 0 : steps.reduce((sum, step, i) => sum + Math.abs(step) / prices[i], 0) / steps.length;
};

const position = (sym, side, shares) => ({ sym, side, shares });

export const holdings = (stocks) => stocks.flatMap((s) => [s.long > 0 ? [position(s.sym, 'long', s.long)] : [], s.short > 0 ? [position(s.sym, 'short', s.short)] : []].flat());

// Positions to close: longs whose forecast fell below even, shorts whose forecast rose above it.
export const exits = (stocks, margin) => holdings(stocks).filter((p) => {
  const forecast = stocks.find((s) => s.sym === p.sym).forecast;
  return p.side === 'long' ? forecast < 0.5 + margin : forecast > 0.5 - margin;
});

// Expected relative gain per tick on the side of the forecast. A tick moves the price by av with
// chance f up and 1 - f down, av uniform in [0, volatility] (StockMarket.ts), so E = |2f - 1| * volatility / 2.
export const edge = (s) => Math.abs(s.forecast - 0.5) * s.volatility;

// Relative cost of buying at the ask and selling at the bid (or the reverse for a short).
export const spreadCost = (s) => (s.ask - s.bid) / ((s.ask + s.bid) / 2);

// The stock with the best gain over `ticks` ticks against its spread: { sym, gain, cost } or null.
export const bestBet = (stocks, ticks, canShort) => {
  const bets = stocks.filter((s) => s.forecast !== 0.5 && (s.forecast > 0.5 || canShort)).map((s) => ({ sym: s.sym, gain: edge(s) * ticks, cost: spreadCost(s) }));
  return bets.length === 0 ? null : bets.reduce((a, b) => (b.gain - b.cost > a.gain - a.cost ? b : a));
};

// Orders that open or extend positions, strongest expected move first. Only positions whose expected gain
// over the `ticks` left before the next install beats spread and commissions by `margin` are opened.
// rules: { threshold, commission, canShort, minOrder, ticks, margin }
export const entries = (stocks, money, rules) => {
  const wanted = stocks
    .filter((s) => Math.abs(s.forecast - 0.5) >= rules.threshold && (s.forecast > 0.5 || rules.canShort))
    .filter((s) => edge(s) * rules.ticks - spreadCost(s) > rules.margin)
    .toSorted((a, b) => edge(b) - edge(a));
  return wanted.reduce(
    (acc, s) => {
      const side = s.forecast > 0.5 ? 'long' : 'short';
      const price = side === 'long' ? s.ask : s.bid;
      const shares = Math.min(s.maxShares - s.long - s.short, Math.floor((acc.money - rules.commission) / price));
      const fees = (2 * rules.commission) / Math.max(shares * price, 1);
      if (shares <= 0 || shares * price < rules.minOrder || edge(s) * rules.ticks - spreadCost(s) - fees <= rules.margin) return acc;
      return { money: acc.money - shares * price - rules.commission, orders: [...acc.orders, position(s.sym, side, shares)] };
    },
    { money, orders: [] },
  ).orders;
};

// What all positions would bring if closed now (before commission).
export const valueOf = (stocks) => stocks.reduce((sum, s) => sum + s.long * s.bid + s.short * (2 * s.shortPrice - s.ask), 0);

// Positions to close so that at least `need` money comes in, weakest forecast first.
export const raiseCash = (stocks, need) =>
  stocks
    .filter((s) => s.long + s.short > 0)
    .toSorted((a, b) => Math.abs(a.forecast - 0.5) - Math.abs(b.forecast - 0.5))
    .reduce((acc, s) => (acc.got >= need ? acc : { got: acc.got + valueOf([s]), orders: [...acc.orders, ...holdings([s])] }), { got: 0, orders: [] }).orders;

// Profit from trading: money the trades brought (getMoneySources().stock, 4S purchase included) plus
// what the open positions would bring now.
export const ledger = (sinceInstall, sinceStart, value) => ({ aug: sinceInstall + value, node: sinceStart + value });
