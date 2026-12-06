// One-shot: finishes the BitNode as soon as the world daemon can be hacked and enters the next one
// of the plan in lib/bitnodes.js. Args: next BitNode (overrides the plan). data/rehearse.txt asks
// for rehearsals instead: { node, sf: { n: level } } (or a list of them, played in turn) plays that
// BitNode next with only those Source-File levels active ({} = as a first game).
import { finishedRun, nextStop, recordRun, rehearsals } from '../lib/bitnodes.js';
import { guarded } from '../lib/guard.js';

const DAEMON = 'w0r1d_d43m0n';
const RESTART = 'main.js';
const SMALL_START = 'boot.js'; // fits into the home computer of a first game
const FLUME = 'b1t_flum3.exe'; // the way out of a rehearsal that got stuck: stays on home through every reset
const FLUME_MS = 200; // game time between two looks at the writing
const FLUME_LOOKS = 300; // a game minute: without the program the BitNode ends as planned, the rehearsal waits
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game minutes in this BitNode, from main.js
const RUNS_FILE = 'data/runs.txt';
const MARKS_FILE = 'data/marks.txt'; // milestones of this BitNode, from main.js
const REHEARSE_FILE = 'data/rehearse.txt';
const RUNS_KEPT = 30;

const json = (ns, file, empty) => JSON.parse(ns.read(file) || empty);

// True once the program is on home; it can only be written while a Source-File is active. Other
// scripts give the player work in between, so the writing is taken up again at every look.
const flumeReady = async (ns) => {
  for (let i = 0; i < FLUME_LOOKS && !ns.fileExists(FLUME, 'home'); i += 1) {
    if (ns.singularity.getCurrentWork()?.programName !== FLUME) ns.singularity.createProgram(FLUME, false);
    await ns.sleep(FLUME_MS);
  }
  return ns.fileExists(FLUME, 'home');
};

/** @param {NS} ns */
export const main = guarded('act/destroy.js', async (ns) => {
  if (!ns.serverExists(DAEMON) || ns.getHackingLevel() < ns.getServerRequiredHackingLevel(DAEMON)) return;
  const reset = ns.getResetInfo();
  const [request = null, ...later] = ns.args.length > 0 ? [] : rehearsals(ns.read(REHEARSE_FILE));
  const planned = nextStop({ owned: reset.ownedSF, current: reset.currentNode, overrides: reset.bitNodeOptions.sourceFileOverrides, request });
  const asked = ns.args.length > 0 ? { ...planned, node: Number(ns.args[0]) } : planned;
  // No rehearsal without the way out of it: then the BitNode ends as the plan says and the request stays.
  const stop = asked.rehearsal === null || (await flumeReady(ns)) ? asked : nextStop({ owned: reset.ownedSF, current: reset.currentNode, overrides: reset.bitNodeOptions.sourceFileOverrides, request: null });
  const run = finishedRun({ reset, minutes: json(ns, NODE_CLOCK_FILE, 'null')?.minutes ?? 0, marks: json(ns, MARKS_FILE, 'null'), now: Date.now() });
  ns.write(RUNS_FILE, JSON.stringify(recordRun(json(ns, RUNS_FILE, '[]'), run, RUNS_KEPT)), 'w');
  if (stop.rehearsal === null) return ns.singularity.destroyW0r1dD43m0n(stop.node, RESTART);
  ns.write(REHEARSE_FILE, JSON.stringify(later), 'w');
  return ns.singularity.destroyW0r1dD43m0n(stop.node, SMALL_START, { sourceFileOverrides: stop.overrides, intelligenceOverride: stop.intelligence ?? undefined });
});
