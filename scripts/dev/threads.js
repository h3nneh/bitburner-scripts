// Dev: counts the worker threads per script (and the experience workers) on all servers, to data/threads.txt.
import { crawl } from '../lib/net.js';

/** @param {NS} ns */
export async function main(ns) {
  const hosts = crawl((host) => ns.scan(host));
  const procs = hosts.flatMap((host) => ns.ps(host).map((proc) => ({ ...proc, host })));
  const label = (proc) => (proc.args[2] === 'xp' ? `xp ${proc.args[0]}` : proc.filename);
  const tally = procs.reduce((sum, proc) => ({ ...sum, [label(proc)]: (sum[label(proc)] ?? 0) + proc.threads }), {});
  const ram = hosts.filter((host) => ns.hasRootAccess(host)).reduce((sum, host) => sum + ns.getServerMaxRam(host), 0);
  ns.write('data/threads.txt', JSON.stringify({ hosts: hosts.length, ramTB: ram / 1024, level: ns.getHackingLevel(), weakenMs: ns.getWeakenTime('joesguns'), tally }), 'w');
}
