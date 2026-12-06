// Daemon: infiltrates companies and trades the loot for faction reputation (or sells it while no
// faction needs any). The minigames are solved from the state of the game's own infiltration object
// (see lib/infil.js); the pages are operated through the handlers of their buttons.
// The game draws its page at once on every change, and under time compression every millisecond of
// drawing is a lot of game time. So the keys of a stage are pressed before the game draws it, the
// drawings they cause are joined into one, and the page of the company is opened with the trade.
import { BOOST_KEY } from './lib/boost.js';
import { HANDS_FILE, byHand } from './lib/caps.js';
import { stepsFor } from './lib/hands.js';
import { carryOut, leave } from './lib/screen.js';
import { guarded } from './lib/guard.js';
import { OVERHEAD, chooseTarget, overheadAfter, solve, standing } from './lib/infil.js';
import { statusFile, statusText } from './lib/status.js';

const SPEED_FILE = 'speed.txt';
const FACTION_FILE = 'data/infil.txt'; // faction that gets the reputation, from act/work.js
const CAPS_FILE = 'data/caps.txt'; // what the BitNode offers (main.js)
const UI_FILE = 'data/ui.txt'; // set while another script needs the game's page (the casino)
const TRACE_FILE = 'data/infil-trace.txt'; // not empty: every run is appended to LOG_FILE, for measuring
const LOG_FILE = 'data/infil-log.txt';
const TRAVEL_MONEY = 1e6; // travelling costs 200k; below this the player stays where they are
const MAX_TURNS = 2000;
const PICK_TURNS = 50; // a faction that is not on the list never gets picked
const POLL_MS = 200; // game time
const IDLE_MS = 5000;
const MAX_POLLS = 3000; // ten game minutes for one infiltration
const KEY_EVENT = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };
const DOOR = 'Infiltrate Company';
const FAILURES = ['no entry', 'lost', 'timed out', 'no reward page'];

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

// React's own batching: what happens inside is drawn once at its end, not once per change.
// Without it (another build of the game) everything still works, only slower.
const batching = () => {
  const holder = {};
  globalThis.webpackChunkbitburner?.push([[Symbol('infil')], {}, (req) => { holder.req = req; }]);
  const made = Object.keys(holder.req?.m ?? {}).filter((key) => Function.prototype.toString.call(holder.req.m[key]).includes('unstable_batchedUpdates'));
  const found = made.map((key) => holder.req(key)).find((exported) => typeof exported?.unstable_batchedUpdates === 'function' && typeof exported?.render === 'function');
  return found ? found.unstable_batchedUpdates : (change) => change();
};

// The game's infiltration object: the component above the element was given it as `state`.
const modelAbove = (fiber) => (fiber == null ? null : fiber.memoizedProps?.state?.updateEvent ? fiber.memoizedProps.state : modelAbove(fiber.return));
const modelOf = (element) => modelAbove(element[keyOf(element, '__reactFiber$')]);

// True when the suite plays through the page only (no Singularity API, or a rehearsal of that).
const handy = (ns) => byHand(JSON.parse(ns.read(CAPS_FILE) || '{}'), ns.read(HANDS_FILE));

// The door of the target: the one the last run left open (see `infiltrated`), or its page is opened.
const doorOf = async (ns, target, parked) => {
  const sing = ns.singularity;
  const city = ns.getPlayer().city;
  const here = city === target.city;
  if (here && parked?.name === target.name && parked.door.isConnected) return parked.door;
  if (handy(ns)) return (await leave()) && (await carryOut(stepsFor('visit', [target.city, target.name], city))) === null ? shown(() => buttonWith(DOOR)) : null; // leave: a run cut off by a restart
  if (!here && !sing.travelToCity(target.city)) return null;
  return sing.goToLocation(target.name) ? shown(() => buttonWith(DOOR)) : null;
};

// Opens the intro page of an infiltration of the target; returns its start button or null.
const entered = async (ns, target, parked) => {
  const door = await doorOf(ns, target, parked);
  if (door === null) return null;
  propsOf(door).onClick({ isTrusted: true });
  return shown(() => buttonWith('Start'));
};

// Subscribes ahead of those who listen already: the game's page draws a stage only after the
// callback has seen it. This has to reorder the listeners of the game's object.
const subscribedFirst = (emitter, callback) => {
  const others = emitter.subscribers instanceof Set ? [...emitter.subscribers] : [];
  others.forEach((other) => emitter.subscribers.delete(other));
  const stop = emitter.subscribe(callback);
  others.forEach((other) => emitter.subscribers.add(other));
  return stop;
};

// Presses the keys of every stage as soon as the game announces it. Returns the function that ends this.
const solving = (model, batch) => {
  const lock = { busy: false }; // pressing a key announces the next state from inside the press
  return subscribedFirst(model.updateEvent, () => {
    if (lock.busy) return;
    lock.busy = true;
    const stage = model.stage;
    batch(() => solve(stage).keys.forEach((key) => {
      if (model.stage === stage) stage.onKey({ key, ...KEY_EVENT });
    }));
    lock.busy = false;
  });
};

// Starts the infiltration and plays it to its end; returns 'won', 'lost' or 'timed out'.
const played = async (ns, model, start, batch) => {
  const stop = solving(model, batch);
  propsOf(start).onClick();
  for (let polls = 0; polls < MAX_POLLS && standing(model) === 'running'; polls += 1) await ns.sleep(POLL_MS);
  stop();
  if (standing(model) === 'won') return 'won';
  const result = standing(model) === 'lost' ? 'lost' : 'timed out';
  model.cancel();
  return result;
};

// Trades the loot for reputation with the faction, or sells it; returns what the button offered.
// leave: gets the press of the button, to join it with what follows.
const cashedIn = async (faction, leave) => {
  const picked = () => page().querySelector('input.MuiSelect-nativeInput')?.value === faction;
  if ((await shown(() => buttonWith('Sell for'))) === null) return 'no reward page';
  if (faction !== '' && !picked()) {
    propsOf(page().querySelector('input.MuiSelect-nativeInput')).onChange({ target: { value: faction } });
    await shown(picked, PICK_TURNS);
  }
  const trade = buttonWith('Trade for');
  const tradable = faction !== '' && trade !== undefined && !trade.disabled && picked();
  const button = tradable ? trade : buttonWith('Sell for');
  if (button === undefined) return 'no reward page'; // another script took the page meanwhile (the casino)
  const offer = button.textContent.trim();
  leave(() => propsOf(button).onClick());
  await shown(() => buttonWith('Sell for') === undefined);
  return tradable ? `${offer} with ${faction}` : offer;
};

// One infiltration from the door to the reward; returns { outcome, seconds (game time),
// split (seconds of entering, playing, trading), parked (the door for the next run) }.
const infiltrated = async (ns, target, { batch, parked }) => {
  const began = Date.now();
  const spent = () => ((Date.now() - began) * speedOf(ns)) / 1000;
  const start = await entered(ns, target, parked);
  const model = start === null ? null : modelOf(start);
  if (model === null) return { outcome: 'no entry', seconds: spent(), split: [], parked: null };
  const boost = globalThis[BOOST_KEY];
  if (boost) boost.running = model; // its start is aged with the market until the loot is traded
  try {
    const entry = spent();
    const result = await played(ns, model, start, batch);
    const play = spent() - entry;
    if (result !== 'won') return { outcome: result, seconds: spent(), split: [entry, play], parked: null };
    // The game would draw the city after the trade; the page of the company replaces it in the same drawing.
    const onward = handy(ns) ? (press) => batch(() => [press()]) : (press) => batch(() => [press(), ns.singularity.goToLocation(target.name)]); // by hand the next run walks in from the city
    const outcome = await cashedIn(ns.read(FACTION_FILE), onward);
    const door = buttonWith(DOOR);
    return { outcome, seconds: spent(), split: [entry, play, spent() - entry - play], parked: door ? { name: target.name, door } : null };
  } finally {
    if (boost) boost.running = null;
  }
};

const statsOf = (skills) => skills.strength + skills.defense + skills.dexterity + skills.agility + skills.charisma;
const targetFor = (ns, player, overhead) => (ns.read(UI_FILE) !== '' ? null : chooseTarget({ stats: statsOf(player.skills), intelligence: player.skills.intelligence, city: player.city, canTravel: player.money >= TRAVEL_MONEY, overhead }));
const rowsOf = (target, state, faction) => [['target', target === null ? 'none' : `${target.name}, ${target.levels} floors`], ['every', target === null ? '-' : `${target.period} s`], ['runs', state.runs], ['lost', state.lost], ['last', state.last], ['for', faction || 'money']];

/** @param {NS} ns */
export const main = guarded('infil.js', async (ns) => {
  ns.disableLog('ALL');
  ns.atExit(() => {
    const boost = globalThis[BOOST_KEY];
    if (boost) boost.running = null;
  });
  const batch = batching();
  let state = { runs: 0, lost: 0, overhead: OVERHEAD, last: '-', parked: null };
  while (true) {
    const player = ns.getPlayer();
    const target = targetFor(ns, player, state.overhead);
    ns.write(statusFile('infil'), statusText(rowsOf(target, state, ns.read(FACTION_FILE)), Date.now()), 'w');
    if (target === null) {
      await ns.sleep(IDLE_MS);
      continue;
    }
    const { outcome, seconds, split, parked } = await infiltrated(ns, target, { batch, parked: state.parked });
    const won = !FAILURES.includes(outcome);
    if (ns.read(TRACE_FILE) !== '') ns.write(LOG_FILE, `${JSON.stringify({ at: Date.now(), speed: speedOf(ns), target: target.name, levels: target.levels, period: target.period, seconds, split, stats: statsOf(player.skills), outcome })}\n`, 'a');
    state = { runs: state.runs + (won ? 1 : 0), lost: state.lost + (won ? 0 : 1), overhead: won ? overheadAfter({ overhead: state.overhead, seconds, levels: target.levels }) : state.overhead, last: outcome, parked };
    await ns.sleep(Math.max(POLL_MS, (target.period - seconds) * 1000));
  }
});
