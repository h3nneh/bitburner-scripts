// One-shot: upgrades home RAM and cores while they are cheap compared to the money at hand.
import { worthIt } from '../lib/progress.js';

const RAM_PART = 0.5;
const CORES_PART = 0.1;

/** @param {NS} ns */
export async function main(ns) {
  const sing = ns.singularity;
  const money = () => ns.getServerMoneyAvailable('home');
  while (worthIt(sing.getUpgradeHomeRamCost(), money(), RAM_PART) && sing.upgradeHomeRam()) await ns.sleep(10);
  while (worthIt(sing.getUpgradeHomeCoresCost(), money(), CORES_PART) && sing.upgradeHomeCores()) await ns.sleep(10);
}
