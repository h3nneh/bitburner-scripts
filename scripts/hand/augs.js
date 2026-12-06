// One-shot (no Singularity needed): buys augmentations on the factions' pages, spends the rest on
// NeuroFlux levels and the home computer, installs and has the terminal start the suite again (an
// install stops every script, and without the Singularity API nothing restarts by itself).
// Args: JSON [[faction, augmentation], ...], the script to start after the install, the faction to
// buy NeuroFlux levels from. Appends a line per call to data/hand-augs.txt.
import { stepsFor } from '../lib/hands.js';
import { carryOut, page, takePage, typeLater } from '../lib/screen.js';
import { guarded } from '../lib/guard.js';

const OUT = 'data/hand-augs.txt';
const NFG = 'NeuroFlux Governor';
const MOST = 60; // purchases of one kind at most

// What the page shows, for the log of a step that failed: headings and open dialogs.
const seen = () => [...page().querySelectorAll('#root h4, #root h6, .MuiModal-root p')].map((element) => element.textContent.trim().slice(0, 40)).slice(0, 14).join(' | ');

// Carries the steps out again and again until they fail; returns how often they worked and why it ended.
const repeated = async (steps) => {
  for (let count = 0; count < MOST; count += 1) {
    const wrong = await carryOut(steps());
    if (wrong !== null) return `${count}, then ${wrong}`;
  }
  return String(MOST);
};

/** @param {NS} ns */
export const main = guarded('hand/augs.js', async (ns) => {
  const wanted = JSON.parse(String(ns.args[0] ?? '[]'));
  const [restart, rest] = [String(ns.args[1] ?? 'main.js'), String(ns.args[2] ?? '')];
  const note = (more) => ns.write(OUT, `${JSON.stringify({ wanted: wanted.length, ...more })}\n`, 'a');
  if (!(await takePage(ns))) return note({ failed: 'page busy' });
  const failed = [];
  for (const [faction, augmentation] of wanted) {
    const wrong = await carryOut(stepsFor('buy', [faction, augmentation]));
    if (wrong !== null) failed.push(`${augmentation}: ${wrong}; page shows ${seen()}`);
  }
  const levels = rest === '' ? 'no faction' : await repeated(() => stepsFor('buy', [rest, NFG]));
  const ram = await repeated(() => stepsFor('ram', [], ns.getPlayer().city));
  const cores = await repeated(() => stepsFor('cores', [], ns.getPlayer().city));
  note({ bought: wanted.length - failed.length, failed, levels, ram, cores, install: 'starting' });
  typeLater(ns, `run ${restart}`);
  const wrong = await carryOut(stepsFor('install', []));
  note({ install: wrong }); // only reached when the install did not happen
});
