// Dev: measures how many game ms the engine really processes per real ms (time compression actually
// reached) over args[0] real seconds; appends the result to data/dnet-speed.txt.
import { guarded } from '../lib/guard.js';

/** @param {NS} ns */
export const main = guarded('dev/dnet-speed.js', async (ns) => {
  const seconds = Number(ns.args[0] ?? 10);
  const label = String(ns.args[1] ?? '');
  const speed = Number(ns.read('speed.txt')) || 1;
  const [game0, real0] = [ns.getPlayer().totalPlaytime, Date.now()];
  while (Date.now() - real0 < seconds * 1000) await ns.sleep(100 * speed);
  const [game1, real1] = [ns.getPlayer().totalPlaytime, Date.now()];
  const reached = (game1 - game0) / (real1 - real0);
  const log = JSON.parse(ns.read('data/dnet-speed.txt') || '[]');
  ns.write('data/dnet-speed.txt', JSON.stringify([...log, { at: real1, label, reached: Math.round(reached * 10) / 10, wanted: speed }]), 'w');
});
