// One-shot: finishes the BitNode as soon as the world daemon can be hacked and enters the next one
// of the plan in lib/bitnodes.js. Args: next BitNode (overrides the plan).
import { nextBitNode, recordRun } from '../lib/bitnodes.js';
import { guarded } from '../lib/guard.js';

const DAEMON = 'w0r1d_d43m0n';
const RESTART = 'main.js';
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game minutes in this BitNode, from main.js
const RUNS_FILE = 'data/runs.txt';
const MARKS_FILE = 'data/marks.txt'; // milestones of this BitNode, from main.js
const RUNS_KEPT = 30;

/** @param {NS} ns */
export const main = guarded('act/destroy.js', async (ns) => {
  if (!ns.serverExists(DAEMON)) return;
  const reset = ns.getResetInfo();
  const next = Number(ns.args[0] ?? nextBitNode(reset.ownedSF, reset.currentNode));
  if (ns.getHackingLevel() < ns.getServerRequiredHackingLevel(DAEMON)) return;
  const clock = JSON.parse(ns.read(NODE_CLOCK_FILE) || 'null');
  const run = { node: reset.currentNode, level: (reset.ownedSF.get(reset.currentNode) ?? 0) + 1, gameHours: (clock?.minutes ?? 0) / 60, realMinutes: (Date.now() - reset.lastNodeReset) / 60000, marks: JSON.parse(ns.read(MARKS_FILE) || 'null')?.[reset.lastNodeReset] ?? {} };
  ns.write(RUNS_FILE, JSON.stringify(recordRun(JSON.parse(ns.read(RUNS_FILE) || '[]'), run, RUNS_KEPT)), 'w');
  ns.singularity.destroyW0r1dD43m0n(next, RESTART);
});
