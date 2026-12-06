// Dev: appends one snapshot of Stanek's Gift (fragments, charges, effects, multipliers, biggest hosts) to data/stanek-probe.txt.
import { guarded } from '../lib/guard.js';

const OUT = 'data/stanek-probe.txt';
const TOP_HOSTS = 6;

const hosts = (ns) => {
  const seen = new Set(['home']);
  const queue = ['home'];
  while (queue.length > 0) ns.scan(queue.shift()).filter((h) => !seen.has(h)).forEach((h) => seen.add(h) && queue.push(h));
  return [...seen].map((h) => ({ h, ram: ns.getServerMaxRam(h), used: ns.getServerUsedRam(h), cores: ns.getServer(h).cpuCores })).toSorted((a, b) => b.ram - a.ram).slice(0, TOP_HOSTS);
};

/** @param {NS} ns */
export const main = guarded('dev/stanek-probe.js', async (ns) => {
  const st = ns.stanek;
  if (ns.args[0] === 'defs') return ns.write('data/stanek-defs.txt', JSON.stringify(st.fragmentDefinitions()), 'w');
  const frags = st.activeFragments().map((f) => ({ id: f.id, x: f.x, y: f.y, r: f.rotation, type: f.type, hc: f.highestCharge, nc: f.numCharge, eff: f.chargedEffect }));
  const p = ns.getPlayer();
  const snap = {
    at: Date.now(),
    clock: JSON.parse(ns.read('data/clock.txt') || 'null'),
    node: JSON.parse(ns.read('data/nodeclock.txt') || 'null'),
    reset: ns.getResetInfo().lastAugReset,
    w: st.giftWidth(),
    h: st.giftHeight(),
    power: ns.getBitNodeMultipliers().StaneksGiftPowerMultiplier,
    size: ns.getBitNodeMultipliers().StaneksGiftExtraSize,
    hacking: p.mults.hacking,
    level: p.skills.hacking,
    frags,
    hosts: hosts(ns),
  };
  ns.write(OUT, JSON.stringify(snap) + '\n', 'a');
});
