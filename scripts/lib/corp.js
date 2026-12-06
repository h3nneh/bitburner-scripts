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
export const shouldAccept = (offers, window) => offers.length >= window && offers[0] > 0 && offers.at(-1) <= offers.at(-window) * STAGNANT;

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
