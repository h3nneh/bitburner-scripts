// Dev: appends one sample of the gift's part of the hacking multiplier to data/stanek-watch.txt
// (one JSON line per run; start it repeatedly from outside, e.g. every few real seconds).
// Fields: n = game minutes in the BitNode, i = game minutes since the install, hack = product of the
// hacking fragments' effects as the game reports them, hc/nc = record and charges of those fragments.
import { guarded } from '../lib/guard.js';

const OUT = 'data/stanek-watch.txt';

const sample = (ns) => {
  const active = ns.stanek.activeFragments();
  const hacking = active.filter((f) => f.type === 6);
  const clock = JSON.parse(ns.read('data/clock.txt') || 'null');
  const node = JSON.parse(ns.read('data/nodeclock.txt') || 'null');
  const fresh = clock?.reset === ns.getResetInfo().lastAugReset;
  return {
    n: Math.round(node?.minutes ?? -1),
    i: fresh ? Math.round(clock.minutes) : 0,
    hack: Number(hacking.reduce((p, f) => p * f.chargedEffect, 1).toFixed(4)),
    speed: Number(active.filter((f) => f.type === 3).reduce((p, f) => p * f.chargedEffect, 1).toFixed(4)),
    hc: hacking.map((f) => Math.round(f.highestCharge)),
    nc: hacking.map((f) => Math.round(f.numCharge)),
    free: Math.round(ns.getServerMaxRam('home') - ns.getServerUsedRam('home')),
  };
};

/** @param {NS} ns */
export const main = guarded('dev/stanek-watch.js', async (ns) => {
  ns.write(OUT, JSON.stringify(sample(ns)) + '\n', 'a');
});
