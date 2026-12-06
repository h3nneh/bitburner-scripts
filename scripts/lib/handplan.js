// Pure: the data the planners need (lib/augs.js, lib/work.js, lib/progress.js), put together from
// what the game's pages show (lib/reads.js) and the table of multipliers (lib/augdata.js), for
// playing without the Singularity API.
import { augsOf, multsOf, needsOf } from './augdata.js';
import { NFG, hackingGain, statGain, worth } from './augs.js';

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
