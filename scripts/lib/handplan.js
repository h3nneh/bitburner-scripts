// Pure: the data the planners need (lib/augs.js, lib/work.js, lib/progress.js), put together from
// what the game's pages show (lib/reads.js) and the table of multipliers (lib/augdata.js), for
// playing without the Singularity API.
import { augsOf, multsOf, needsOf } from './augdata.js';
import { NFG, RED_PILL, hackingGain, statGain, worth } from './augs.js';
import { nextTier } from './infil.js';
import { idleTask } from './sleeves.js';
import { trainingTask } from './work.js';

const BY_PLACE = ['Sector-12', 'Aevum', 'Volhaven', 'Chongqing', 'New Tokyo', 'Ishima', 'Tian Di Hui'];

// factions: factionList of the factions page; lists: { faction: augList of its augmentation page }.
// Returns the offers in the shape act/augs.js builds from the Singularity API.
export const offersFrom = (factions, lists, weights) =>
  factions
    .filter((faction) => faction.joined)
    .flatMap((faction) =>
      (lists[faction.name] ?? []).map((aug) => {
        const mults = multsOf(aug.name);
        return { name: aug.name, faction: faction.name, rep: faction.rep, price: aug.price, repReq: aug.rep, prereqs: needsOf(aug.name), value: worth(mults, aug.name, weights), hacking: hackingGain(mults), stats: statGain(mults), mults };
      }),
    );

// installed: names of the installed augmentations. Adds what the pages mark as owned (bought, not installed yet).
export const ownedFrom = (lists, installed) => [...new Set([...installed, ...Object.values(lists).flat().filter((aug) => aug.owned).map((aug) => aug.name)])];

// Per joined faction what lib/work.js chooses by: { name, rep, goals, worths } of the augmentations still wanted.
export const repNeeds = (factions, offers, owned, worthOf = {}) =>
  factions
    .filter((faction) => faction.joined)
    .map((faction) => {
      const wanted = offers.filter((o) => o.faction === faction.name && o.name !== NFG && !owned.includes(o.name));
      return { name: faction.name, rep: faction.rep, goals: wanted.map((o) => o.repReq), worths: wanted.map((o) => worthOf[o.name] ?? 0) };
    });

// The factions tied to a place that still sell something not owned: their invitations need a visit.
export const cityFactionsWanted = (owned) => BY_PLACE.filter((faction) => augsOf(faction).some((name) => name !== NFG && !owned.includes(name)));

// state: { key, minutes } of the last reading; key: joined factions and installed augmentations now.
export const due = ({ state, key, minutes, every }) => state.key !== key || minutes < state.minutes || minutes - state.minutes >= every;

const DRILL_STATS = [['strength', 'str'], ['defense', 'def'], ['dexterity', 'dex'], ['agility', 'agi'], ['charisma', 'cha']];
const GYM_STATS = { str: 'Strength', def: 'Defense', dex: 'Dexterity', agi: 'Agility' };
const DRILL_MONEY = 5e6; // travelling and the fees must not eat the first money after an install
const DRILL_SHORT_S = 3600; // game time of training that faction work is given up for
const DRILL_LONG_S = 4 * 3600; // and that crime is given up for

// Training towards the next infiltration target, as act/work.js does it: { key, action, args } or null.
const drill = (player, limit) => {
  const sum = DRILL_STATS.reduce((total, [name]) => total + player.skills[name], 0);
  const tier = nextTier({ stats: sum, intelligence: player.skills.intelligence });
  if (tier === null || player.money < DRILL_MONEY) return null;
  const stats = DRILL_STATS.map(([name, short]) => ({ name, short, skill: player.skills[name], exp: player.exp[name], expMult: player.mults[`${name}_exp`] }));
  const task = trainingTask({ stats, goal: tier.stats, limit });
  if (task === null) return null;
  return task.stat === 'cha' ? { key: `training ${task.name}`, action: 'study', args: [] } : { key: `training ${task.name}`, action: 'gym', args: [GYM_STATS[task.stat]] };
};

// What the player does, as an action of lib/hands.js: { key (to tell a change), action, args }.
// work: the faction that needs reputation or null; infiltrating: infil.js runs (its targets open with the stats).
export const playerTask = ({ work, player, infiltrating }) => {
  const training = infiltrating ? drill(player, work === null ? DRILL_LONG_S : DRILL_SHORT_S) : null;
  if (training !== null) return training;
  if (work !== null) return { key: `faction ${work}`, action: 'work', args: [work] };
  const task = idleTask({ skills: player.skills, money: player.money });
  return task.type === 'gym' ? { key: `gym ${task.stat}`, action: 'gym', args: [GYM_STATS[task.stat]] } : { key: `crime ${task.crime}`, action: 'crime', args: [task.crime] };
};

const DAEDALUS = 'Daedalus';
const REP_PER_MONEY = 1e-6; // reputation a donated dollar gives before the multipliers
const GIFT_MARGIN = 1.05; // the reputation on the page is rounded
const GIFT_SHARE = 0.9; // of the money
const LEAST_GIFT = 1e6;

// The donation that buys the red pill's reputation: { faction, amount } or null. factions: factionList;
// repMult: the player's faction reputation multiplier; favorNeeded: the favor from which donations are taken.
// Without enough money the gift is what there is: the reputation stays until the install.
export const gift = ({ factions, offers, owned, money, repMult, favorNeeded }) => {
  const daedalus = factions.find((f) => f.joined && f.name === DAEDALUS);
  const pill = offers.find((o) => o.name === RED_PILL);
  if (daedalus === undefined || pill === undefined || owned.includes(RED_PILL) || daedalus.favor < favorNeeded) return null;
  const missing = pill.repReq - daedalus.rep;
  const amount = Math.floor(Math.min(money * GIFT_SHARE, (missing / REP_PER_MONEY / repMult) * GIFT_MARGIN));
  return missing <= 0 || amount < LEAST_GIFT ? null : { faction: DAEDALUS, amount };
};

