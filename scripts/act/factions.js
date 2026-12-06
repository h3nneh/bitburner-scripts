// One-shot: accepts faction invitations and travels to cities whose factions are still wanted.
import { NFG } from '../lib/augs.js';
import { cityToVisit, invitesToAccept } from '../lib/progress.js';
import { guarded } from '../lib/guard.js';

const BY_PLACE = ['Sector-12', 'Aevum', 'Volhaven', 'Chongqing', 'New Tokyo', 'Ishima', 'Tian Di Hui'];

/** @param {NS} ns */
export const main = guarded('act/factions.js', async (ns) => {
  const sing = ns.singularity;
  const owned = sing.getOwnedAugmentations(true);
  const wanted = BY_PLACE.filter((faction) => sing.getAugmentationsFromFaction(faction).some((aug) => aug !== NFG && !owned.includes(aug)));
  invitesToAccept(sing.checkFactionInvitations(), ns.getPlayer().factions, wanted).forEach((faction) => sing.joinFaction(faction));
  const player = ns.getPlayer();
  const city = cityToVisit({ money: player.money, joined: player.factions, wanted, city: player.city, hacking: player.skills.hacking });
  if (city !== null) sing.travelToCity(city);
});
