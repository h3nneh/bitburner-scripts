// Dev one-shot: where the player is and what they do, to data/where.txt (checks the hand/* actions).
import { guarded } from '../lib/guard.js';

/** @param {NS} ns */
export const main = guarded('dev/where.js', async (ns) => {
  const player = ns.getPlayer();
  const work = ns.singularity.getCurrentWork();
  ns.write('data/where.txt', JSON.stringify({ city: player.city, factions: player.factions, invited: ns.singularity.checkFactionInvitations(), work: work === null ? null : `${work.type} ${work.factionName ?? work.crimeType ?? work.classType ?? ''} ${work.factionWorkType ?? ''}`, ram: ns.getServerMaxRam('home'), queued: ns.singularity.getOwnedAugmentations(true).length - ns.singularity.getOwnedAugmentations(false).length }), 'w');
});
