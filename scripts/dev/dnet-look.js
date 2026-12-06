// Dev: dumps what the darknet looks like from home to data/dnet-look.txt.

import { guarded } from '../lib/guard.js';

/** @param {NS} ns */
export const main = guarded('dev/dnet-look.js', async (ns) => {
  const player = ns.getPlayer();
  const out = {
    at: Date.now(),
    node: ns.getResetInfo().currentNode,
    charisma: player.skills.charisma,
    chaExp: player.exp.charisma,
    chaMult: player.mults.charisma,
    chaExpMult: player.mults.charisma_exp,
    crimeSuccess: player.mults.crime_success,
    karma: ns.heart.break(),
    tor: ns.hasTorRouter(),
    navigator: ns.fileExists('DarkscapeNavigator.exe', 'home'),
    homeNeighbors: ns.dnet.probe(),
    darkweb: ns.dnet.getServerDetails('darkweb'),
    darkwebFiles: ns.ls('darkweb'),
    darkwebRam: [ns.getServerMaxRam('darkweb'), ns.getServerUsedRam('darkweb')],
    instability: ns.dnet.getDarknetInstability(),
    stasis: ns.dnet.getStasisLinkedServers(),
    money: ns.getMoneySources(),
    labAugs: [...ns.getResetInfo().ownedAugs.keys()].filter((name) => /W1ngs|B00ts|Hamm|Staff|Law|Sword|Thr3ad/.test(name)),
    labs: ['th3_l4byr1nth', 'cru3l_l4byr1nth', 'm3rc1l3ss_l4byr1nth'].map((lab) => [lab, ns.serverExists(lab)]),
  };
  ns.write('data/dnet-look.txt', JSON.stringify(out), 'w');
});
