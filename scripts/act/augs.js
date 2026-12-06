// One-shot: buys augmentations when a worthwhile batch is affordable and then installs them.
import { GOVERNOR_GAIN, NFG, available, gameClock, governorLevels, hackingGain, installState, MIN_GAIN, waitsForGraft, planPurchases, priceStep, shouldInstall, stocksClear, worth } from '../lib/augs.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const RESTART = 'main.js';
const STOCKS = 'stocks.js';
const FLAG = 'data/liquidate.txt'; // 'sell' asks the stock daemon to sell everything, it answers 'done'
const VALUE_FILE = 'data/stocks-value.txt'; // value of the open stock positions, from stocks.js
const SPEED_FILE = 'speed.txt';
const CLOCK_FILE = 'data/clock.txt'; // state of the game clock, see gameClock
const INSTALL_FILE = 'data/install.txt'; // 'pending' | 'hold' | '', read by act/graft.js
const DAEDALUS = 'Daedalus';
const CAPS_FILE = 'data/caps.txt';
const WORTH_FILE = 'data/worth.txt'; // { augmentation: worth }, read by act/work.js to direct the reputation
const AUGS_NEEDED = 30; // Daedalus' requirement where the BitNode multipliers cannot be read

// Stock positions are lost on install: true once the stock daemon has sold everything.
const stocksSold = (ns) => {
  if (stocksClear({ running: ns.isRunning(STOCKS, 'home'), flag: ns.read(FLAG), value: ns.read(VALUE_FILE) })) return true;
  ns.write(FLAG, 'sell', 'w');
  return false;
};

const offersOf = (ns, faction) => {
  const sing = ns.singularity;
  const rep = sing.getFactionRep(faction);
  return sing.getAugmentationsFromFaction(faction).map((name) => ({
    name,
    faction,
    rep,
    price: sing.getAugmentationPrice(name),
    repReq: sing.getAugmentationRepReq(name),
    prereqs: sing.getAugmentationPrereq(name),
    value: worth(sing.getAugmentationStats(name), name),
    hacking: hackingGain(sing.getAugmentationStats(name)),
  }));
};

// What an install would add to the hacking multiplier now (as a logarithm): the queued and planned augmentations plus the
// NeuroFlux levels the money left over and the best reputation allow.
const batchGain = (ns, { plan, queued, offers, factions }) => {
  const sing = ns.singularity;
  const gainOf = Object.fromEntries(offers.map((o) => [o.name, o.hacking]));
  const named = [...queued, ...plan.map((p) => p.name)].reduce((sum, name) => sum + (gainOf[name] ?? 0), 0);
  const step = priceStep(ns.getResetInfo().ownedSF.get(11));
  const left = ns.getServerMoneyAvailable('home') - plan.reduce((sum, p) => sum + p.cost, 0);
  const levels = governorLevels({ price: sing.getAugmentationPrice(NFG) * step ** plan.length, repReq: sing.getAugmentationRepReq(NFG), rep: Math.max(0, ...factions.map((f) => sing.getFactionRep(f))), money: left, step });
  return named + levels * GOVERNOR_GAIN;
};

const spendRest = (ns, factions) => {
  const sing = ns.singularity;
  const best = factions.toSorted((a, b) => sing.getFactionRep(b) - sing.getFactionRep(a))[0];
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
  const offers = factions.flatMap((f) => offersOf(ns, f));
  ns.write(WORTH_FILE, JSON.stringify(Object.fromEntries(offers.map((o) => [o.name, o.value]))), 'w');
  const plan = planPurchases(available(offers, owned), owned, ns.getServerMoneyAvailable('home'), priceStep(ns.getResetInfo().ownedSF.get(11)));
  const clock = gameClock({ state: JSON.parse(ns.read(CLOCK_FILE) || 'null'), reset: ns.getResetInfo().lastAugReset, now: Date.now(), speed: Number(ns.read(SPEED_FILE) || 1) });
  ns.write(CLOCK_FILE, JSON.stringify(clock), 'w');
  const minutes = clock.minutes;
  const names = [...queued, ...plan.map((p) => p.name)];
  const daedalus = { joined: factions.includes(DAEDALUS), favor: sing.getFactionFavor(DAEDALUS), favorGain: sing.getFactionFavorGain(DAEDALUS), favorNeeded: ns.getFavorToDonate() };
  const installed = sing.getOwnedAugmentations(false).length; // the NeuroFlux Governor counts once, as in the game's own check
  const required = JSON.parse(ns.read(CAPS_FILE) || '{}').multipliers ? ns.getBitNodeMultipliers().DaedalusAugsRequirement : AUGS_NEEDED;
  const counted = names.filter((name) => name !== NFG);
  const gain = batchGain(ns, { plan, queued, offers, factions });
  const go = shouldInstall({ names: counted, minutes, daedalus, installed, required, gain });
  const state = installState({ install: go, daedalus, installed, queued: counted.length, required });
  ns.write(INSTALL_FILE, state, 'w');
  const favor = daedalus.joined ? [['Daedalus favor', `${Math.floor(daedalus.favor)} + ${Math.floor(daedalus.favorGain)} of ${Math.ceil(daedalus.favorNeeded)}`]] : [];
  const rows = [['installed', installed], ['queued', queued.length], ['affordable now', plan.map((p) => p.name).join(', ') || '-'], ['minutes since install', Math.round(minutes)], ...favor, ['batch', `hacking +${Math.round((Math.exp(gain) - 1) * 100)} %, wants +${Math.round((Math.exp(MIN_GAIN) - 1) * 100)} %`], ['installing', go ? 'yes' : state === 'hold' ? 'no: earning Daedalus reputation' : state === 'collect' ? `no: collecting ${installed + counted.length}/${required}` : 'no']];
  ns.write(statusFile('augs'), statusText(rows, Date.now()), 'w');
  if (!go || waitsForGraft({ names, grafting: sing.getCurrentWork()?.type === 'GRAFTING' }) || !stocksSold(ns)) return;
  plan.forEach((p) => sing.purchaseAugmentation(p.faction, p.name));
  spendRest(ns, factions);
  sing.installAugmentations(RESTART);
});
