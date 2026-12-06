// Dev one-shot: carries out a hand action and records the player's state right before and after it
// (the suite's own actions would undo it within seconds). Args as hand/do.js. Writes data/handcheck.txt.
import { stepsFor } from '../lib/hands.js';
import { carryOut, takePage } from '../lib/screen.js';
import { guarded } from '../lib/guard.js';

const state = (ns) => {
  const work = ns.singularity.getCurrentWork();
  return { city: ns.getPlayer().city, work: work === null ? null : `${work.type} ${work.factionName ?? work.crimeType ?? work.classType ?? ""} ${work.factionWorkType ?? ""}`.trim(), ram: ns.getServerMaxRam('home'), money: Math.round(ns.getServerMoneyAvailable('home') / 1e6), factions: ns.getPlayer().factions.length };
};

/** @param {NS} ns */
export const main = guarded('dev/handcheck.js', async (ns) => {
  const [action, ...args] = ns.args.map(String);
  if (!(await takePage(ns))) return ns.write('data/handcheck.txt', JSON.stringify({ failed: 'page busy' }), 'w');
  const before = state(ns);
  const failed = await carryOut(stepsFor(action, args, ns.getPlayer().city));
  ns.write('data/handcheck.txt', JSON.stringify({ action, args, failed, before, after: state(ns) }), 'w');
});
