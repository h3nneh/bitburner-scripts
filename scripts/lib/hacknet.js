// Pure buying policy for hacknet servers. No ns calls in here.

// view: { nodes: [{level, ram, cores}], costs: [{level, ram, cores}] per node, canBuyNode, nodeCost,
//         rate(level, ram, cores) -> hashes/s, budget, hashValue ($ per hash), paybackS }
const options = (view) => {
  const upgrades = view.nodes.flatMap((n, index) => {
    const now = view.rate(n.level, n.ram, n.cores);
    return [
      { kind: 'level', index, cost: view.costs[index].level, gain: view.rate(n.level + 1, n.ram, n.cores) - now },
      { kind: 'ram', index, cost: view.costs[index].ram, gain: view.rate(n.level, n.ram * 2, n.cores) - now },
      { kind: 'cores', index, cost: view.costs[index].cores, gain: view.rate(n.level, n.ram, n.cores + 1) - now },
    ];
  });
  const fresh = { kind: 'node', index: view.nodes.length, cost: view.nodeCost, gain: view.rate(1, 1, 1) };
  return view.canBuyNode ? [...upgrades, fresh] : upgrades;
};

// The purchase with the best hash gain per money that fits budget and payback time, or null.
export const bestUpgrade = (view) => {
  const pays = (o) => o.gain > 0 && Number.isFinite(o.cost) && o.cost <= view.budget && o.cost / (o.gain * view.hashValue) <= view.paybackS;
  const choice = options(view).filter(pays).toSorted((a, b) => b.gain / b.cost - a.gain / a.cost)[0];
  return choice === undefined ? null : { kind: choice.kind, index: choice.index, cost: choice.cost };
};

export const hashesToSell = (hashes, price) => Math.floor(hashes / price);

// What the hashes buy. drill: what the player trains ('gym' | 'course' | ''), from act/work.js. Sold
// for money they are under a ten-thousandth of the income; each training upgrade adds a fifth to
// the experience of the gym or the course until the next install.
const USES = { gym: 'Improve Gym Training', course: 'Improve Studying' };
export const SELL = 'Sell for Money';
export const hashUse = (drill) => USES[drill] ?? SELL;

