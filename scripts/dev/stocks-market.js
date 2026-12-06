// Dev (Node, not the game): the stock market model of the game (StockMarket.ts, Stock.ts,
// StockMarketHelpers.ts) for offline simulations. stock: { name, b, otlk, mv, spread, price, cap, tx } from
// InitStockMetadata.ts (mid values) plus the running state.
export const COMMISSION = 100e3;
export const TICKS_PER_CYCLE = 75;

export const newState = () => ({ untilCycle: 1 + Math.floor(Math.random() * TICKS_PER_CYCLE) });

export const fresh = (meta) => meta.map((m) => {
  const price = m.price * (0.8 + Math.random() * 0.4);
  const maxShares = Math.round((Math.round(m.cap / price / 1e5) * 1e5 * 0.2) / 1e5) * 1e5;
  return { ...m, price, maxShares, otlkF: m.b ? 50 + m.otlk : 50 - m.otlk, untilMove: m.tx, long: 0, short: 0, avgShort: 0 };
});

export const forecast = (s) => (s.b ? 50 + s.otlk : 50 - s.otlk) / 100;
export const ask = (s) => s.price * (1 + s.spread / 100);
export const bid = (s) => s.price * (1 - s.spread / 100);

// Own trades pull the forecast toward 50 (processTransactionForecastMovement), simplified per order.
export const influence = (s, shares) => {
  const steps = Math.floor(shares / s.tx);
  if (s.otlk > 5) s.otlk = Math.max(5, s.otlk - 0.006 * steps);
};

export const tick = (stocks, state) => {
  state.untilCycle -= 1;
  if (state.untilCycle <= 0) {
    stocks.forEach((s) => { if (Math.random() < 0.45) { s.b = !s.b; s.otlkF = 100 - s.otlkF; } });
    state.untilCycle = TICKS_PER_CYCLE;
  }
  const v = Math.random();
  stocks.forEach((s) => {
    const av = (v * s.mv) / 100;
    const chance = forecast(s);
    s.price = Math.random() < chance ? s.price * (1 + av) : s.price / (1 + av);
    let change = s.otlk * av;
    if (s.otlk < 5) change = s.otlk <= 1 ? 1 : change * 10;
    const diff = s.otlkF - (s.b ? 50 + s.otlk : 50 - s.otlk);
    const up = Math.random() < (50 + Math.min(Math.max(diff, -45), 45)) / 100;
    s.otlk += (up === s.b ? 1 : -1) * change;
    if (s.otlk < 0) { s.otlk = -s.otlk; s.b = !s.b; }
    s.otlk = Math.min(s.otlk, 50);
    s.otlkF = Math.min(100, Math.max(0, s.otlkF + (Math.random() < 0.5 ? 1 : -1) * change / 2));
  });
};

