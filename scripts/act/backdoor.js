// One-shot: installs backdoors on the faction servers that are rooted and within hacking level.
import { routes } from '../lib/net.js';
import { guarded } from '../lib/guard.js';

const TARGETS = ['CSEC', 'avmnite-02h', 'I.I.I.I', 'run4theh111z', 'fulcrumassets'];

/** @param {NS} ns */
export const main = guarded('act/backdoor.js', async (ns) => {
  const sing = ns.singularity;
  const paths = routes((host) => ns.scan(host));
  const level = ns.getHackingLevel();
  const open = TARGETS.filter((host) => paths[host] !== undefined)
    .map((host) => ns.getServer(host))
    .filter((s) => s.hasAdminRights && !s.backdoorInstalled && s.requiredHackingSkill <= level);
  for (const server of open) {
    sing.connect('home');
    paths[server.hostname].slice(1).forEach((host) => sing.connect(host));
    await sing.installBackdoor();
    sing.connect('home');
  }
});
