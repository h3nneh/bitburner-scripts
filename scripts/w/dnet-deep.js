// Darknet worker: phishes like dnet-phish.js on a server that may drift past an air gap (see watches()
// in lib/darknetboard.js). Once its server lies beyond the gap, where no wave from darkweb arrives, it
// joins the current wave itself: it claims its server and turns into a crawler, which visits the
// servers down there and leaves a watcher behind again. Args: its server, 1 if a crawler fits here.
import { AIR_GAP, claim, parseJson, PORTS, restOf, SCRIPTS } from '../lib/darknetboard.js';
import { reported } from '../lib/darknetguard.js';

const CHECK_EVERY = 10; // attacks between two looks at the own depth

// Starts a crawler for the current wave on this server if no crawler of the wave was here yet.
const joinWave = (ns, here) => {
  const wave = parseJson(ns.peek(PORTS.wave), null);
  const claimed = claim(wave, wave?.id, here);
  if (!claimed.ok) return;
  ns.clearPort(PORTS.wave);
  ns.writePort(PORTS.wave, JSON.stringify(claimed.wave));
  ns.spawn(SCRIPTS.crawl, { threads: 1, spawnDelay: 0 }, wave.id, 'node');
};

/** @param {NS} ns */
export const main = reported('w/dnet-deep.js', async (ns) => {
  ns.disableLog('ALL');
  const [here, fits] = ns.args;
  for (let attacks = 1; ; attacks += 1) {
    const result = await ns.dnet.phishingAttack();
    if (result.message.includes('cache')) ns.writePort(PORTS.news, JSON.stringify({ k: 'phish', host: here }));
    const rest = restOf(ns.peek(PORTS.rest));
    if (rest > 0) await ns.sleep(rest);
    if (fits !== 1 || attacks % CHECK_EVERY !== 0) continue;
    if (ns.dnet.getServerDetails(here).depth > AIR_GAP) joinWave(ns, here);
  }
});
