// Darknet worker: phishing attacks with all its threads until the server goes down (charisma
// experience, now and then a cache file on this server), resting between attacks as long as the
// daemon asks (PORTS.rest). Args: its server.
import { PORTS, restOf } from '../lib/darknetboard.js';
import { reported } from '../lib/darknetguard.js';

/** @param {NS} ns */
export const main = reported('w/dnet-phish.js', async (ns) => {
  ns.disableLog('ALL');
  while (true) {
    const result = await ns.dnet.phishingAttack();
    if (result.message.includes('cache')) ns.writePort(PORTS.news, JSON.stringify({ k: 'phish', host: ns.args[0] }));
    const rest = restOf(ns.peek(PORTS.rest));
    if (rest > 0) await ns.sleep(rest);
  }
});
