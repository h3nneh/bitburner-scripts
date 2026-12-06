// Dev: stops the darknet module for an A/B measurement: the daemon on home and every process on darkweb
// and on the darknet servers the map knows. The workers die with their servers anyway.
import { guarded } from '../lib/guard.js';

/** @param {NS} ns */
export const main = guarded('dev/dnet-stop.js', async (ns) => {
  ns.scriptKill('darknet.js', 'home');
  const peeked = ns.peek(7704);
  const hosts = ['darkweb', ...Object.keys(peeked === 'NULL PORT DATA' ? {} : JSON.parse(peeked))];
  const stopped = hosts.filter((host) => ns.serverExists(host)).map((host) => ns.killall(host)).filter(Boolean).length;
  ns.write('data/dnet-stop.txt', JSON.stringify({ at: Date.now(), hosts: hosts.length, stopped }), 'w');
});
