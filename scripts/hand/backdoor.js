// One-shot (no Singularity needed): opens back doors on the faction servers that are rooted and
// within the hacking level, by typing the way there into the terminal. Writes data/backdoor.txt.
// Args: other servers to open instead (e.g. for a test).
import { backdoorDone, backdoorLine } from '../lib/hands.js';
import { routes } from '../lib/net.js';
import { fill, linesAfter, menuItem, submit } from '../lib/ui.js';
import { page, takePage, until } from '../lib/screen.js';
import { guarded } from '../lib/guard.js';

const TARGETS = ['CSEC', 'avmnite-02h', 'I.I.I.I', 'run4theh111z', 'fulcrumassets'];
const OUT = 'data/backdoor.txt';
const POLL_MS = 1000; // game time
const POLLS = 600; // ten game minutes for one back door

// Types one line and waits in game time until `finished(lines)`; false when the terminal did not follow.
const typed = async (ns, line, finished) => {
  menuItem(page(), 'Terminal')?.click();
  if ((await until(() => fill(page(), line))) === null || (await until(() => submit(page(), line))) === null) return false;
  for (let i = 0; i < POLLS; i += 1) {
    if (finished(linesAfter(page(), line) ?? [])) return true;
    await ns.sleep(POLL_MS);
  }
  return false;
};

/** @param {NS} ns */
export const main = guarded('hand/backdoor.js', async (ns) => {
  const paths = routes((host) => ns.scan(host));
  const level = ns.getHackingLevel();
  const wanted = ns.args.length > 0 ? ns.args.map(String) : TARGETS;
  const open = wanted.filter((host) => paths[host] !== undefined)
    .map((host) => ns.getServer(host))
    .filter((s) => s.hasAdminRights && !s.backdoorInstalled && s.requiredHackingSkill <= level);
  if (open.length === 0) return ns.write(OUT, JSON.stringify({ opened: [], open: [] }), 'w');
  if (!(await takePage(ns))) return ns.write(OUT, JSON.stringify({ failed: 'page busy' }), 'w');
  const opened = [];
  for (const server of open) {
    const host = server.hostname;
    if (await typed(ns, backdoorLine(paths[host]), (lines) => backdoorDone(lines, host))) opened.push(host);
  }
  await typed(ns, 'home', () => true);
  ns.write(OUT, JSON.stringify({ opened, open: open.map((s) => s.hostname) }), 'w');
});
