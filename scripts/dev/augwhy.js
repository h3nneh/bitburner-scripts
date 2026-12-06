// Dev one-shot: why the augmentations that raise the hacking multiplier are not bought yet.
// Appends one JSON line to data/augwhy.txt: real hours in the BitNode, money, and per missing augmentation its gain, price and
// the reputation it asks for against the best reputation among the joined factions that offer it.
import { hackingGain } from '../lib/augs.js';
import { guarded } from '../lib/guard.js';

const OUT = 'data/augwhy.txt';

/** @param {NS} ns */
export const main = guarded('dev/augwhy.js', async (ns) => {
  const sing = ns.singularity;
  const owned = sing.getOwnedAugmentations(true);
  const factions = ns.getPlayer().factions;
  const offers = factions.flatMap((faction) => sing.getAugmentationsFromFaction(faction).map((name) => ({ name, faction, rep: sing.getFactionRep(faction) })));
  const names = [...new Set(offers.map((o) => o.name))].filter((name) => !owned.includes(name));
  const rows = names
    .map((name) => {
      const best = offers.filter((o) => o.name === name).toSorted((a, b) => b.rep - a.rep)[0];
      return { name, faction: best.faction, gain: Math.round(1000 * hackingGain(sing.getAugmentationStats(name))) / 1000, price: sing.getAugmentationPrice(name), repReq: sing.getAugmentationRepReq(name), rep: Math.round(best.rep) };
    })
    .filter((row) => row.gain > 0)
    .toSorted((a, b) => b.gain - a.gain);
  const reset = ns.getResetInfo();
  const line = { hours: (Date.now() - reset.lastNodeReset) / 3.6e6, installed: sing.getOwnedAugmentations(false).length, money: ns.getServerMoneyAvailable('home'), factions, rows };
  ns.write(OUT, `${JSON.stringify(line)}\n`, 'a');
});
