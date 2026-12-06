// One-shot: upgrades home RAM and cores while they are cheap compared to the money at hand.
import { worthIt } from '../lib/progress.js';
import { guarded } from '../lib/guard.js';

const RAM_PART = 0.5;
const CORES_PART = 0.1;
const HOME_FILE = 'data/home.txt'; // for the specs on the dashboard (manager.js)

/** @param {NS} ns */
export const main = guarded('act/home.js', async (ns) => {
  const sing = ns.singularity;
  const money = () => ns.getServerMoneyAvailable('home');
  while (worthIt(sing.getUpgradeHomeRamCost(), money(), RAM_PART) && sing.upgradeHomeRam()) await ns.sleep(10);
  while (worthIt(sing.getUpgradeHomeCoresCost(), money(), CORES_PART) && sing.upgradeHomeCores()) await ns.sleep(10);
  ns.write(HOME_FILE, JSON.stringify({ cores: ns.getServer('home').cpuCores }), 'w');
});
