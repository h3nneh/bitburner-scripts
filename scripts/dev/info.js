// Dev: dumps facts about the run (BitNode multipliers, daemon requirement, graft time) to data/info.txt.
/** @param {NS} ns */
export async function main(ns) {
  const sing = ns.singularity;
  const work = sing.getCurrentWork();
  const m = ns.getBitNodeMultipliers();
  const info = {
    reset: ns.getResetInfo(),
    mults: Object.fromEntries(Object.entries(m).filter(([, v]) => v !== 1)),
    daemon: ns.serverExists('w0r1d_d43m0n') ? ns.getServerRequiredHackingLevel('w0r1d_d43m0n') : null,
    work,
    graftTime: work?.type === 'GRAFTING' ? ns.grafting.getAugmentationGraftTime(work.augmentation) : null,
    favorToDonate: ns.getFavorToDonate(),
    factions: ns.getPlayer().factions.map((f) => [f, Math.round(sing.getFactionRep(f)), Math.round(sing.getFactionFavor(f)), Math.round(sing.getFactionFavorGain(f))]),
    home: [ns.getServerMaxRam('home'), ns.getServer('home').cpuCores],
    blade: ns.bladeburner.inBladeburner() ? { rank: ns.bladeburner.getRank(), next: ns.bladeburner.getNextBlackOp(), sp: ns.bladeburner.getSkillPoints() } : null,
    hackExp: ns.getPlayer().exp.hacking,
    pmults: ns.getPlayer().mults,
  };
  ns.write('data/info.txt', JSON.stringify(info), 'w');
}
