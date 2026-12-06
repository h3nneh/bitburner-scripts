// One-shot (no Singularity needed): finishes the BitNode as soon as the world daemon can be hacked:
// records the run, opens the daemon's back door on the terminal, and leaves waiting on the page what
// follows (the game stops every script when the BitVerse opens): picking the next BitNode of the plan
// (lib/bitnodes.js) and starting the suite on the new BitNode's terminal. Args: next BitNode (overrides the plan).
import { finishedRun, givesUp, nextStop, recordRun } from '../lib/bitnodes.js';
import { backdoorLine } from '../lib/hands.js';
import { routes } from '../lib/net.js';
import { later, page, takePage, typed } from '../lib/screen.js';
import { bitverseMove } from '../lib/ui.js';
import { guarded } from '../lib/guard.js';

const DAEMON = 'w0r1d_d43m0n';
const RESTART = 'boot.js';
const FLUME = 'b1t_flum3.exe'; // on home through every reset: opens the BitVerse without destroying the BitNode
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game minutes in this BitNode, from main.js
const RUNS_FILE = 'data/runs.txt';
const MARKS_FILE = 'data/marks.txt'; // milestones of this BitNode, from main.js
const OUT = 'data/hand-destroy.txt';
const RUNS_KEPT = 30;
const DOOR_LOOKS = 3600; // game seconds for the back door
const END_TRIES = 3000; // five real minutes for the BitVerse's intro, the choice and the new BitNode's terminal

const json = (ns, file, empty) => JSON.parse(ns.read(file) || empty);
const minutesOf = (ns) => json(ns, NODE_CLOCK_FILE, 'null')?.minutes ?? 0;
const record = (ns, reset, gaveUp) => {
  const run = finishedRun({ reset, minutes: minutesOf(ns), marks: json(ns, MARKS_FILE, 'null'), now: Date.now(), gaveUp });
  ns.write(RUNS_FILE, JSON.stringify(recordRun(json(ns, RUNS_FILE, '[]'), run, RUNS_KEPT)), 'w');
};

/** @param {NS} ns */
export const main = guarded('hand/destroy.js', async (ns) => {
  const reset = ns.getResetInfo();
  const lost = givesUp({ overrides: reset.bitNodeOptions.sourceFileOverrides, minutes: minutesOf(ns) }); // a rehearsal that takes too long is left through the BitFlume
  if (!lost && (!ns.serverExists(DAEMON) || ns.getHackingLevel() < ns.getServerRequiredHackingLevel(DAEMON) || !ns.hasRootAccess(DAEMON))) return;
  const planned = nextStop({ owned: reset.ownedSF, current: reset.currentNode, overrides: reset.bitNodeOptions.sourceFileOverrides, request: null });
  const next = Number(ns.args[0] ?? planned.node); // the page starts every BitNode with all Source-Files: no rehearsal from here
  const route = routes((host) => ns.scan(host))[DAEMON];
  const note = (text) => ns.write(OUT, `${JSON.stringify({ at: Date.now(), next, text })}\n`, 'a');
  if ((route === undefined && !lost) || !(await takePage(ns))) return note('no route or page busy');
  record(ns, reset, lost);
  note(lost ? 'giving the rehearsal up' : 'opening the back door');
  // The BitVerse page stops every script, this one too: the rest waits on the page.
  const callOff = later(ns, () => bitverseMove(page(), next, `run ${RESTART}`), END_TRIES);
  await typed(ns, lost ? `run ${FLUME} -q` : backdoorLine(route), () => false, DOOR_LOOKS);
  callOff();
  note('the back door did not open the BitVerse');
});
