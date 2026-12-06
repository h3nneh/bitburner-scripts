// Dev: records the stock trader's state once per game minute into data/stocks-rec.txt (one JSON line each).
// An install kills it; the host-side poller starts it again. Not a daemon of main.js.
const OUT = 'data/stocks-rec.txt';
const EVERY_MS = 60000; // game time

const positions = (ns) => {
  const s = ns.stock;
  if (!s.hasTixApiAccess()) return { n: 0, value: 0, cost: 0 };
  return s.getSymbols().reduce((acc, sym) => {
    const [long, longPrice, short, shortPrice] = s.getPosition(sym);
    if (long + short === 0) return acc;
    const value = long * s.getBidPrice(sym) + short * (2 * shortPrice - s.getAskPrice(sym));
    return { n: acc.n + (long > 0) + (short > 0), value: acc.value + value, cost: acc.cost + long * longPrice + short * shortPrice };
  }, { n: 0, value: 0, cost: 0 });
};

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  while (true) {
    const reset = ns.getResetInfo();
    const src = ns.getMoneySources();
    const s = ns.stock;
    const sample = {
      at: Date.now(),
      aug: reset.lastAugReset,
      node: reset.lastNodeReset,
      clock: JSON.parse(ns.read('data/nodeclock.txt') || 'null')?.minutes ?? null,
      money: ns.getServerMoneyAvailable('home'),
      stockA: src.sinceInstall.stock,
      stockB: src.sinceStart.stock,
      wse: s.hasWseAccount(),
      tix: s.hasTixApiAccess(),
      s4: s.has4SDataTixApi(),
      ...positions(ns),
      ram: ns.getServerMaxRam('home'),
      running: ns.isRunning('stocks.js', 'home'),
      liq: ns.read('data/liquidate.txt'),
    };
    ns.write(OUT, JSON.stringify(sample) + '\n', 'a');
    ns.write('data/stocks-rec-at.txt', String(sample.at), 'w');
    await ns.sleep(EVERY_MS);
  }
}
