// One-shot (exploit): wins the casino's limit of ten billion at roulette right after a reset, when
// that money still matters. The wheel is predictable (see lib/casino.js); the table is operated through
// the handlers of its buttons, because the game ignores scripted clicks. Args: 'force' plays regardless.
import { HOUSE_LIMIT, afterSpin, candidates, nextNumber, stake, worthPlaying } from '../lib/casino.js';
import { BOOST_KEY } from '../lib/boost.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const CITY = 'Aevum';
const CASINO = 'Iker Molina Casino';
const SPIN_MS = 1700; // the wheel turns for 1.6 s of game time
const FRAME_MS = 8; // real time; the wheel itself turns for 16 real ms at x100
const RENDER_FRAMES = 3; // the page needs real time to draw, however fast the game time runs
const MAX_POLLS = 200;
const MAX_SPINS = 120;
const SEED_SLACK_MS = 2;
const LAST_NUMBER = '36'; // a button only the roulette table has
const UI_FILE = 'data/ui.txt'; // tells infil.js to keep off the game's page
const UI_WAIT_MS = 1000; // game time for infil.js to notice
const SHORT = -1; // answer of a spin that was not played for lack of money
const TABLES = 3; // how often a fresh table is tried when the wheel cannot be identified

const page = () => globalThis['doc' + 'ument'];
// One drawn frame, or FRAME_MS of real time when the browser draws none (hidden tab, locked screen):
// the game changes its page at once, a frame only gives it time to finish.
const realTimeout = (done, ms) => (globalThis[BOOST_KEY]?.timeout ?? globalThis.setTimeout).call(globalThis, done, ms);
const frame = () =>
  new Promise((resolve) => {
    globalThis.requestAnimationFrame(() => resolve());
    realTimeout(() => resolve(), FRAME_MS);
  });
const drawn = async (frames = RENDER_FRAMES) => {
  for (let i = 0; i < frames; i += 1) await frame();
};
const propsOf = (element) => element[Object.keys(element).find((key) => key.startsWith('__reactProps$'))];
const buttonWith = (text) => [...page().querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const card = (ns, rows) => ns.write(statusFile('casino'), statusText(rows, Date.now()), 'w');
const winnings = (ns) => ns.getMoneySources().sinceInstall.casino;

// The parts of the roulette table: number buttons, bet input, shown number and result line.
const table = () => {
  const grid = [...page().querySelectorAll('table')].find((t) => [...t.querySelectorAll('button')].some((b) => b.textContent.trim() === LAST_NUMBER));
  const root = grid?.parentElement;
  const lines = root === undefined ? [] : [...root.children].filter((child) => child.tagName === 'H4');
  return lines.length < 2 ? null : { root, shown: lines.at(-2), result: lines.at(-1), input: root.querySelector('input') }; // the page title is a heading too
};

const opened = async () => {
  buttonWith('Stop playing')?.click();
  await drawn();
  const before = Date.now();
  buttonWith('Play roulette')?.click();
  const after = Date.now();
  await drawn();
  return table() === null ? null : candidates(before - SEED_SLACK_MS, after + SEED_SLACK_MS);
};

// Bets `amount` on `number` and returns the number that came up, SHORT when the money was gone, or
// null when the table did not answer.
const spin = async (ns, number, amount) => {
  const view = table();
  if (view === null) return null;
  propsOf(view.input).onChange({ target: { value: String(amount) } });
  await drawn();
  if (ns.getServerMoneyAvailable('home') < amount) return SHORT; // spent by another script meanwhile: the game would answer with a dialog
  propsOf(buttonWith(String(number))).onClick({ isTrusted: true });
  await drawn();
  await ns.sleep(SPIN_MS);
  for (let polls = 0; polls < MAX_POLLS && !/^(won|lost)/.test(table()?.result.textContent ?? ''); polls += 1) await frame();
  const text = table()?.shown.textContent ?? '';
  return /^(won|lost)/.test(table()?.result.textContent ?? '') ? parseInt(text, 10) : null;
};

// Plays one table until the limit is reached or the wheel is lost; returns the spins played.
const play = async (ns, wheels, spins = 0) => {
  if (wheels.length === 0 || spins >= MAX_SPINS || winnings(ns) >= HOUSE_LIMIT) return spins;
  const number = nextNumber(wheels[0]);
  const sure = wheels.every((state) => nextNumber(state) === number);
  const shown = await spin(ns, number, stake({ money: ns.getServerMoneyAvailable('home'), sure }));
  if (shown === null) return spins;
  if (shown === SHORT) return play(ns, wheels, spins + 1);
  return play(ns, wheels.map((state) => afterSpin(state, number, shown)).filter((state) => state !== null), spins + 1);
};

/** @param {NS} ns */
export const main = guarded('act/casino.js', async (ns) => {
  const sing = ns.singularity;
  const player = ns.getPlayer();
  const before = winnings(ns);
  if (ns.args[0] !== 'force' && !worthPlaying({ won: before, money: player.money, inCity: player.city === CITY })) {
    return card(ns, [['state', before >= HOUSE_LIMIT ? 'limit reached' : 'not needed'], ['won since install', ns.format.number(before)]]);
  }
  ns.write(UI_FILE, 'casino', 'w');
  ns.atExit(() => ns.write(UI_FILE, '', 'w'));
  await ns.sleep(UI_WAIT_MS);
  if (player.city !== CITY && !sing.travelToCity(CITY)) return card(ns, [['state', `cannot travel to ${CITY}`]]);
  if (!sing.goToLocation(CASINO)) return card(ns, [['state', `cannot enter ${CASINO}`]]);
  await drawn();
  let spins = 0;
  for (let tables = 0; tables < TABLES && winnings(ns) < HOUSE_LIMIT; tables += 1) {
    const wheels = await opened();
    if (wheels === null) break;
    spins += await play(ns, wheels);
  }
  [...page().querySelectorAll('.MuiListItemButton-root')].find((item) => item.textContent.trim() === 'Terminal')?.click();
  card(ns, [['state', winnings(ns) >= HOUSE_LIMIT ? 'limit reached' : 'stopped early'], ['won since install', ns.format.number(winnings(ns))], ['spins', spins]]);
});
