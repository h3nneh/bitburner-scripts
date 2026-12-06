// Dev: writes b1t_flum3.exe (the way out of a rehearsal) now and reports to data/flume.txt.
import { guarded } from '../lib/guard.js';

const FLUME = 'b1t_flum3.exe';

/** @param {NS} ns */
export const main = guarded('dev/flume.js', async (ns) => {
  const looks = [];
  for (let i = 0; i < 300 && !ns.fileExists(FLUME, 'home'); i += 1) {
    const work = ns.singularity.getCurrentWork();
    if (work?.programName !== FLUME) looks.push([i, work?.type ?? null, ns.singularity.createProgram(FLUME, false)]);
    await ns.sleep(200);
  }
  ns.write('data/flume.txt', JSON.stringify({ at: Date.now(), there: ns.fileExists(FLUME, 'home'), looks: looks.slice(0, 12) }), 'w');
});
