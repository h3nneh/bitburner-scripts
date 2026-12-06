// Dev one-shot: how fast the sleeves earn karma. Writes data/sleevewhy.txt: per sleeve its shock,
// sync, memory, combat skills, the chance of a homicide and what the gym gives per second.
import { guarded } from '../lib/guard.js';

const OUT = 'data/sleevewhy.txt';
const GYM = 'Powerhouse Gym';

/** @param {NS} ns */
export const main = guarded('dev/sleevewhy.js', async (ns) => {
  const count = ns.sleeve.getNumSleeves();
  const rows = Array.from({ length: count }, (_, i) => {
    const s = ns.sleeve.getSleeve(i);
    const gym = ns.formulas.work.gymGains(s, 'str', GYM);
    return { i, shock: s.shock, sync: s.sync, memory: s.memory, storedCycles: s.storedCycles, skills: s.skills, exp: Math.round(s.exp.strength), chance: ns.formulas.work.crimeSuccessChance(s, 'Homicide'), gymStrExp: gym.strExp, task: ns.sleeve.getTask(i)?.type, augs: ns.sleeve.getSleeveAugmentations(i).length };
  });
  ns.write(OUT, JSON.stringify({ karma: ns.heart.break(), rows }), 'w');
});
