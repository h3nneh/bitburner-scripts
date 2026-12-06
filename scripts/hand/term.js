// One-shot (no Singularity needed): enters one command on the game's terminal, as a player would
// type it, and writes what the terminal answered to data/term.txt as { command, lines } (or
// { command, failed }). Args: the command, e.g. `run hand/term.js "buy -l"`.
import { fill, linesAfter, menuItem, submit } from '../lib/ui.js';
import { page, takePage, until } from '../lib/screen.js';
import { guarded } from '../lib/guard.js';

const OUT = 'data/term.txt';
const SETTLE_MS = 200; // game time the terminal gets to print its answer

// Shows the terminal and enters the command: { lines } it printed, or { failed: the step }.
export const command = async (ns, text) => {
  if (!(await takePage(ns))) return { failed: 'page busy' };
  menuItem(page(), 'Terminal').click();
  if ((await until(() => fill(page(), text))) === null) return { failed: 'no terminal' };
  if ((await until(() => submit(page(), text))) === null) return { failed: 'no input' };
  await ns.sleep(SETTLE_MS);
  const lines = await until(() => linesAfter(page(), text));
  return lines === null ? { failed: 'no answer' } : { lines };
};

/** @param {NS} ns */
export const main = guarded('hand/term.js', async (ns) => {
  const text = ns.args.join(' ');
  ns.write(OUT, JSON.stringify({ command: text, ...(await command(ns, text)) }), 'w');
});
