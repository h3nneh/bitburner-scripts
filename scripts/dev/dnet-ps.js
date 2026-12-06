// Dev: what runs on the darknet servers of the shared map, to data/dnet-ps.txt.
import { parseJson, PORTS } from '../lib/darknetboard.js';
import { guarded } from '../lib/guard.js';

/** @param {NS} ns */
export const main = guarded('dev/dnet-ps.js', async (ns) => {
  const map = parseJson(ns.peek(PORTS.map), {});
  const now = Date.now();
  const rows = ['darkweb', ...Object.keys(map)].map((host) => {
    if (!ns.serverExists(host)) return { host, gone: true };
    const procs = ns.ps(host).map((p) => `${p.filename.replace('w/dnet-', '').replace('.js', '')}x${p.threads}`);
    const e = map[host] ?? {};
    return { host, d: e.d, m: e.m, a: e.a, age: now - (e.at ?? now), ram: `${ns.getServerUsedRam(host).toFixed(1)}/${ns.getServerMaxRam(host)}`, b: ns.dnet.getBlockedRam(host), procs: procs.join(' ') };
  });
  ns.write('data/dnet-ps.txt', JSON.stringify(rows), 'w');
});
