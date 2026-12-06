// Pure decisions around the stock trader: market pace, install windows, idle money, whether to invest,
// and the rows of its status card. No ns calls in here.

const median = (values) => {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// Game minutes per market tick from the real time stamps of the last ticks; null until two gaps are known.
// The game lets the market tick at most once per 4 real seconds (StockMarket.ts, msPerStockUpdateMin),
// so under time compression a tick can be far more than its nominal 6 game seconds apart.
export const tickMinutes = (stamps, speed) => {
  const gaps = stamps.slice(1).map((at, i) => at - stamps[i]);
  return gaps.length < 2 ? null : (median(gaps) * speed) / 60000;
};

// Expected game minutes of an install window: the median of the last ones, `fallback` before any is known.
export const windowMinutes = (lengths, fallback) => median(lengths) ?? fallback;

// Market ticks still expected before the next install. Window lengths spread widely (2 to 300 game
// minutes), so a window that outlived the usual length is expected to last `lindy` times its age more.
export const ticksLeft = ({ since, length, perTick, floorMinutes, lindy }) => (perTick === null ? 0 : Math.max(length - since, since * lindy, floorMinutes) / perTick);

// Book of install windows kept in a file across restarts: { aug, minutes, lengths, perTick }.
// On a new install the minutes seen last in the old window become its length.
export const turnBook = (book, aug, keep) => {
  if (book === null) return { aug, minutes: 0, lengths: [] };
  if (book.aug === aug) return book;
  return { ...book, aug, minutes: 0, lengths: [...book.lengths, book.minutes].filter((m) => m > 0).slice(-keep) };
};

// Cash that nothing else spent during the last `span` game minutes: the lowest cash seen in that time.
// samples: [{ minute, cash }] oldest first. 0 until the samples cover the whole span.
export const idleCash = (samples, now, span) => {
  const recent = samples.filter((s) => s.minute >= now - span);
  const covered = samples.length > 0 && samples[0].minute <= now - span;
  return covered ? Math.min(...recent.map((s) => s.cash)) : 0;
};

export const keepSamples = (samples, sample, span) => [...samples, sample].filter((s) => s.minute >= sample.minute - span * 2);

// Whether money may go into stocks now and why not. Install states come from act/augs.js:
// 'pending' (an install comes), 'hold' (waits for Daedalus reputation), 'collect' or '' (buys augmentations).
// The augmentation planner counts only cash, so money in stocks delays installs while it collects.
// fast: the market ticks often enough for an install window (see FAST_TICK in stocks.js); throttled to
// one tick per 4 real seconds, a window has a few ticks and no forecast beats the spread in them.
export const stance = ({ flag, install, tix, fast, investStates }) => {
  if (flag !== '' || install === 'pending') return { sell: true, invest: false, why: 'install ahead: sold everything' };
  if (!tix) return { sell: false, invest: false, why: 'no TIX API access' };
  if (!fast) return { sell: false, invest: false, why: 'idle by design: market throttled to one tick per 4 real s, too few ticks per install window' };
  if (!investStates.includes(install)) return { sell: false, invest: false, why: `cash goes to augmentations first (install state ${install || 'buying'})` };
  return { sell: false, invest: true, why: 'investing idle cash' };
};

// 4S data pays only when the trader may invest and the cost is small against the money:
// with a fast market a few windows repay it, with the throttled market only pocket money may go.
export const dataWorth = ({ invest, cash, cost, fast, fastShare, slowShare }) => invest && cost <= cash * (fast ? fastShare : slowShare);

const pct = (x) => `${(x * 100).toFixed(1)} %`;

// Why there are no orders although money is free: the best stock against its spread.
export const blocker = ({ best, ticks, needed, warm }) => {
  if (!warm) return `estimates warm up: ${needed.have}/${needed.need} ticks`;
  if (best === null) return 'no stock with a clear forecast';
  return `best ${best.sym} gains ${pct(best.gain)} in ${ticks.toFixed(1)} ticks, spread costs ${pct(best.cost)}`;
};

// Status card rows. pnl: { aug, node } = money from stock trades plus what the open positions bring.
export const cardRows = ({ mode, why, value, cash, perTick, ticks, pnl, top, fmt }) => [
  ['mode', mode],
  ['why', why],
  ['invested', `${fmt(value)} (${pct(value / Math.max(value + cash, 1))} of money)`],
  ['market', perTick === null ? 'measuring tick pace' : `tick every ${(perTick * 60).toFixed(0)} game s, ${ticks.toFixed(1)} ticks left in window`],
  ['P&L window', fmt(pnl.aug)],
  ['P&L BitNode', `${fmt(pnl.node)} (incl. 4S data)`],
  ...top,
];
