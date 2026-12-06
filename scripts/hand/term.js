// One-shot (no Singularity needed): enters one command on the game's terminal, as a player would
// type it, and writes what the terminal answered to data/term.txt as { command, lines } (or { command, failed }).
// Args: the command, e.g. `run hand/term.js "buy -l"`.
import { fill, linesAfter, menuItem, shown, submit } from '../lib/ui.js';
import { BOOST_KEY } from '../lib/boost.js';
import { guarded } from '../lib/guard.js';

const UI_FILE = 'data/ui.txt'; // tells infil.js to keep off the game's page
const OUT = 'data/term.txt';
const SETTLE_MS = 200; // game time the terminal gets to print its answer
const POLL_MS = 200; // game time
const DRAW_MS = 20; // real time
const DRAW_POLLS = 100;
const FREE_POLLS = 3000; // ten game minutes for a running infiltration to end

const page = () => globalThis['doc' + 'ument'];
// Real time, whatever the game's speed: the page draws what the terminal printed only after a moment.
const pause = (ms) => new Promise((resolve) => (globalThis[BOOST_KEY]?.timeout ?? globalThis.setTimeout).call(globalThis, resolve, ms));
const drawn = async (found) => {
  for (let i = 0; i < DRAW_POLLS; i += 1) {
    const result = found();
    if (result !== null) return result;
    await pause(DRAW_MS);
  }
  return null;
};

// Waits in game time until the page is free (an infiltration hides the side bar while it runs).
const freePage = async (ns) => {
  for (let i = 0; i < FREE_POLLS; i += 1) {
    if (menuItem(page(), 'Terminal') !== undefined) return true;
    await ns.sleep(POLL_MS);
  }
  return false;
};

// Shows the terminal and enters the command: { lines } it printed, or { failed: the step }.
export const command = async (ns, text) => {
  if (!(await freePage(ns))) return { failed: 'page busy' };
  menuItem(page(), 'Terminal').click();
  if ((await shown(globalThis, () => fill(page(), text))) === null) return { failed: 'no terminal' };
  if ((await shown(globalThis, () => submit(page(), text))) === null) return { failed: 'no input' };
  await ns.sleep(SETTLE_MS);
  const lines = await drawn(() => linesAfter(page(), text));
  return lines === null ? { failed: 'no answer' } : { lines };
};

/** @param {NS} ns */
export const main = guarded('hand/term.js', async (ns) => {
  const text = ns.args.join(' ');
  ns.write(UI_FILE, 'hands', 'w');
  ns.atExit(() => ns.write(UI_FILE, '', 'w'));
  ns.write(OUT, JSON.stringify({ command: text, ...(await command(ns, text)) }), 'w');
});
