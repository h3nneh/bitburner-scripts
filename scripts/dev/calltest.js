// Dev one-shot: tries the one-call worker with a few functions and writes data/calltest.txt.
import { call } from '../lib/remote.js';
import { guarded } from '../lib/guard.js';

/** @param {NS} ns */
export const main = guarded('dev/calltest.js', async (ns) => {
  const rows = [];
  for (const [name, args] of [['singularity.getFactionRep', ['Daedalus']], ['singularity.getOwnedAugmentations', [false]], ['getHackingLevel', []], ['singularity.noSuchThing', []], ['singularity.getFactionRep', ['No Such Faction']]]) {
    const answer = await call(ns, name, args);
    rows.push({ name, ok: answer.ok, value: Array.isArray(answer.value) ? answer.value.length : answer.value, failed: answer.failed?.slice(0, 80) });
  }
  ns.write('data/calltest.txt', JSON.stringify(rows), 'w');
});
