// Pure corporation policy. No ns calls in here.

// Share of an office per job. material: produces and sells, product: develops products,
// support: the other cities of a product division, which mostly do research.
export const RATIOS = {
  material: { Operations: 0.3, Engineer: 0.3, Business: 0.1, Management: 0.2, 'Research & Development': 0.1 },
  product: { Operations: 0.25, Engineer: 0.3, Business: 0.1, Management: 0.25, 'Research & Development': 0.1 },
  support: { Operations: 0.1, Engineer: 0.1, Business: 0.1, Management: 0.1, 'Research & Development': 0.6 },
};

// The job with the fewest employees relative to its ratio (the first one on a tie).
export const nextHire = (jobs, ratios) => Object.keys(ratios).toSorted((a, b) => (jobs[a] ?? 0) / ratios[a] - (jobs[b] ?? 0) / ratios[b])[0];

// Amounts of the boost materials that fill `space`, split by the industry's factors.
export const boostTargets = (space, factors, sizes) => {
  const used = Object.entries(factors).filter(([, factor]) => factor > 0);
  const sum = used.reduce((total, [, factor]) => total + factor, 0);
  return Object.fromEntries(used.map(([name, factor]) => [name, Math.floor((space * factor) / sum / sizes[name])]));
};

const WORTH_BUYING = 0.05; // only buy when at least this share of the target is missing

export const boostPurchases = (targets, stored) =>
  Object.entries(targets)
    .map(([name, target]) => ({ name, amount: target - (stored[name] ?? 0), target }))
    .filter((p) => p.amount > p.target * WORTH_BUYING)
    .map(({ name, amount }) => ({ name, amount }));

const CYCLE_S = 10;
const round = (value) => Math.round(value * 1000) / 1000;

// Price multiplier on the market price for a product without Market-TA.
export const priceStep = (multiplier, product) => {
  const perCycle = product.productionAmount * CYCLE_S;
  if (perCycle <= 0) return multiplier;
  if (product.stored > perCycle * 2) return Math.max(1, round(multiplier * 0.9));
  if (product.stored < perCycle * 0.5) return round(multiplier * 1.05);
  return multiplier;
};

const STAGNANT = 1.05;

// offers: the investment offers of the last cycles, oldest first.
export const shouldAccept = (offers, span) => offers.length >= span && offers[0] > 0 && offers.at(-1) <= offers.at(-span) * STAGNANT;

// The next research in order, once the points cover twice its cost; null otherwise.
export const nextResearch = (order, done, points, costOf) => {
  const next = order.find((name) => !done.includes(name));
  return next !== undefined && points >= 2 * costOf(next) ? next : null;
};

// missing: [{ name, missing }] reputation per faction. Returns [{ faction, amount }].
export const bribes = (missing, funds, part, perRep) =>
  missing.filter((f) => f.missing > 0).map((f) => ({ faction: f.name, amount: Math.min(funds * part, f.missing * perRep) }));

export const nextProductName = (names) => `P-${Math.max(0, ...names.map((name) => Number(name.split('-')[1]) || 0)) + 1}`;

export const weakestProduct = (products) => products.filter((p) => p.developmentProgress >= 100).toSorted((a, b) => a.rating - b.rating)[0]?.name ?? null;

export const within = (cost, funds, part) => cost <= funds * part;

// --- Whether the corporation is worth running at all ---------------------------------------------
// Outside BitNode 3 the player pays the 150b seed. Money reaches the player only as dividends,
// taxed to (dividends)^(CorporationSoftcap - 0.15), or as share sales after going public, worth
// about the valuation once; bribes need a valuation of 100t and cost 1e9 per reputation point,
// a thousand times what a faction donation costs. Measured in BN12.17 with this suite: founded at
// game hour 8 when 150b were spare, 4 rounds taken by hour 9.6 at valuations of 10b to 100b,
// funds 4.6b and profit 130k/s at hour 10.7 while the player held 57t. A corporation pays back
// only in BitNode 3 or in BitNodes that run for days.
const SEED_NODE = 3;
const LONG_NODE_HOURS = 24; // typical game hours of a BitNode from which a self-funded corporation may pay back
const MIN_SOFTCAP = 0.15; // below it the game refuses to create a corporation
const RECENT_RUNS = 5;

const median = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// runs: [{ node, gameHours, distorted? }], oldest first (data/runs.txt). Median game hours of the last
// runs of `node` that were not marked as distorted (experiments, rehearsals), null without any.
export const typicalHours = (runs, node, count = RECENT_RUNS) => {
  const hours = runs.filter((r) => r.node === node && !r.distorted).slice(-count).map((r) => r.gameHours);
  return hours.length === 0 ? null : median(hours);
};

// node: current BitNode, runs: finished runs, softcap: BitNode multiplier CorporationSoftcap.
// Returns { worth, reason }; main.js starts corp.js only when worth is true.
export const corpVerdict = ({ node, runs, softcap = 1 }) => {
  if (softcap < MIN_SOFTCAP) return { worth: false, reason: 'switched off by the BitNode' };
  if (node === SEED_NODE) return { worth: true, reason: 'seed money in BitNode 3' };
  const hours = typicalHours(runs, node);
  if (hours === null) return { worth: false, reason: `no finished run of BN${node} yet, a self-funded corporation needs ${LONG_NODE_HOURS}+ h` };
  const reason = `BN${node} runs last ${Math.round(hours * 10) / 10} h, a self-funded corporation needs ${LONG_NODE_HOURS}+ h`;
  return { worth: hours >= LONG_NODE_HOURS, reason };
};

// What the player receives from `total` dividends of one cycle when owning `owned` of the shares.
export const dividendShare = (total, owned, softcap) => (total * owned) ** (1 - (1 - softcap + 0.15));

const UNITS = [[1e15, 'q'], [1e12, 't'], [1e9, 'b'], [1e6, 'm'], [1e3, 'k']];

// 150e9 -> '150b'
export const short = (value) => {
  const [size, unit] = UNITS.find(([limit]) => Math.abs(value) >= limit) ?? [1, ''];
  return `${Math.round((value / size) * 100) / 100}${unit}`;
};

const ROUNDS = 4;

// corp: { public, round, valuation } or null. limits: { seed, bribeAt }. Returns { stage, waits } for the card.
export const corpStage = (corp, limits) => {
  if (corp === null) return { stage: 'not founded', waits: `seed ${short(limits.seed)} from the player` };
  if (corp.public) return { stage: 'public', waits: corp.valuation < limits.bribeAt ? `valuation ${short(limits.bribeAt)} for bribes` : 'nothing' };
  if (corp.round <= ROUNDS) return { stage: `private, round ${corp.round} of ${ROUNDS}`, waits: 'investor offer to level off' };
  return { stage: 'private, rounds done', waits: 'a finished product to go public' };
};

// Reputation bribed in the BitNode that started at `reset`; prev: { reset, rep } or null.
export const addBribed = (prev, reset, rep) => ({ reset, rep: (prev?.reset === reset ? prev.rep : 0) + rep });
