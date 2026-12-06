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

const LAST_STEP = 'last step'; // the red pill is installed: only the hacking level is waited for
const EXPERIENCE = ['training', LAST_STEP];
const BUSY_ENOUGH = 0.8; // share of the threads in use below which more servers would only stand idle

// rows: the status rows of the hack manager (or null while it has not reported). Servers are wanted
// while the experience they train is what the run waits for, and else while the waves use most of the
// threads the trainers leave them (the trainers always fill their share).
export const wantsMore = (rows) => {
  const row = (name) => rows?.find(([label]) => label === name)?.[1];
  if (EXPERIENCE.includes(row('experience'))) return true;
  const use = parseFloat(row('waves use'));
  if (!Number.isNaN(use)) return use >= BUSY_ENOUGH * 100;
  const [busy, total] = (row('threads') ?? '').split(/[/ ]/).map(Number);
  return !(total > 0) || busy / total >= BUSY_ENOUGH;
};

// Share of the money one purchase may take: all of it in the last step (nothing else is bought then),
// else `part` (the rest stays for augmentations).
export const budgetPart = (rows, part) => (rows?.some(([label, value]) => label === 'experience' && value === LAST_STEP) ? 1 : part);
