// Cloud server buyer: spends a share of the money on servers. Start: `run fleet.js [share] [reserve]`.
import { budgetPart, nextMove, wantsMore } from './lib/fleet.js';
import { parseStatus, statusFile } from './lib/status.js';
import { guarded } from './lib/guard.js';

const MIN_RAM = 8;
const DEFAULT_PART = 0.25; // of the money per purchase, the rest stays for augmentations
const IDLE_MS = 10000;
const SAVE_FILE = 'data/save.txt'; // money act/augs.js is saving for augmentations that have their reputation

const look = (ns, reserve, part) => ({
  budget: (ns.getServerMoneyAvailable('home') - reserve) * part,
  owned: ns.cloud.getServerNames().map((host) => ({ host, ram: ns.getServerMaxRam(host) })),
  limit: ns.cloud.getServerLimit(),
  maxRam: ns.cloud.getRamLimit(),
  minRam: MIN_RAM,
  cost: (ram) => ns.cloud.getServerCost(ram),
  upgradeCost: (host, ram) => ns.cloud.getServerUpgradeCost(host, ram),
});

// Makes at most one purchase; true if something was bought.
export const step = (ns, reserve, part = 1) => {
  const view = look(ns, reserve, part);
  const move = nextMove(view);
  if (!move) return false;
  const done = move.type === 'buy' ? ns.cloud.purchaseServer(`c-${view.owned.length}`, move.ram) !== '' : ns.cloud.upgradeServer(move.host, move.ram);
  ns.print(`${move.type} ${move.host ?? ''} ${move.ram} GB for ${Math.round(move.price)}: ${done ? 'ok' : 'failed'}`);
  return Boolean(done);
};

/** @param {NS} ns */
export const main = guarded('fleet.js', async (ns) => {
  ns.disableLog('ALL');
  const part = Number(ns.args[0] ?? DEFAULT_PART);
  const reserve = Number(ns.args[1] ?? 0);
  while (true) {
    const rows = parseStatus(ns.read(statusFile('hack')))?.rows ?? null;
    const kept = Math.max(reserve, Number(ns.read(SAVE_FILE)) || 0);
    if (!wantsMore(rows) || !step(ns, kept, budgetPart(rows, part))) await ns.sleep(IDLE_MS);
  }
});
