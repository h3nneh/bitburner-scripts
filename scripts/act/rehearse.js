// One-shot: starts the next rehearsal of data/rehearse.txt at once, where none is running: the
// BitNode the suite came back to after the last one is given up for it (the game's BitFlume keeps
// every Source-File). A request is { node, sf: { n: level } }: that BitNode with only those
// Source-File levels active; see lib/bitnodes.js. act/destroy.js does the same at a BitNode's end.
import { rehearsalOptions, rehearsals } from '../lib/bitnodes.js';
import { guarded } from '../lib/guard.js';

const REHEARSE_FILE = 'data/rehearse.txt';
const START = 'boot.js'; // fits into the home computer of a first game
const FLUME = 'b1t_flum3.exe'; // the way out of a rehearsal that got stuck: stays on home through every reset

/** @param {NS} ns */
export const main = guarded('act/rehearse.js', async (ns) => {
  const [request, ...later] = rehearsals(ns.read(REHEARSE_FILE));
  const reset = ns.getResetInfo();
  if (request === undefined || reset.bitNodeOptions.sourceFileOverrides.size > 0) return;
  if (!ns.fileExists(FLUME, 'home')) return void ns.singularity.createProgram(FLUME, false);
  const { overrides, intelligence } = rehearsalOptions(reset.ownedSF, request.sf);
  ns.write(REHEARSE_FILE, JSON.stringify(later), 'w');
  ns.singularity.b1tflum3(request.node, START, { sourceFileOverrides: overrides, intelligenceOverride: intelligence ?? undefined });
});
