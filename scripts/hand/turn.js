// One-shot (no Singularity needed): what the act/* actions do through the Singularity API, done on
// the game's page in one visit: Tor router, programs and home RAM, back doors, joining factions,
// faction work, the faction the infiltrations pay into, buying and installing augmentations. The
// pages are read only when something changed or every READ_EVERY game minutes: each visit keeps the
// infiltrations waiting. Decisions are the planners' of lib/ (handplan.js, handaugs.js).
// Args: 'dry' reads and decides only and writes the decision to data/hand-turn.txt.
import { STAT_WEIGHTS, gameClock, stocksClear } from '../lib/augs.js';
import { FAVOR_TO_DONATE, installPlan } from '../lib/handaugs.js';
import { cityFactionsWanted, due, gift, offersFrom, ownedFrom, playerTask, repNeeds } from '../lib/handplan.js';
import { free, stepsFor } from '../lib/hands.js';
import { PROGRAMS, PROGRAM_PRICES, cityToVisit, homeRamCost, invitesToAccept, nextPurchase, worthIt } from '../lib/progress.js';
import { augList, factionList } from '../lib/reads.js';
import { UI_FILE, carryOut, page, releasePage, takePage, typed } from '../lib/screen.js';
import { statusFile, statusText } from '../lib/status.js';
import { menuItem } from '../lib/ui.js';
import { chooseByWorth, chooseFaction } from '../lib/work.js';
import { guarded } from '../lib/guard.js';
import { doorsToOpen, openDoors } from './backdoor.js';

const STATE_FILE = 'data/hand-state.txt'; // { key, minutes, factions, lists, work, city } of the last reading
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game minutes in this BitNode, from main.js
const CLOCK_FILE = 'data/clock.txt'; // game minutes since the install (gameClock)
const SPEED_FILE = 'speed.txt';
const INFIL_FILE = 'data/infil.txt'; // the faction the infiltrations pay into (infil.js)
const WORTH_FILE = 'data/worth.txt';
const INSTALL_FILE = 'data/install.txt';
const GANG_FILE = 'data/gang.txt'; // the gang's faction, where there is a gang
const SAVE_FILE = 'data/save.txt'; // money fleet.js must leave for augmentations
const FLAG = 'data/liquidate.txt'; // 'sell' asks the stock daemon to sell everything, it answers 'done'
const VALUE_FILE = 'data/stocks-value.txt';
const STOCKS = 'stocks.js';
const INFIL = 'infil.js';
const AT_HOME = ['gym', 'study']; // actions that take the player to Sector-12
const BUYER = 'hand/augs.js';
const RESTART = 'boot.js';
const DAEDALUS = 'Daedalus';
const READ_EVERY = 20; // game minutes between two readings of the factions page
const RAM_PART = 0.5; // of the money, as act/home.js
const MOST = 12; // purchases of one kind in one visit
const DRY_FILE = 'data/hand-turn.txt'; // what a dry run would do
const GIFT_FILE = 'data/hand-gifts.txt'; // the donations made

const json = (ns, file, empty) => JSON.parse(ns.read(file) || empty);
const money = (ns) => ns.getServerMoneyAvailable('home');
const nextBuy = (ns) => nextPurchase({ hasTor: ns.hasTorRouter(), owned: PROGRAMS.filter((name) => ns.fileExists(name, 'home')), money: money(ns), costOf: (name) => PROGRAM_PRICES[name] });
const ramDue = (ns) => worthIt(homeRamCost(ns.getServerMaxRam('home')), money(ns), RAM_PART);

// Tor router and programs (terminal), then home RAM (its vendor), while they are affordable.
const shop = async (ns) => {
  for (let n = 0, item = nextBuy(ns); n < MOST && item !== null; n += 1, item = nextBuy(ns)) {
    const bought = item === 'tor' ? (await carryOut(stepsFor('tor', [], ns.getPlayer().city))) === null : await typed(ns, `buy ${item}`);
    if (!bought || nextBuy(ns) === item) break;
  }
  for (let n = 0; n < MOST && ramDue(ns); n += 1) if ((await carryOut(stepsFor('ram', [], ns.getPlayer().city))) !== null) break;
};

const keyOf = (names, installed) => `${names.toSorted().join()}|${installed.length}`;

// Reads the factions page, accepts invitations, and reads the augmentation pages when they changed.
const read = async (ns, state, installed, minutes) => {
  await carryOut([['menu', 'Factions']]);
  const before = factionList(page());
  const names = (list) => list.filter((f) => f.joined).map((f) => f.name);
  const accept = invitesToAccept(before.filter((f) => !f.joined).map((f) => f.name), names(before), cityFactionsWanted(ownedFrom(state.lists ?? {}, installed)));
  for (const name of accept) await carryOut([['menu', 'Factions'], ['row', name, 'Join!']]);
  const factions = accept.length === 0 ? before : factionList(page());
  const key = keyOf(names(factions), installed);
  const kept = state.key === key;
  const lists = kept ? state.lists : {};
  for (const faction of kept ? [] : factions.filter((f) => f.joined)) {
    if ((await carryOut([['menu', 'Factions'], ['row', faction.name, 'Augments']])) === null) lists[faction.name] = augList(page());
  }
  return { key, minutes, factions, lists, work: kept ? state.work : undefined };
};

// Decides with the planners and tells the other scripts; returns { verdict, work, task, city, richest }.
const judge = (ns, world, { player, installed, minutes, sf11, put }) => {
  const joined = world.factions.filter((f) => f.joined);
  const offers = offersFrom(world.factions, world.lists, joined.some((f) => f.name === DAEDALUS) ? STAT_WEIGHTS : undefined);
  const owned = ownedFrom(world.lists, installed);
  const worthOf = Object.fromEntries(offers.map((o) => [o.name, o.value]));
  const closed = [ns.read(GANG_FILE)].filter((name) => name !== ''); // a gang's faction takes neither work nor infiltration reputation
  const needs = repNeeds(world.factions, offers, owned, worthOf);
  const verdict = installPlan({ factions: world.factions, offers, owned, installed, money: player.money, minutes, skills: player.skills, fed: ns.read(INFIL_FILE), sf11 });
  const collect = verdict.state === 'collect';
  const fed = (collect ? chooseFaction(needs, closed, true) : chooseByWorth(needs, closed))?.name ?? '';
  put(INFIL_FILE, fed);
  put(WORTH_FILE, JSON.stringify(worthOf));
  put(INSTALL_FILE, verdict.state);
  put(SAVE_FILE, verdict.save > 0 ? String(verdict.save) : '');
  const work = chooseFaction(needs, closed, collect)?.name ?? null;
  const task = playerTask({ work, player, infiltrating: ns.isRunning(INFIL, 'home') });
  const city = cityToVisit({ money: player.money, joined: joined.map((f) => f.name), wanted: cityFactionsWanted(owned), city: player.city, hacking: player.skills.hacking });
  const richest = joined.filter((f) => !closed.includes(f.name)).toSorted((a, b) => b.rep - a.rep)[0]?.name ?? ''; // NeuroFlux levels are bought where the reputation is highest
  const rows = [['installed', installed.length], ['queued', verdict.names.length - verdict.plan.length], ['affordable now', verdict.plan.map((p) => p.name).join(', ') || '-'], ['minutes since install', Math.round(minutes)], ['waiting for', verdict.pending.join(', ') || '-'], ['installing', verdict.go ? 'yes' : 'no'], ['infiltrations pay', fed || '-'], ['player', task.key], ['pages read', `${Math.round(world.minutes)} min into the BitNode`]];
  put(statusFile('augs'), statusText(rows, Date.now()));
  const present = gift({ factions: world.factions, offers, owned, money: player.money, repMult: player.mults.faction_rep, favorNeeded: FAVOR_TO_DONATE });
  return { verdict, work, task, city, richest, present };
};

// Stock positions are lost on install: true once the stock daemon has sold everything.
const stocksSold = (ns) => {
  if (stocksClear({ running: ns.isRunning(STOCKS, 'home'), flag: ns.read(FLAG), value: ns.read(VALUE_FILE) })) return true;
  ns.write(FLAG, 'sell', 'w');
  return false;
};

// The clicks the decision asks for: a trip for an invitation, then what the player does meanwhile.
const follow = async (ns, world, { task, city, present }) => {
  if (present !== null) ns.write(GIFT_FILE, `${JSON.stringify({ at: Date.now(), ...present, failed: await carryOut(stepsFor('donate', [present.faction, present.amount])) })}\n`, 'a');
  if (city !== null) await carryOut(stepsFor('travel', [city], ns.getPlayer().city));
  const elsewhere = city !== null && AT_HOME.includes(task.action); // the invitation needs the player to stay
  if (elsewhere || task.key === world.work) return world;
  const started = (await carryOut(stepsFor(task.action, task.args, ns.getPlayer().city))) === null;
  return { ...world, work: started ? task.key : undefined };
};

/** @param {NS} ns */
export const main = guarded('hand/turn.js', async (ns) => {
  const dry = ns.args[0] === 'dry';
  const reset = ns.getResetInfo();
  const clock = gameClock({ state: json(ns, CLOCK_FILE, 'null'), reset: reset.lastAugReset, now: Date.now(), speed: Number(ns.read(SPEED_FILE) || 1) });
  ns.write(CLOCK_FILE, JSON.stringify(clock), 'w');
  const installed = [...reset.ownedAugs.keys()];
  const state = json(ns, STATE_FILE, '{}');
  const minutes = json(ns, NODE_CLOCK_FILE, '{}').minutes ?? 0;
  const doors = doorsToOpen(ns);
  const tasks = { shop: nextBuy(ns) !== null || ramDue(ns), doors: doors.length > 0, world: state.present === true || due({ state, key: keyOf(ns.getPlayer().factions, installed), minutes, every: READ_EVERY }) };
  const visit = tasks.shop || tasks.doors || tasks.world;
  if (visit && !(await takePage(ns))) return;
  if (tasks.shop && !dry) await shop(ns);
  if (tasks.doors && !dry) await openDoors(ns, doors);
  const world = tasks.world ? await read(ns, state, installed, minutes) : state;
  if (world.factions === undefined) return;
  const put = dry ? () => {} : (file, text) => ns.write(file, text, 'w');
  const decision = judge(ns, world, { player: ns.getPlayer(), installed, minutes: clock.minutes, sf11: reset.ownedSF.get(11) ?? 0, put });
  const next = visit && !dry ? await follow(ns, world, decision) : world;
  ns.write(STATE_FILE, JSON.stringify({ ...next, present: decision.present !== null }), 'w'); // a donation is read up on at the next visit
  if (visit) menuItem(page(), 'Terminal')?.click();
  if (dry) return ns.write(DRY_FILE, JSON.stringify({ tasks, factions: world.factions.length, lists: Object.fromEntries(Object.entries(world.lists).map(([name, list]) => [name, list.length])), work: decision.work, task: decision.task.key, city: decision.city, richest: decision.richest, go: decision.verdict.go, state: decision.verdict.state, plan: decision.verdict.plan.map((p) => p.name), pending: decision.verdict.pending, fed: ns.read(INFIL_FILE) }), 'w');
  if (!decision.verdict.go || !stocksSold(ns)) return;
  if (!visit && !free(ns.read(UI_FILE))) return; // not this script's page: the buyer started last time is at work
  releasePage(ns);
  ns.run(BUYER, 1, JSON.stringify(decision.verdict.plan.map((p) => [p.faction, p.name])), RESTART, decision.richest);
});
