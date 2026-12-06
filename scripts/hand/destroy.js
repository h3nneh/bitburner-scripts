// One-shot (no Singularity needed): finishes the BitNode as soon as the world daemon can be hacked:
// opens its back door on the terminal, picks the next BitNode of the plan (lib/bitnodes.js) on the
// BitVerse page and has the terminal start the suite there. Args: next BitNode (overrides the plan).
import { nextBitNode, recordRun } from '../lib/bitnodes.js';
import { backdoorLine } from '../lib/hands.js';
import { routes } from '../lib/net.js';
import { page, takePage, typeLater, typed, until } from '../lib/screen.js';
import { buttonWith, portal, press } from '../lib/ui.js';
import { guarded } from '../lib/guard.js';

const DAEMON = 'w0r1d_d43m0n';
const RESTART = 'boot.js';
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game minutes in this BitNode, from main.js
const RUNS_FILE = 'data/runs.txt';
const MARKS_FILE = 'data/marks.txt'; // milestones of this BitNode, from main.js
const OUT = 'data/hand-destroy.txt';
const RUNS_KEPT = 30;
const DOOR_LOOKS = 3600; // game seconds for the back door
const LOOKS = 6000; // two real minutes for the BitVerse page to show its BitNodes

const json = (ns, file, empty) => JSON.parse(ns.read(file) || empty);
const record = (ns, reset) => {
  const run = { node: reset.currentNode, level: (reset.ownedSF.get(reset.currentNode) ?? 0) + 1, gameHours: (json(ns, NODE_CLOCK_FILE, 'null')?.minutes ?? 0) / 60, realMinutes: (Date.now() - reset.lastNodeReset) / 60000, marks: json(ns, MARKS_FILE, '{}') };
  ns.write(RUNS_FILE, JSON.stringify(recordRun(json(ns, RUNS_FILE, '[]'), run, RUNS_KEPT)), 'w');
};

/** @param {NS} ns */
export const main = guarded('hand/destroy.js', async (ns) => {
  if (!ns.serverExists(DAEMON) || ns.getHackingLevel() < ns.getServerRequiredHackingLevel(DAEMON) || !ns.hasRootAccess(DAEMON)) return;
  const reset = ns.getResetInfo();
  const next = Number(ns.args[0] ?? nextBitNode(reset.ownedSF, reset.currentNode));
  const route = routes((host) => ns.scan(host))[DAEMON];
  const note = (text) => ns.write(OUT, `${JSON.stringify({ at: Date.now(), next, text })}\n`, 'a');
  if (route === undefined || !(await takePage(ns))) return note('no route or page busy');
  const there = () => portal(page(), next);
  if (!(await typed(ns, backdoorLine(route), () => there() !== undefined || buttonWith(page(), 'Continue') !== undefined, DOOR_LOOKS))) return note('the back door did not open the BitVerse');
  const spot = await until(there, LOOKS);
  if (spot === null) return note('BitNode not on the page');
  press(spot);
  const enter = await until(() => buttonWith(page(), `Enter BN${next}.`));
  if (enter === null) return note('no button to enter');
  record(ns, reset);
  note('entering');
  typeLater(ns, `run ${RESTART}`);
  press(enter);
});
