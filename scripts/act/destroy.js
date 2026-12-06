// One-shot: finishes the BitNode as soon as the world daemon can be hacked and enters the next one
// of the plan in lib/bitnodes.js. Args: next BitNode (overrides the plan). data/rehearse.txt asks
// for a rehearsal instead: { node, sf: { n: level } } plays that BitNode next with only those
// Source-File levels active ({} = as a first game), and afterwards the plan goes on.
import { finishedRun, nextStop, recordRun } from '../lib/bitnodes.js';
import { guarded } from '../lib/guard.js';

const DAEMON = 'w0r1d_d43m0n';
const RESTART = 'main.js';
const SMALL_START = 'boot.js'; // fits into the home computer of a first game
const FLUME = 'b1tflum3.exe'; // the way out of a rehearsal that got stuck: stays on home through every reset
const FLUME_WAIT = 60; // game seconds to write it
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game minutes in this BitNode, from main.js
const RUNS_FILE = 'data/runs.txt';
const MARKS_FILE = 'data/marks.txt'; // milestones of this BitNode, from main.js
const REHEARSE_FILE = 'data/rehearse.txt';
const RUNS_KEPT = 30;

const json = (ns, file, empty) => JSON.parse(ns.read(file) || empty);

// True once the program is on home; it can only be written while a Source-File is active.
const flumeReady = async (ns) => {
  if (!ns.fileExists(FLUME, 'home')) ns.singularity.createProgram(FLUME, false);
  for (let i = 0; i < FLUME_WAIT && !ns.fileExists(FLUME, 'home'); i += 1) await ns.sleep(1000);
  return ns.fileExists(FLUME, 'home');
};

/** @param {NS} ns */
export const main = guarded('act/destroy.js', async (ns) => {
  if (!ns.serverExists(DAEMON) || ns.getHackingLevel() < ns.getServerRequiredHackingLevel(DAEMON)) return;
  const reset = ns.getResetInfo();
  const request = ns.args.length > 0 ? null : json(ns, REHEARSE_FILE, 'null');
  const planned = nextStop({ owned: reset.ownedSF, current: reset.currentNode, overrides: reset.bitNodeOptions.sourceFileOverrides, request });
  const stop = ns.args.length > 0 ? { ...planned, node: Number(ns.args[0]) } : planned;
  if (stop.rehearsal !== null && !(await flumeReady(ns))) return;
  const run = finishedRun({ reset, minutes: json(ns, NODE_CLOCK_FILE, 'null')?.minutes ?? 0, marks: json(ns, MARKS_FILE, 'null'), now: Date.now() });
  ns.write(RUNS_FILE, JSON.stringify(recordRun(json(ns, RUNS_FILE, '[]'), run, RUNS_KEPT)), 'w');
  if (stop.rehearsal === null) return ns.singularity.destroyW0r1dD43m0n(stop.node, RESTART);
  ns.write(REHEARSE_FILE, '', 'w');
  return ns.singularity.destroyW0r1dD43m0n(stop.node, SMALL_START, { sourceFileOverrides: stop.overrides, intelligenceOverride: stop.intelligence ?? undefined });
});
