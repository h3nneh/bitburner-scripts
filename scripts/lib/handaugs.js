// Pure: what to buy and whether to install, decided as act/augs.js does with the Singularity API, from
// what the game's pages show. Used when playing without that API.
import { GOVERNOR_GAIN, NFG, PENDING_GAIN, RED_PILL, available, daedalusOpen, governorLevels, installState, pendingAugs, planPurchases, priceStep, savesFor, shouldInstall } from './augs.js';
import { chooseTarget } from './infil.js';

const DAEDALUS = 'Daedalus';
const AUGS_NEEDED = 30; // Daedalus' requirement (the BitNode multipliers cannot be read without Source-File 5)
export const FAVOR_TO_DONATE = 150; // BitNode 1's; the page shows the BitNode's own only below it
const FAVOR_REP = 25000; // reputation of the first favor
const FAVOR_STEP = 1.02;

const repToFavor = (rep) => Math.log(rep / FAVOR_REP + 1) / Math.log(FAVOR_STEP);
const favorToRep = (favor) => FAVOR_REP * (FAVOR_STEP ** favor - 1);
// The favor an install adds for the reputation earned since the last one (the game's getFavorGain).
export const favorGain = (favor, rep) => repToFavor(favorToRep(favor) + rep) - favor;

// What an install would add: { hacking, stats } as logarithms, NeuroFlux levels from the rest of the money included.
const batchOf = ({ plan, names, offers, joined, money, step }) => {
  const total = (key) => names.reduce((sum, name) => sum + (offers.find((o) => o.name === name)?.[key] ?? 0), 0);
  const governor = offers.find((o) => o.name === NFG);
  const left = money - plan.reduce((sum, p) => sum + p.cost, 0);
  const levels = governor === undefined ? 0 : governorLevels({ price: governor.price * step ** plan.length, repReq: governor.repReq, rep: Math.max(0, ...joined.map((f) => f.rep)), money: left, step });
  return { hacking: total('hacking') + levels * GOVERNOR_GAIN, stats: total('stats') + levels * GOVERNOR_GAIN };
};

// Infiltration reputation per second with the stats now and after the batch.
const liftOf = (skills, stats) => {
  const sum = skills.strength + skills.defense + skills.dexterity + skills.agility + skills.charisma;
  const rate = (total) => chooseTarget({ stats: total, intelligence: skills.intelligence, city: '', canTravel: true })?.rate ?? 0;
  return { now: rate(sum), then: rate(sum * Math.exp(stats)) };
};

const daedalusOf = (joined, offers, installed) => {
  const faction = joined.find((f) => f.name === DAEDALUS);
  return { joined: daedalusOpen(faction !== undefined, installed), favor: faction?.favor ?? 0, favorGain: faction === undefined ? 0 : favorGain(faction.favor, faction.rep), favorNeeded: FAVOR_TO_DONATE, rep: faction?.rep ?? 0, pillRep: offers.find((o) => o.name === RED_PILL)?.repReq };
};

// world: { factions (lib/reads.js), offers and owned (lib/handplan.js), installed: names, money,
// minutes since the install, skills, fed: the faction the infiltrations pay into, sf11 }.
// Returns { plan, go, names, state (for data/install.txt), pending, save (money to keep back, or 0) }.
export const installPlan = ({ factions, offers, owned, installed, money, minutes, skills, fed, sf11 = 0 }) => {
  const step = priceStep(sf11);
  const joined = factions.filter((f) => f.joined);
  const plan = planPurchases(available(offers, owned), owned, money, step);
  const queued = owned.filter((name) => !installed.includes(name));
  const names = [...queued, ...plan.map((p) => p.name)];
  const counted = names.filter((name) => name !== NFG);
  const batch = batchOf({ plan, names, offers, joined, money, step });
  const daedalus = daedalusOf(joined, offers, installed);
  const near = pendingAugs({ offers, owned, planned: names, fed });
  const cost = planPurchases(available(offers, owned).filter((o) => o.hacking >= PENDING_GAIN), owned, Infinity, step).reduce((sum, p) => sum + p.cost, 0);
  const saving = installed.length >= AUGS_NEEDED && !daedalus.joined && savesFor({ cost, money });
  const pending = [...near, ...(saving ? ['money'] : [])];
  const go = shouldInstall({ names: counted, minutes, daedalus, installed: installed.length, required: AUGS_NEEDED, gain: batch.hacking, lift: liftOf(skills, batch.stats), pending });
  return { plan, go, names, state: installState({ install: go, daedalus, installed: installed.length, queued: counted.length, required: AUGS_NEEDED }), pending, save: saving && near.length === 0 ? cost : 0 };
};
