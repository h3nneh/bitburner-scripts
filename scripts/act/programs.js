// One-shot: buys the TOR router and the port openers as soon as they are affordable.
import { PROGRAMS, nextPurchase } from '../lib/progress.js';
import { guarded } from '../lib/guard.js';

/** @param {NS} ns */
export const main = guarded('act/programs.js', async (ns) => {
  const sing = ns.singularity;
  const buyNext = () => {
    const item = nextPurchase({
      hasTor: ns.hasTorRouter(),
      owned: PROGRAMS.filter((name) => ns.fileExists(name, 'home')),
      money: ns.getServerMoneyAvailable('home'),
      costOf: (name) => sing.getDarkwebProgramCost(name),
    });
    if (item === null) return false;
    return item === 'tor' ? sing.purchaseTor() : sing.purchaseProgram(item);
  };
  while (buyNext()) await ns.sleep(10);
});
