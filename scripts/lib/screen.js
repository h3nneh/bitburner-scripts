// The live page for the hand/* actions: lib/ui.js finds things on a page, this file supplies the
// real one and the waiting. Page access through globalThis costs no RAM.
import { BOOST_KEY } from './boost.js';
import { LOCK, onArrival } from './hands.js';
import { backdrop, buttonWith, cityLetter, enter, field, fill, linesAfter, menuItem, place, press, rowButton, submit, wayOut, write } from './ui.js';

const DRAW_MS = 20; // real time between two looks at the page
const POLL_MS = 200; // game time
const GRANT_POLLS = 3000; // ten game minutes for a running infiltration to end
const FREE_POLLS = 300; // a game minute for the side bar to come back
export const UI_FILE = 'data/ui.txt'; // tells infil.js to keep off the game's page

export const page = () => globalThis['doc' + 'ument'];

// Real time, whatever the game's speed: the page draws only after a moment.
export const pause = (ms = DRAW_MS) => new Promise((resolve) => (globalThis[BOOST_KEY]?.timeout ?? globalThis.setTimeout).call(globalThis, resolve, ms));

// Looks at the page until `found` returns something; that, or null after `looks` looks.
export const until = async (found, looks = 100) => {
  for (let i = 0; i < looks; i += 1) {
    const result = found();
    if (result !== null && result !== undefined && result !== false) return result;
    await pause();
  }
  return null;
};

const SHORT = 15; // looks for something that may not come (a confirmation that is switched off)
const TARGETS = {
  menu: ([name]) => menuItem(page(), name),
  row: ([name, label]) => rowButton(page(), name, label),
  button: ([start]) => buttonWith(page(), start),
  maybe: ([start]) => buttonWith(page(), start),
  either: (starts) => starts.map((start) => buttonWith(page(), start)).find((button) => button !== undefined),
  place: ([name]) => place(page(), name),
  city: ([name]) => cityLetter(page(), name),
  field: ([placeholder]) => field(page(), placeholder),
  dismiss: () => backdrop(page()),
};
const OPTIONAL = ['maybe', 'dismiss']; // steps for something that may not come

// Carries out one step (lib/hands.js): null when it worked (or was not needed), else what went wrong.
const done = async ([kind, ...what]) => {
  const target = await until(() => TARGETS[kind](what), OPTIONAL.includes(kind) ? SHORT : undefined);
  if (target === null) return OPTIONAL.includes(kind) ? null : 'not there';
  const pressed = kind === 'menu' ? (target.click(), true) : kind === 'field' ? write(target, what[1]) : press(target);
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

// Takes the page for this script and waits in game time until the side bar is back; false when
// another script has the page or the side bar does not come. While the infiltration bot plays a
// run, the script asks for the page and gets it when the run is over (or takes it when the bot does
// not answer: it is gone). The page is given back when the script ends.
export const takePage = async (ns) => {
  const move = onArrival(ns.read(UI_FILE));
  if (move === 'busy') return false;
  const held = { granted: move === 'take' };
  ns.write(UI_FILE, held.granted ? LOCK.hands : LOCK.wanted, 'w');
  ns.atExit(() => ns.write(UI_FILE, held.granted || ns.read(UI_FILE) !== LOCK.wanted ? LOCK.free : LOCK.infil, 'w'), 'page');
  for (let i = 0; i < GRANT_POLLS && ns.read(UI_FILE) !== LOCK.hands; i += 1) await ns.sleep(POLL_MS);
  ns.write(UI_FILE, LOCK.hands, 'w');
  held.granted = true;
  for (let i = 0; i < FREE_POLLS; i += 1) {
    if (menuItem(page(), 'Terminal') !== undefined) return true;
    await ns.sleep(POLL_MS);
  }
  return leave(); // nobody is playing what the page shows
};

// Leaves a page without a side bar that nobody looks after; true when the side bar is back.
export const leave = async () => {
  const out = wayOut(page());
  if (out !== undefined) press(out);
  return (await until(() => menuItem(page(), 'Terminal'))) !== null;
};

// Gives the page back before the script ends, e.g. to hand it to a script started next.
export const releasePage = (ns) => ns.write(UI_FILE, '', 'w');

const TYPED_MS = 1000; // game time between two looks at the terminal
const TYPED_LOOKS = 600; // ten game minutes, e.g. for a back door
// Types one line into the terminal and waits in game time until `finished(lines it printed)`; false
// when the terminal did not follow.
export const typed = async (ns, line, finished = (lines) => lines.length > 0, looks = TYPED_LOOKS) => {
  menuItem(page(), 'Terminal')?.click();
  if ((await until(() => fill(page(), line))) === null || (await until(() => submit(page(), line))) === null) return false;
  for (let i = 0; i < looks; i += 1) {
    if (finished(linesAfter(page(), line) ?? [])) return true;
    await ns.sleep(TYPED_MS);
  }
  return false;
};

const LATER_MS = 100; // real time
const LATER_TRIES = 600; // one real minute
const LATER_KEY = '__claudeLater'; // the one thing that waits on the page
// Calls `move` on the page again and again once the calling script has ended, until it returns true:
// an install or a new BitNode stops every script, but what waits on the page lives on. One such
// thing waits at a time. Returns a function that calls it off.
export const later = (ns, move, tries = LATER_TRIES) => {
  const again = globalThis[BOOST_KEY]?.timeout ?? globalThis.setTimeout;
  const state = { ended: false };
  globalThis[LATER_KEY] = state;
  ns.atExit(() => {
    state.ended = true;
  }, 'later');
  const look = (left) => {
    if (left <= 0 || globalThis[LATER_KEY] !== state) return;
    if (state.ended && move()) return;
    again.call(globalThis, () => look(left - 1), LATER_MS);
  };
  again.call(globalThis, () => look(tries), LATER_MS);
  return () => {
    globalThis[LATER_KEY] = null;
  };
};
// Enters `command` on the terminal once the calling script has ended, e.g. `run boot.js` after an install.
export const typeLater = (ns, command) => later(ns, () => enter(page(), command));
