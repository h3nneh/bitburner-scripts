// One-shot (no Singularity needed): does one action on the game's page the way a player would click
// it, e.g. `run hand/do.js travel Aevum` or `run hand/do.js buy NiteSec "Neural-Retention Enhancement"`.
// The actions and their steps are in lib/hands.js. Writes data/hand.txt: { action, args, ok } or
// { ..., failed: the step that did not work }.
import { stepsFor } from '../lib/hands.js';
import { buttonWith, cityLetter, menuItem, place, press, rowButton } from '../lib/ui.js';
import { page, pause, takePage, until } from '../lib/screen.js';
import { guarded } from '../lib/guard.js';

const OUT = 'data/hand.txt';
const SHORT = 15; // looks for something that may not come (a confirmation that is switched off)

const TARGETS = {
  menu: ([name]) => menuItem(page(), name),
  row: ([name, label]) => rowButton(page(), name, label),
  button: ([start]) => buttonWith(page(), start),
  maybe: ([start]) => buttonWith(page(), start),
  place: ([name]) => place(page(), name),
  city: ([name]) => cityLetter(page(), name),
};

// Carries out one step: null when it worked (or was not needed), else what went wrong.
const done = async ([kind, ...what]) => {
  const target = await until(() => TARGETS[kind](what), kind === 'maybe' ? SHORT : undefined);
  if (target === null) return kind === 'maybe' ? null : 'not there';
  const pressed = kind === 'menu' ? (target.click(), true) : press(target);
  await pause();
  return pressed ? null : 'disabled';
};

// The first step that fails, as text with the reason, or null when all worked.
export const carryOut = async (steps) => {
  for (const step of steps) {
    const wrong = await done(step);
    if (wrong !== null) return `${step.join(' ')} (${wrong})`;
  }
  return null;
};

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
