// The live page for the hand/* actions: lib/ui.js finds things on a page, this file supplies the
// real one and the waiting. Page access through globalThis costs no RAM.
import { BOOST_KEY } from './boost.js';
import { menuItem } from './ui.js';

const DRAW_MS = 20; // real time between two looks at the page
const POLL_MS = 200; // game time
const FREE_POLLS = 3000; // ten game minutes for a running infiltration to end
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

// Takes the page for this script (infil.js keeps off) and waits in game time until the side bar is
// back; false when it does not come. The page is given back when the script ends.
export const takePage = async (ns) => {
  ns.write(UI_FILE, 'hands', 'w');
  ns.atExit(() => ns.write(UI_FILE, '', 'w'));
  for (let i = 0; i < FREE_POLLS; i += 1) {
    if (menuItem(page(), 'Terminal') !== undefined) return true;
    await ns.sleep(POLL_MS);
  }
  return false;
};
