// One-shot: sells hashes for money and buys the hacknet upgrades that pay back quickly.
import { SELL, bestUpgrade, hashUse, hashesToSell } from '../lib/hacknet.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const DRILL_FILE = 'data/drill.txt'; // what the player trains, from act/work.js
const SELL_VALUE = 1e6;
const BUDGET_PART = 0.05;
const PAYBACK_S = 3600;
const MAX_BUYS = 40;
const FORMULAS = 'Formulas.exe';

const look = (ns) => {
  const h = ns.hacknet;
  const count = h.numNodes();
  const mult = ns.getHacknetMultipliers().production;
  const indexes = Array.from({ length: count }, (_, i) => i);
  return {
    nodes: indexes.map((i) => h.getNodeStats(i)),
    costs: indexes.map((i) => ({ level: h.getLevelUpgradeCost(i, 1), ram: h.getRamUpgradeCost(i, 1), cores: h.getCoreUpgradeCost(i, 1) })),
    canBuyNode: count < h.maxNumNodes(),
    nodeCost: h.getPurchaseNodeCost(),
    rate: (level, ram, cores) => ns.formulas.hacknetServers.hashGainRate(level, 0, ram, cores, mult),
    budget: ns.getServerMoneyAvailable('home') * BUDGET_PART,
    hashValue: SELL_VALUE / h.hashCost(SELL),
    paybackS: PAYBACK_S,
  };
};

const buy = (ns, move) => {
  const h = ns.hacknet;
  if (move.kind === 'node') return h.purchaseNode() >= 0;
  if (move.kind === 'level') return h.upgradeLevel(move.index, 1);
  return move.kind === 'ram' ? h.upgradeRam(move.index, 1) : h.upgradeCore(move.index, 1);
};

/** @param {NS} ns */
export const main = guarded('act/hacknet.js', async (ns) => {
  const h = ns.hacknet;
  const use = hashUse(ns.read(DRILL_FILE));
  let boosts = 0;
  while (use !== SELL && boosts < MAX_BUYS && h.numHashes() >= h.hashCost(use) && h.spendHashes(use)) boosts += 1;
  const sold = use === SELL ? hashesToSell(h.numHashes(), h.hashCost(SELL)) : 0;
  if (sold > 0) h.spendHashes(SELL, undefined, sold);
  let bought = 0;
  if (!ns.fileExists(FORMULAS, 'home')) return ns.write(statusFile('hacknet'), statusText([['state', `needs ${FORMULAS}`], ['sold for', `${sold} m`]], Date.now()), 'w');
  for (let move = bestUpgrade(look(ns)); move !== null && bought < MAX_BUYS && buy(ns, move); move = bestUpgrade(look(ns))) bought += 1;
  const nodes = look(ns).nodes;
  const rows = [['servers', nodes.length], ['hashes/s', nodes.reduce((sum, n) => sum + n.production, 0).toFixed(3)], ['hashes go to', use], ['sold for', `${sold} m`], ['upgrades bought', bought]];
  ns.write(statusFile('hacknet'), statusText(rows, Date.now()), 'w');
});
