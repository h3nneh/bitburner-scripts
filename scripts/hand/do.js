// One-shot (no Singularity needed): does one action on the game's page the way a player would click
// it, e.g. `run hand/do.js travel Aevum` or `run hand/do.js buy NiteSec "Neural-Retention Enhancement"`.
// The actions and their steps are in lib/hands.js. Writes data/hand.txt: { action, args, ok } or
// { ..., failed: the step that did not work }.
import { stepsFor } from '../lib/hands.js';
import { menuItem } from '../lib/ui.js';
import { carryOut, page, takePage } from '../lib/screen.js';
import { guarded } from '../lib/guard.js';

const OUT = 'data/hand.txt';

/** @param {NS} ns */
export const main = guarded('hand/do.js', async (ns) => {
  const [action, ...args] = ns.args.map(String);
  const steps = stepsFor(action, args, ns.getPlayer().city);
  const report = (more) => ns.write(OUT, JSON.stringify({ action, args, ...more }), 'w');
  if (steps === null) return report({ ok: false, failed: 'no such action' });
  if (!(await takePage(ns))) return report({ ok: false, failed: 'page busy' });
  const failed = await carryOut(steps);
  menuItem(page(), 'Terminal')?.click();
  report(failed === null ? { ok: true } : { ok: false, failed });
});
