// One-shot (no Singularity needed): opens back doors on the faction servers that are rooted and
// within the hacking level, by typing the way there into the terminal. Writes data/backdoor.txt.
// Args: other servers to open instead (e.g. for a test).
import { backdoorDone, backdoorLine } from '../lib/hands.js';
import { routes } from '../lib/net.js';
import { takePage, typed } from '../lib/screen.js';
import { guarded } from '../lib/guard.js';

const TARGETS = ['CSEC', 'avmnite-02h', 'I.I.I.I', 'run4theh111z', 'fulcrumassets'];
const OUT = 'data/backdoor.txt';

// The servers whose back door can be opened now: [{ host, route }].
export const doorsToOpen = (ns, wanted = TARGETS) => {
  const paths = routes((host) => ns.scan(host));
  const level = ns.getHackingLevel();
  return wanted
    .filter((host) => paths[host] !== undefined)
    .map((host) => ns.getServer(host))
    .filter((s) => s.hasAdminRights && !s.backdoorInstalled && s.requiredHackingSkill <= level)
    .map((s) => ({ host: s.hostname, route: paths[s.hostname] }));
};

// Opens them on the terminal (the caller has the page); returns the hosts that worked.
export const openDoors = async (ns, doors) => {
  const opened = [];
  for (const { host, route } of doors) {
    if (await typed(ns, backdoorLine(route), (lines) => backdoorDone(lines, host))) opened.push(host);
  }
  if (doors.length > 0) await typed(ns, 'home', () => true);
  return opened;
};

/** @param {NS} ns */
export const main = guarded('hand/backdoor.js', async (ns) => {
  const doors = doorsToOpen(ns, ns.args.length > 0 ? ns.args.map(String) : TARGETS);
  if (doors.length === 0) return ns.write(OUT, JSON.stringify({ opened: [], open: [] }), 'w');
  if (!(await takePage(ns))) return ns.write(OUT, JSON.stringify({ failed: 'page busy' }), 'w');
  ns.write(OUT, JSON.stringify({ opened: await openDoors(ns, doors), open: doors.map((d) => d.host) }), 'w');
});
