// Daemon: infiltrates companies and trades the loot for faction reputation (or sells it while no
// faction needs any). The minigames are solved from the state of the game's own infiltration object
// (see lib/infil.js); the pages are operated through the handlers of their buttons.
import { BOOST_KEY } from './lib/boost.js';
import { chooseTarget, solve, standing } from './lib/infil.js';
import { statusFile, statusText } from './lib/status.js';

const SPEED_FILE = 'speed.txt';
const FACTION_FILE = 'data/infil.txt'; // faction that gets the reputation, from act/work.js
const UI_FILE = 'data/ui.txt'; // set while another script needs the game's page (the casino)
const TRAVEL_MONEY = 1e6; // travelling costs 200k; below this the player stays where they are
const MAX_TURNS = 2000;
const PICK_TURNS = 50; // a faction that is not on the list never gets picked
const POLL_MS = 200; // game time
const IDLE_MS = 5000;
const MAX_POLLS = 3000; // ten game minutes for one infiltration
const KEY_EVENT = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };
const TRACE_FILE = 'data/infil-trace.txt'; // not empty: every run is appended to LOG_FILE (measuring)
const LOG_FILE = 'data/infil-log.txt';
const T = { marks: [], stages: [] }; // TRACE
const mark = (name) => T.marks.push([name, globalThis.performance.now()]); // TRACE

const page = () => globalThis['doc' + 'ument'];
// One turn of the browser's task queue: the page draws in such turns, however fast the game time runs.
const turn = () =>
  new Promise((resolve) => {
    const channel = new globalThis.MessageChannel();
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(0);
  });
// Waits until the page shows what `found` looks for; returns it, or null after too many turns.
const shown = async (found, turns = MAX_TURNS) => {
  for (let i = 0; i < turns; i += 1) {
    const result = found();
    if (result !== undefined && result !== null && result !== false) return result;
    await turn();
  }
  return null;
};
const keyOf = (element, prefix) => Object.keys(element).find((key) => key.startsWith(prefix));
const propsOf = (element) => element[keyOf(element, '__reactProps$')];
const buttonWith = (start) => [...page().querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(start));
const speedOf = (ns) => Math.max(1, Number(ns.read(SPEED_FILE)) || 1);

// The game's infiltration object: the component above the element was given it as `state`.
const modelAbove = (fiber) => (fiber == null ? null : fiber.memoizedProps?.state?.updateEvent ? fiber.memoizedProps.state : modelAbove(fiber.return));
const modelOf = (element) => modelAbove(element[keyOf(element, '__reactFiber$')]);

// Opens the intro page of an infiltration of the target; returns its start button or null.
const entered = async (ns, target) => {
  const sing = ns.singularity;
  if (ns.getPlayer().city !== target.city && !sing.travelToCity(target.city)) return null;
  mark('travelled');
  if (!sing.goToLocation(target.name)) return null;
  mark('went');
  const door = await shown(() => buttonWith('Infiltrate Company'));
  if (door === null) return null;
  mark('door');
  propsOf(door).onClick({ isTrusted: true });
  return shown(() => buttonWith('Start'));
};

// Presses the keys of every stage as soon as the game announces it. Returns the function that ends this.
const solving = (model) => {
  const lock = { busy: false }; // pressing a key announces the next state from inside the press
  return model.updateEvent.subscribe(() => {
    if (lock.busy) return;
    lock.busy = true;
    const stage = model.stage;
    if (T.last !== stage) { T.last = stage; T.stages.push([solve(stage).kind, globalThis.performance.now()]); }
    solve(stage).keys.forEach((key) => {
      if (model.stage === stage) stage.onKey({ key, ...KEY_EVENT });
    });
    lock.busy = false;
  });
};

// Trades the loot for reputation with the faction, or sells it; returns what the button offered.
const cashedIn = async (faction) => {
  const picked = () => page().querySelector('input.MuiSelect-nativeInput')?.value === faction;
  if ((await shown(() => buttonWith('Sell for'))) === null) return 'no reward page';
  mark('page');
  if (faction !== '' && !picked()) {
    propsOf(page().querySelector('input.MuiSelect-nativeInput')).onChange({ target: { value: faction } });
    await shown(picked, PICK_TURNS);
  }
  mark('picked');
  const trade = buttonWith('Trade for');
  const tradable = faction !== '' && trade !== undefined && !trade.disabled && picked();
  const button = tradable ? trade : buttonWith('Sell for');
  const offer = button.textContent.trim();
  button.click();
  mark('clicked');
  await shown(() => buttonWith('Sell for') === undefined);
  mark('gone');
  return tradable ? `${offer} with ${faction}` : offer;
};

// One infiltration from the door to the reward; returns { outcome, seconds (game time) }.
const infiltrated = async (ns, target) => {
  const began = Date.now();
  T.marks = []; T.stages = []; T.last = null; mark('begin');
  const market = globalThis[BOOST_KEY]?.markets?.[0];
  T.market = market ? { floors: market.floors, last: market.lastChangeTimestamp } : null;
  const spent = () => ((Date.now() - began) * speedOf(ns)) / 1000;
  const start = await entered(ns, target);
  const model = start === null ? null : modelOf(start);
  mark('intro');
  if (model === null) return { outcome: 'no entry', seconds: spent() };
  const boost = globalThis[BOOST_KEY];
  const stop = solving(model);
  if (boost) boost.running = model;
  propsOf(start).onClick();
  T.started = model.gameStartTimestamp; T.lastAt = market?.lastChangeTimestamp;
  mark('started');
  for (let polls = 0; polls < MAX_POLLS && standing(model) === 'running'; polls += 1) await ns.sleep(POLL_MS);
  stop();
  mark('ended');
  T.startedEnd = model.gameStartTimestamp; T.lastEnd = market?.lastChangeTimestamp;
  if (boost) boost.running = null;
  if (standing(model) !== 'won') {
    model.cancel();
    return { outcome: standing(model) === 'lost' ? 'lost' : 'timed out', seconds: spent() };
  }
  return { outcome: await cashedIn(ns.read(FACTION_FILE)), seconds: spent() };
};

const statsOf = (skills) => skills.strength + skills.defense + skills.dexterity + skills.agility + skills.charisma;

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  ns.atExit(() => {
    const boost = globalThis[BOOST_KEY];
    if (boost) boost.running = null;
  });
  let state = { runs: 0, lost: 0, overhead: 10, last: '-' };
  while (true) {
    const player = ns.getPlayer();
    const target = ns.read(UI_FILE) !== '' ? null : chooseTarget({ stats: statsOf(player.skills), intelligence: player.skills.intelligence, city: player.city, canTravel: player.money >= TRAVEL_MONEY, overhead: state.overhead });
    const rows = [['target', target === null ? 'none' : `${target.name}, ${target.levels} floors`], ['every', target === null ? '-' : `${target.period} s`], ['runs', state.runs], ['lost', state.lost], ['last', state.last], ['for', ns.read(FACTION_FILE) || 'money']];
    ns.write(statusFile('infil'), statusText(rows, Date.now()), 'w');
    if (target === null) {
      await ns.sleep(IDLE_MS);
      continue;
    }
    const { outcome, seconds } = await infiltrated(ns, target);
    mark('done');
    if (ns.read(TRACE_FILE) !== '') ns.write(LOG_FILE, `${JSON.stringify({ at: Date.now(), speed: speedOf(ns), target: target.name, levels: target.levels, period: target.period, overhead: state.overhead, outcome, seconds, stats: statsOf(player.skills), int: player.skills.intelligence, city: player.city, market: T.market, started: T.started, lastAt: T.lastAt, startedEnd: T.startedEnd, lastEnd: T.lastEnd, marks: T.marks.map(([n, t]) => [n, Math.round((t - T.marks[0][1]) * 100) / 100]), stages: T.stages.map(([k, t]) => [k, Math.round((t - T.marks[0][1]) * 100) / 100]) })}\n`, 'a');
    const won = !['no entry', 'lost', 'timed out', 'no reward page'].includes(outcome);
    state = { runs: state.runs + (won ? 1 : 0), lost: state.lost + (won ? 0 : 1), overhead: won ? Math.max(0, seconds - target.levels * 1.7) : state.overhead, last: outcome };
    await ns.sleep(Math.max(POLL_MS, (target.period - seconds) * 1000));
  }
}
