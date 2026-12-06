// One-shot: buys augmentations when a worthwhile batch is affordable and then installs them.
import { GOVERNOR_GAIN, NFG, RED_PILL, STAT_WEIGHTS, available, detours, statDetour, gameClock, governorLevels, hackingGain, installState, MIN_GAIN, PENDING_GAIN, pendingAugs, savesFor, waitsForGraft, planPurchases, priceStep, shouldInstall, statGain, stocksClear, worth } from '../lib/augs.js';
import { chooseTarget } from '../lib/infil.js';
import { NO_WORK } from '../lib/work.js';
import { multRows } from '../lib/planrows.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const RESTART = 'main.js';
const HANDS_FILE = 'data/hands.txt'; // not empty: buy and install through the game's page (rehearsal of the mode without Singularity)
const HAND_AUGS = 'hand/augs.js';
const STOCKS = 'stocks.js';
const FLAG = 'data/liquidate.txt'; // 'sell' asks the stock daemon to sell everything, it answers 'done'
const VALUE_FILE = 'data/stocks-value.txt'; // value of the open stock positions, from stocks.js
const SPEED_FILE = 'speed.txt';
const CLOCK_FILE = 'data/clock.txt'; // state of the game clock, see gameClock
const INSTALL_FILE = 'data/install.txt'; // 'pending' | 'hold' | '', read by act/graft.js
const SAVE_FILE = 'data/save.txt'; // money fleet.js must leave for augmentations, or empty
const FED_FILE = 'data/infil.txt'; // the faction the infiltrations pay into, from act/work.js
const DAEDALUS = 'Daedalus';
const CAPS_FILE = 'data/caps.txt';
const WORTH_FILE = 'data/worth.txt'; // { augmentation: worth }, read by act/work.js to direct the reputation
const DETOUR_FILE = 'data/detour.txt'; // { faction: reputation } the infiltrations pay first, read by act/work.js
const GANG_FILE = 'data/gang.txt'; // the gang's faction, from act/work.js
const AUGS_NEEDED = 30; // Daedalus' requirement where the BitNode multipliers cannot be read

// Stock positions are lost on install: true once the stock daemon has sold everything.
const stocksSold = (ns) => {
  if (stocksClear({ running: ns.isRunning(STOCKS, 'home'), flag: ns.read(FLAG), value: ns.read(VALUE_FILE) })) return true;
  ns.write(FLAG, 'sell', 'w');
  return false;
};

const offersOf = (ns, faction, weights) => {
  const sing = ns.singularity;
  const rep = sing.getFactionRep(faction);
  return sing.getAugmentationsFromFaction(faction).map((name) => ({
    name,
    faction,
    rep,
    price: sing.getAugmentationPrice(name),
    repReq: sing.getAugmentationRepReq(name),
    prereqs: sing.getAugmentationPrereq(name),
    value: worth(sing.getAugmentationStats(name), name, weights),
    hacking: hackingGain(sing.getAugmentationStats(name)),
    stats: statGain(sing.getAugmentationStats(name)),
    mults: sing.getAugmentationStats(name),
  }));
};

// What an install would add now: { hacking, stats (the mean of the five infiltration stats), both as
// logarithms of the multipliers; levels of NeuroFlux } from the queued and planned augmentations plus
// the NeuroFlux levels the money left over and the best reputation allow.
const batchGain = (ns, { plan, queued, offers, factions }) => {
  const sing = ns.singularity;
  const names = [...queued, ...plan.map((p) => p.name)];
  const total = (key) => names.reduce((sum, name) => sum + (offers.find((o) => o.name === name)?.[key] ?? 0), 0);
  const step = priceStep(ns.getResetInfo().ownedSF.get(11));
  const left = ns.getServerMoneyAvailable('home') - plan.reduce((sum, p) => sum + p.cost, 0);
  const levels = governorLevels({ price: sing.getAugmentationPrice(NFG) * step ** plan.length, repReq: sing.getAugmentationRepReq(NFG), rep: Math.max(0, ...factions.map((f) => sing.getFactionRep(f))), money: left, step });
  return { hacking: total('hacking') + levels * GOVERNOR_GAIN, stats: total('stats') + levels * GOVERNOR_GAIN, levels };
};

// Infiltration reputation per second with the player's stats now and after the batch: { now, then }.
const liftOf = (ns, stats) => {
  const skills = ns.getPlayer().skills;
  const sum = skills.strength + skills.defense + skills.dexterity + skills.agility + skills.charisma;
  const rate = (total) => chooseTarget({ stats: total, intelligence: skills.intelligence, city: '', canTravel: true })?.rate ?? 0;
  return { now: rate(sum), then: rate(sum * Math.exp(stats)) };
};

// The faction with the most reputation: NeuroFlux levels are bought there.
const richest = (ns, factions) => factions.filter((name) => !NO_WORK.includes(name)).toSorted((a, b) => ns.singularity.getFactionRep(b) - ns.singularity.getFactionRep(a))[0];

const spendRest = (ns, factions) => {
  const sing = ns.singularity;
  const best = richest(ns, factions);
  while (best !== undefined && sing.purchaseAugmentation(best, NFG));
  while (sing.upgradeHomeRam());
  while (sing.upgradeHomeCores());
};

/** @param {NS} ns */
export const main = guarded('act/augs.js', async (ns) => {
  const sing = ns.singularity;
  const factions = ns.getPlayer().factions;
  const owned = sing.getOwnedAugmentations(true);
  const queued = owned.filter((name) => !sing.getOwnedAugmentations(false).includes(name));
  const offers = factions.flatMap((f) => offersOf(ns, f, factions.includes(DAEDALUS) ? STAT_WEIGHTS : undefined)); // with Daedalus the run earns its reputation
  ns.write(WORTH_FILE, JSON.stringify(Object.fromEntries(offers.map((o) => [o.name, o.value]))), 'w');
  const plan = planPurchases(available(offers, owned), owned, ns.getServerMoneyAvailable('home'), priceStep(ns.getResetInfo().ownedSF.get(11)));
  const clock = gameClock({ state: JSON.parse(ns.read(CLOCK_FILE) || 'null'), reset: ns.getResetInfo().lastAugReset, now: Date.now(), speed: Number(ns.read(SPEED_FILE) || 1) });
  ns.write(CLOCK_FILE, JSON.stringify(clock), 'w');
  const minutes = clock.minutes;
  const names = [...queued, ...plan.map((p) => p.name)];
  const daedalus = { joined: factions.includes(DAEDALUS), favor: sing.getFactionFavor(DAEDALUS), favorGain: sing.getFactionFavorGain(DAEDALUS), favorNeeded: ns.getFavorToDonate(), rep: sing.getFactionRep(DAEDALUS), pillRep: sing.getAugmentationRepReq(RED_PILL) };
  const installed = sing.getOwnedAugmentations(false).length; // the NeuroFlux Governor counts once, as in the game's own check
  const required = JSON.parse(ns.read(CAPS_FILE) || '{}').multipliers ? ns.getBitNodeMultipliers().DaedalusAugsRequirement : AUGS_NEEDED;
  const counted = names.filter((name) => name !== NFG);
  const batch = batchGain(ns, { plan, queued, offers, factions });
  const gain = batch.hacking;
  const lift = liftOf(ns, batch.stats);
  const detour = statDetour({ offers, owned, planned: names, closed: [ns.read(GANG_FILE), DAEDALUS, ...NO_WORK] }); // Daedalus' own reputation is what the detour saves
  const reached = liftOf(ns, batch.stats + detour.gain);
  const detouring = detours({ daedalus, levels: detour.levels, lift, reached, level: ns.getHackingLevel(), installed, required });
  ns.write(DETOUR_FILE, detouring ? JSON.stringify(detour.levels) : '', 'w');
  const near = pendingAugs({ offers, owned, planned: names, fed: ns.read(FED_FILE) });
  const money = ns.getServerMoneyAvailable('home');
  const cost = planPurchases(available(offers, owned).filter((o) => o.hacking >= PENDING_GAIN), owned, Infinity, priceStep(ns.getResetInfo().ownedSF.get(11))).reduce((sum, p) => sum + p.cost, 0);
  // Once the reputation is earned the money decides: fleet.js keeps it back from the servers meanwhile.
  const saving = installed >= required && !daedalus.joined && savesFor({ cost, money });
  ns.write(SAVE_FILE, saving && near.length === 0 ? String(cost) : '', 'w'); // servers still pay while reputation is earned
  const pending = [...near, ...(saving ? [`money (${ns.format.number(cost)})`] : [])];
  const go = shouldInstall({ names: counted, minutes, daedalus, installed, required, gain, lift, pending });
  const state = installState({ install: go, daedalus, installed, queued: counted.length, required });
  ns.write(INSTALL_FILE, state, 'w');
  const favor = daedalus.joined ? [['Daedalus favor', `${Math.floor(daedalus.favor)} + ${Math.floor(daedalus.favorGain)} of ${Math.ceil(daedalus.favorNeeded)}`]] : [];
  const lifted = daedalus.joined ? [['infiltration with this batch', `${Math.round(lift.now)} -> ${Math.round(lift.then)} reputation per second`]] : [];
  const rows = [['installed', installed], ['queued', queued.length], ['affordable now', plan.map((p) => p.name).join(', ') || '-'], ['minutes since install', Math.round(minutes)], ...favor, ...lifted, ...(daedalus.joined && Object.keys(detour.levels).length > 0 ? [[detouring ? 'stats first' : 'stats in reach', `${Math.round(reached.then)} rep/s with ${Object.entries(detour.levels).map(([faction, rep]) => `${faction} ${ns.format.number(rep)}`).join(', ')}`]] : []), ...(pending.length > 0 ? [['waiting for', pending.join(', ')]] : []), ['batch', `hacking +${Math.round((Math.exp(gain) - 1) * 100)} %, wants +${Math.round((Math.exp(MIN_GAIN) - 1) * 100)} %`], ['installing', go ? 'yes' : state === 'hold' ? 'no: earning Daedalus reputation' : state === 'collect' ? `no: collecting ${installed + counted.length}/${required}` : 'no']];
  ns.write(statusFile('augs'), statusText(rows, Date.now()), 'w');
  const bought = names.map((name) => offers.find((o) => o.name === name)?.mults ?? {});
  ns.write(statusFile('mults'), statusText(multRows({ mults: ns.getPlayer().mults, batch: bought, levels: batch.levels, cost: plan.reduce((sum, p) => sum + p.cost, 0) }), Date.now()), 'w');
  if (!go || waitsForGraft({ names, grafting: sing.getCurrentWork()?.type === 'GRAFTING' }) || !stocksSold(ns)) return;
  if (ns.read(HANDS_FILE) !== '') return void ns.run(HAND_AUGS, 1, JSON.stringify(plan.map((p) => [p.faction, p.name])), RESTART, richest(ns, factions) ?? ''); // it leaves at once while another script has the page
  plan.forEach((p) => sing.purchaseAugmentation(p.faction, p.name));
  spendRest(ns, factions);
  sing.installAugmentations(RESTART);
});
