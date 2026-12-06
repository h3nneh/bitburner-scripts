// Darknet worker: frees the RAM the server's owner blocks, with all its threads (clearing it all leaves a
// cache file). Args: its server.
import { PORTS } from '../lib/darknetboard.js';
import { reported } from '../lib/darknetguard.js';

/** @param {NS} ns */
export const main = reported('w/dnet-free.js', async (ns) => {
  ns.disableLog('ALL');
  while (ns.dnet.getBlockedRam() > 0) {
    const result = await ns.dnet.memoryReallocation();
    if (!result.success) return;
  }
  ns.writePort(PORTS.news, JSON.stringify({ k: 'freed', host: ns.args[0] }));
});
