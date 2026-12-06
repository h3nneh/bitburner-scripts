// Dev: what the darknet tells about the current labyrinth; writes data/dnet-labinfo.txt.
import { guarded } from '../lib/guard.js';

const LABS = ['th3_l4byr1nth', 'cru3l_l4byr1nth', 'm3rc1l3ss_l4byr1nth', 'ub3r_l4byr1nth'];

/** @param {NS} ns */
export const main = guarded('dev/dnet-labinfo.js', async (ns) => {
  const found = LABS.filter((lab) => ns.serverExists(lab));
  const details = found.map((lab) => ns.dnet.getServerDetails(lab));
  const out = { at: Date.now(), found, details, board: ns.peek(7705), depths: Object.values(JSON.parse(ns.peek(7704) === 'NULL PORT DATA' ? '{}' : ns.peek(7704))).reduce((acc, e) => ({ ...acc, [e.d]: (acc[e.d] ?? 0) + 1 }), {}), deep: ns.dnet.getServerDetails('darkweb').depth };
  ns.write('data/dnet-labinfo.txt', JSON.stringify(out), 'w');
});
