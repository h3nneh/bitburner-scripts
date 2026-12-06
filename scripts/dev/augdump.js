// Dev one-shot: dumps every augmentation's multipliers, prerequisites, base price, reputation and
// factions to data/augdump.txt. lib/augdata.js is made from it (the page shows none of the multipliers).
import { guarded } from '../lib/guard.js';

/** @param {NS} ns */
export const main = guarded('dev/augdump.js', async (ns) => {
  const sing = ns.singularity;
  const factions = Object.values(ns.enums.FactionName);
  const names = [...new Set(factions.flatMap((faction) => sing.getAugmentationsFromFaction(faction)))].toSorted();
  const rows = names.map((name) => {
    const mults = Object.fromEntries(Object.entries(sing.getAugmentationStats(name)).filter(([, value]) => value !== 1));
    return [name, { mults, needs: sing.getAugmentationPrereq(name), price: sing.getAugmentationBasePrice(name), rep: sing.getAugmentationRepReq(name), factions: sing.getAugmentationFactions(name) }];
  });
  ns.write('data/augdump.txt', JSON.stringify(rows), 'w');
});
