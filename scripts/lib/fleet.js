// Pure buying policy for cloud servers. No ns calls in here.

const sizes = (minRam, maxRam) => (minRam > maxRam ? [] : [...sizes(minRam * 2, maxRam), minRam]); // largest first

const buy = (view) => {
  const ram = sizes(view.minRam, view.maxRam).find((size) => view.cost(size) <= view.budget);
  return ram === undefined ? null : { type: 'buy', ram, price: view.cost(ram) };
};

const upgrade = (view) => {
  const smallest = view.owned.toSorted((a, b) => a.ram - b.ram)[0];
  const ram = sizes(smallest.ram * 2, view.maxRam).find((size) => view.upgradeCost(smallest.host, size) <= view.budget);
  return ram === undefined ? null : { type: 'upgrade', host: smallest.host, ram, price: view.upgradeCost(smallest.host, ram) };
};

// view: { budget, owned: [{host, ram}], limit, maxRam, minRam, cost(ram), upgradeCost(host, ram) }
// Fills the free slots with the largest affordable servers, then grows the smallest one.
export const nextMove = (view) => (view.owned.length < view.limit ? buy(view) : upgrade(view));

const BUSY_ENOUGH = 0.8; // share of the threads in use below which more servers would only stand idle

// rows: the status rows of the hack manager (or null while it has not reported). Threads that train
// hacking experience are never too many, so servers are always wanted while they train.
export const wantsMore = (rows) => {
  if (rows?.some(([label, value]) => label === 'experience' && value === 'training')) return true;
  const [busy, total] = (rows?.find(([label]) => label === 'threads')?.[1] ?? '').split(/[/ ]/).map(Number);
  return !(total > 0) || busy / total >= BUSY_ENOUGH;
};
