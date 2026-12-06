// One-shot: starts the next rehearsal of data/rehearse.txt at once, where none is running: the
// BitNode the suite came back to after the last one is given up for it (the game's BitFlume keeps
// every Source-File). A request is { node, sf: { n: level } }: that BitNode with only those
// Source-File levels active; see lib/bitnodes.js. act/destroy.js does the same at a BitNode's end.
// A rehearsal that takes too long (givesUp) is logged as given up and left the same way.
import { ENDLESS, finishedRun, givesUp, recordRun, rehearsalOptions, rehearsals } from '../lib/bitnodes.js';
import { guarded } from '../lib/guard.js';

const REHEARSE_FILE = 'data/rehearse.txt';
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game minutes in this BitNode, from main.js
const RUNS_FILE = 'data/runs.txt';
const MARKS_FILE = 'data/marks.txt';
const RUNS_KEPT = 30;
const START = 'boot.js'; // fits into the home computer of a first game
const FLUME = 'b1t_flum3.exe'; // the way out of a rehearsal that got stuck: stays on home through every reset

const json = (ns, file, empty) => JSON.parse(ns.read(file) || empty);

// Leaves a rehearsal that takes too long: logs it as given up and returns to the endless BitNode.
const leave = (ns, reset, minutes) => {
  const run = finishedRun({ reset, minutes, marks: json(ns, MARKS_FILE, 'null'), now: Date.now(), gaveUp: true });
  ns.write(RUNS_FILE, JSON.stringify(recordRun(json(ns, RUNS_FILE, '[]'), run, RUNS_KEPT)), 'w');
  ns.singularity.b1tflum3(ENDLESS, START);
};

/** @param {NS} ns */
export const main = guarded('act/rehearse.js', async (ns) => {
  const reset = ns.getResetInfo();
  const overrides = reset.bitNodeOptions.sourceFileOverrides;
  const minutes = json(ns, NODE_CLOCK_FILE, 'null')?.minutes ?? 0;
  if (givesUp({ overrides, minutes })) return leave(ns, reset, minutes);
  const [request, ...later] = rehearsals(ns.read(REHEARSE_FILE));
  if (request === undefined || overrides.size > 0) return;
  if (!ns.fileExists(FLUME, 'home')) return void ns.singularity.createProgram(FLUME, false);
  const options = rehearsalOptions(reset.ownedSF, request.sf);
  ns.write(REHEARSE_FILE, JSON.stringify(later), 'w');
  ns.singularity.b1tflum3(request.node, START, { sourceFileOverrides: options.overrides, intelligenceOverride: options.intelligence ?? undefined });
});
