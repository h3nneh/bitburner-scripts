// Pure augmentation purchase planning. No ns calls in here.

export const NFG = 'NeuroFlux Governor';
export const RED_PILL = 'The Red Pill';
// Shadows of Anarchy: every augmentation bought multiplies the price of the others by seven. This
// one raises the reputation per infiltration by a fifth, the others only ease minigames the bot solves anyway.
export const HARMONIZER = 'SoA - phyzical WKS harmonizer';
const SOA_PREFIX = 'SoA - ';
const PRICE_STEP = 1.9; // each purchase multiplies all later prices
const YOUNG = 0.5; // share of the favor Daedalus needs below which its reputation is given up for a batch
const BATCH = 6; // install as soon as this many are queued
// Or fewer after a long while (game minutes): an install costs the money and the cloud servers.
const SLOW = [{ count: 3, minutes: 600 }, { count: 1, minutes: 3000 }];

// offers: [{ name, faction, price, repReq, rep, prereqs }], several factions may offer the same one.
export const available = (offers, owned) =>
  offers
    .filter((o) => owned.includes(HARMONIZER) || o.name === HARMONIZER || !o.name.startsWith(SOA_PREFIX))
    .filter((o) => o.name !== NFG && !owned.includes(o.name) && o.rep >= o.repReq)
    .filter((o, index, list) => list.findIndex((other) => other.name === o.name) === index);

// Purchase order: always the most expensive one that is affordable and has its prerequisites.
export const planPurchases = (offers, owned, money, step = PRICE_STEP) => {
  const pick = (state) => {
    const ready = state.left.filter((o) => o.prereqs.every((name) => state.have.includes(name)));
    const next = ready.toSorted((a, b) => b.price - a.price).find((o) => o.price * state.factor <= state.money);
    if (next === undefined) return state.bought;
    const cost = next.price * state.factor;
    return pick({
      left: state.left.filter((o) => o.name !== next.name),
      have: [...state.have, next.name],
      factor: state.factor * step,
      money: state.money - cost,
      bought: [...state.bought, { name: next.name, faction: next.faction, cost }],
    });
  };
  return pick({ left: offers, have: owned, factor: 1, money, bought: [] });
};

// An install wipes the Daedalus reputation, so with Daedalus joined it only pays once the favor it
// leaves behind allows donations (they buy the red pill at once after the next invitation).
// Little is lost yet: favor grows with the logarithm of the reputation, half of it is a sixth of the way.
const young = (d) => d.favor < d.favorNeeded && d.favor + d.favorGain < d.favorNeeded * YOUNG;
const unlocksDonations = (d) => d.favor < d.favorNeeded && d.favor + d.favorGain >= d.favorNeeded;

// names: augmentations queued or about to be bought; minutes since the last install;
// daedalus: { joined, favor, favorGain, favorNeeded } or undefined;
// installed / required: augmentations installed and the number Daedalus asks for.
export const shouldInstall = ({ names, minutes, daedalus, installed = 0, required = 0 }) => {
  if (names.includes(RED_PILL)) return true;
  if (daedalus?.joined) return unlocksDonations(daedalus) || (names.length >= BATCH && young(daedalus));
  if (installed < required && installed + names.length >= required) return true;
  return names.length >= BATCH || SLOW.some((rule) => names.length >= rule.count && minutes > rule.minutes);
};

// What the other actions need to know: 'pending' (an install waits for the player to be free),
// 'hold' (the player earns Daedalus reputation), 'collect' (the number of augmentations Daedalus
// asks for is not reached, faction work brings them faster than grafting) or ''.
export const installState = ({ install, daedalus, installed = 0, queued = 0, required = 0 }) => {
  if (install) return 'pending';
  if (daedalus?.joined) return 'hold';
  return installed + queued < required ? 'collect' : '';
};

const MAX_GAP_MS = 300000; // longer gaps mean the game was closed

// Game minutes since the last install: real time between two runs times the time compression.
// state: the previous result or null; reset: time stamp of the last install.
export const gameClock = ({ state, reset, now, speed, maxGapMs = MAX_GAP_MS }) => {
  if (state?.reset !== reset) return { reset, at: now, minutes: 0 };
  return { reset, at: now, minutes: state.minutes + (Math.min(now - state.at, maxGapMs) / 60000) * speed };
};

// An install throws away a graft in progress, so it waits for it; the red pill ends the BitNode and
// is worth more than any graft.
export const waitsForGraft = ({ names, grafting }) => grafting && !names.includes(RED_PILL);
