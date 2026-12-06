// Pure augmentation purchase planning. No ns calls in here.

export const NFG = 'NeuroFlux Governor';
export const RED_PILL = 'The Red Pill';
// Shadows of Anarchy: every augmentation bought multiplies the price of the others by seven. This
// one raises the reputation per infiltration by a fifth, the others only ease minigames the bot solves anyway.
export const HARMONIZER = 'SoA - phyzical WKS harmonizer';
const SOA_PREFIX = 'SoA - ';
const PRICE_STEP = 1.9;
const MIN_VALUE = 1e-6; // so that worthless ones are still ranked by price // each purchase multiplies all later prices
const MAJOR = 0.04; // worth from which an augmentation is planned before the cheap ones (4 % more hacking multiplier)
const BATCH = 6; // install as soon as this many are queued, while their number counts
export const MIN_GAIN = 0.18; // gain of a batch that pays for an install: a fifth more hacking multiplier (measured installs: +2 % cost 1.5 h, +25 to +52 % paid)
const PATIENCE = 120; // game minutes after which half the gain is enough
const GOVERNOR_MAX = 200;
// Or fewer after a long while (game minutes): an install costs the money and the cloud servers.
const SLOW = [{ count: 3, minutes: 600 }, { count: 1, minutes: 3000 }];

// offers: [{ name, faction, price, repReq, rep, prereqs }], several factions may offer the same one.
export const available = (offers, owned) =>
  offers
    .filter((o) => owned.includes(HARMONIZER) || o.name === HARMONIZER || !o.name.startsWith(SOA_PREFIX))
    .filter((o) => o.name !== NFG && !owned.includes(o.name) && o.rep >= o.repReq)
    .filter((o, index, list) => list.findIndex((other) => other.name === o.name) === index);

// What an augmentation is worth to the run, from its multipliers: the run waits for hacking level
// 2500 most of the time, so the hacking multiplier counts in full; the rest is my estimate of how
// much it shortens that wait or the reputation needed (combat and charisma open better infiltration targets).
const WEIGHTS = { hacking: 1, hacking_speed: 0.2, hacking_exp: 0.1, hacking_money: 0.1, hacking_grow: 0.05, faction_rep: 0.05, strength: 0.1, defense: 0.1, dexterity: 0.1, agility: 0.1, charisma: 0.1 };
const NAMED = { [RED_PILL]: 100, [HARMONIZER]: 0.2 };

// While Daedalus reputation is earned, three quarters of it come from infiltration, whose target
// depends on the sum of these five stats; faction work adds the rest.
export const STAT_WEIGHTS = { strength: 1, defense: 1, dexterity: 1, agility: 1, charisma: 1, faction_rep: 0.5, hacking: 0.2 };

// stats: the multipliers of ns.singularity.getAugmentationStats.
export const worth = (stats, name, weights = WEIGHTS) => NAMED[name] ?? Object.entries(weights).reduce((sum, [key, weight]) => sum + weight * Math.log(stats[key] ?? 1), 0);

// Source-File 11 lowers the factor by which every purchase raises the later prices.
const STEP_CUT = [1, 0.96, 0.94, 0.93];
export const priceStep = (sf11) => PRICE_STEP * (STEP_CUT[sf11 ?? 0] ?? STEP_CUT.at(-1));

// The cheapest order for a set: the most expensive that has its prerequisites first. Offers whose
// prerequisites are neither owned nor in the set are left out.
const sequence = (set, have) => {
  const next = set.filter((o) => o.prereqs.every((name) => have.includes(name))).toSorted((a, b) => b.price - a.price)[0];
  return next === undefined ? [] : [next, ...sequence(set.filter((o) => o !== next), [...have, next.name])];
};

const priced = (order, step) => order.map((o, index) => ({ name: o.name, faction: o.faction, cost: o.price * step ** index }));
const total = (order, step) => priced(order, step).reduce((sum, p) => sum + p.cost, 0);

// One pass over the offers by value per price: each joins the set if all of it can still be paid.
// The offer with the prerequisites it still needs (from `all`), or null when one of them is not on offer.
const chain = (o, all, have) => {
  const missing = o.prereqs.filter((name) => !have.includes(name));
  const needed = missing.map((name) => all.find((other) => other.name === name));
  if (needed.includes(undefined)) return null;
  const below = needed.map((other) => chain(other, all, have));
  return below.includes(null) ? null : [...new Set([...below.flat(), o])];
};

// One pass over the offers by value per price: each joins the set, together with the prerequisites it
// still needs, if all of it can still be paid. all: every offer a prerequisite may come from.
const grown = ({ set, offers, all, owned, money, step }) =>
  offers.reduce((chosen, o) => {
    if (chosen.includes(o)) return chosen;
    const group = chain(o, all, [...owned, ...chosen.map((c) => c.name)]);
    if (group === null) return chosen;
    const order = sequence([...chosen, ...group], owned);
    return order.length === chosen.length + group.length && total(order, step) <= money ? [...chosen, ...group] : chosen;
  }, set);

// What to buy with the money: the set with the most value per price (offers without `value` count
// alike), bought in its cheapest order. Returns [{ name, faction, cost }].
export const planPurchases = (offers, owned, money, step = PRICE_STEP) => {
  const density = (o) => Math.max(o.value ?? 1, MIN_VALUE) / o.price;
  const ranked = offers.toSorted((a, b) => density(b) - density(a));
  const settle = (set, list) => {
    const more = grown({ set, offers: list, all: ranked, owned, money, step });
    return more.length === set.length ? set : settle(more, list); // again: a prerequisite may have joined
  };
  // Every purchase raises the later prices: those that matter are fitted first, the rest into what is left.
  const major = settle([], ranked.filter((o) => (o.value ?? 1) >= MAJOR));
  return priced(sequence(settle(major, ranked), owned), step);
};

// An install wipes the Daedalus reputation, so with Daedalus joined it only pays once the favor it
// leaves behind allows donations (they buy the red pill at once after the next invitation).
const unlocksDonations = (d) => d.favor < d.favorNeeded && d.favor + d.favorGain >= d.favorNeeded;
// The install for donations costs about half an hour (reset, joining again, donating): not worth it
// when the red pill's own reputation is that close. rep / pillRep: Daedalus reputation now and asked for.
const DETOUR = 600e3; // reputation earned in the time the detour takes
const pillInReach = (d) => d.rep !== undefined && d.pillRep !== undefined && d.pillRep - d.rep <= DETOUR;

const STAT_KEYS = ['strength', 'defense', 'dexterity', 'agility', 'charisma'];
// What an augmentation adds to the five stats whose sum decides the infiltration target: the mean
// logarithm of their multipliers.
export const statGain = (stats) => STAT_KEYS.reduce((sum, key) => sum + Math.log(stats[key] ?? 1), 0) / STAT_KEYS.length;

const LIFT = 1.6; // times the infiltration reputation per second that pays for a reset
const FAVOR_LEFT = 20; // favor still missing below which the install for the donations comes soon anyway

// While Daedalus reputation is earned it is banked as favor by every install, so an install costs only
// the reset. It pays once, when the batch lifts the stats to a much better infiltration target (three
// quarters of the reputation come from there). lift: { now, then } reputation per second.
const liftsInfiltration = ({ names, daedalus, lift }) =>
  lift !== undefined && names.length > 0 && lift.then >= lift.now * LIFT && daedalus.favorNeeded - daedalus.favor - daedalus.favorGain >= FAVOR_LEFT;

// What an augmentation adds to the hacking multiplier, as a logarithm (they multiply).
export const hackingGain = (stats) => Math.log(stats.hacking ?? 1);
export const GOVERNOR_GAIN = Math.log(1.01); // one NeuroFlux level raises every multiplier by 1 %
const GOVERNOR_STEP = 1.14; // price and reputation requirement per level

// NeuroFlux levels that `money` and the faction's `rep` allow, from the current price and requirement.
export const governorLevels = ({ price, repReq, rep, money, step = PRICE_STEP, levels = 0 }) =>
  price > money || repReq > rep || levels >= GOVERNOR_MAX ? levels : governorLevels({ price: price * GOVERNOR_STEP * step, repReq: repReq * GOVERNOR_STEP, rep, money: money - price, step, levels: levels + 1 });

// names: augmentations queued or about to be bought; minutes since the last install;
const STAT_REACH = 600e3; // reputation the infiltrations may pay into other factions for the stats (about an hour)
const DETOUR_LEVEL = 2000; // hacking level from which Daedalus is close enough to prepare for it

// One step of statDetour: the augmentation that adds most per reputation still to earn joins.
const detourStep = ({ left, levels, spent, gain, reach }) => {
  const extra = (o) => Math.max(0, o.repReq - (levels[o.faction] ?? o.rep));
  const fits = left.filter((o) => spent + extra(o) <= reach);
  if (fits.length === 0) return null;
  const best = fits.toSorted((a, b) => b.stats / (extra(b) + 1) - a.stats / (extra(a) + 1))[0];
  return { left: left.filter((o) => o.name !== best.name), levels: { ...levels, [best.faction]: Math.max(levels[best.faction] ?? 0, best.repReq) }, spent: spent + extra(best), gain: gain + best.stats, reach };
};

// The reputation that would open the augmentations raising the infiltration stats: { gain (as
// statGain), levels: { faction: reputation to reach } }, with at most `reach` reputation in all.
// closed: factions the infiltrations cannot pay into (the gang's).
export const statDetour = ({ offers, owned, planned, closed = [], reach = STAT_REACH }) => {
  const ready = offers.filter((o) => o.rep >= o.repReq).map((o) => o.name);
  const wanted = offers.filter((o) => (o.stats ?? 0) > 0 && !closed.includes(o.faction) && ![...owned, ...planned, ...ready].includes(o.name));
  const nearest = [...new Set(wanted.map((o) => o.name))].map((name) => wanted.filter((o) => o.name === name).toSorted((a, b) => a.repReq - a.rep - (b.repReq - b.rep))[0]);
  const walk = (state) => {
    const next = detourStep(state);
    return next === null ? state : walk(next);
  };
  const { gain, levels } = walk({ left: nearest, levels: {}, spent: 0, gain: 0, reach });
  return { gain, levels };
};

// Whether the infiltrations pay those factions first: the stat augmentations would lift them to a
// better company (reached: { now, then } with the detour), the plan alone does not (lift), and
// Daedalus has invited or is about to. Its own reputation would be lost with that install anyway.
export const detours = ({ daedalus, levels, lift, reached, level, installed = 0, required = 0 }) => {
  if (Object.keys(levels).length === 0 || lift.then >= lift.now * LIFT || reached.then < reached.now * LIFT) return false;
  if (daedalus.favorNeeded - daedalus.favor - daedalus.favorGain < FAVOR_LEFT) return false;
  return daedalus.joined || (installed >= required && level >= DETOUR_LEVEL);
};

export const PENDING_GAIN = Math.log(1.05); // hacking multiplier an augmentation has to add to be waited for
const MONEY_REACH = 6; // times the money the augmentations that have their reputation may cost to be waited for
const REP_REACH = 250e3; // reputation still missing that is worth the wait (under an hour of infiltration)
const HOLD_LIMIT = 240; // game minutes since the last install after which nothing is waited for

// An install wipes the reputation with every faction. The hacking augmentations it would throw away:
// those of the faction the infiltrations pay into (`fed`) whose reputation is nearly earned.
// offers: [{ name, faction, hacking, rep, repReq }]; planned: names queued or about to be bought.
export const pendingAugs = ({ offers, owned, planned, fed }) => {
  const open = offers.filter((o) => o.faction === fed && o.name !== NFG && (o.hacking ?? 0) >= PENDING_GAIN && !owned.includes(o.name) && !planned.includes(o.name));
  return [...new Set(open.filter((o) => o.rep < o.repReq && o.repReq - o.rep <= REP_REACH).map((o) => o.name))];
};

// Whether to wait for money: `cost` is what the hacking augmentations that have their reputation cost
// together. An install without them throws their reputation away.
export const savesFor = ({ cost, money }) => cost > money && cost <= money * MONEY_REACH;

// Whether Daedalus counts as joined for the install rules: an install wipes the reputation that buys
// its red pill, but once the pill is installed nothing is lost there and the run waits for the
// hacking level alone. installed: names of the installed augmentations.
export const daedalusOpen = (joined, installed) => joined && !installed.includes(RED_PILL);

// daedalus: { joined, favor, favorGain, favorNeeded } or undefined;
// installed / required: augmentations installed and the number Daedalus asks for;
// gain: what the batch adds to the hacking multiplier (sum of hackingGain, NeuroFlux levels included).
// Every install wipes hacking experience, Stanek's charge, money and servers. While the number of
// augmentations counts, a batch is a number of them; after that the run waits for the hacking level,
// and a batch is a gain in its multiplier (less of it after a long window).
export const shouldInstall = ({ names, minutes, daedalus, installed = 0, required = 0, gain, lift, pending = [] }) => {
  if (names.includes(RED_PILL)) return true;
  if (daedalus?.joined) return (unlocksDonations(daedalus) && !pillInReach(daedalus)) || liftsInfiltration({ names, daedalus, lift });
  if (installed < required && installed + names.length >= required) return true;
  if (installed >= required && pending.length > 0 && minutes < HOLD_LIMIT) return false;
  const enough = minutes > PATIENCE ? MIN_GAIN / 2 : MIN_GAIN;
  const batch = installed < required || gain === undefined ? names.length >= BATCH : names.length > 0 && gain >= enough;
  return batch || SLOW.some((rule) => names.length >= rule.count && minutes > rule.minutes);
};

// What the other actions need to know: 'pending' (an install waits for the player to be free),
// 'hold' (the player earns Daedalus reputation), 'collect' (the number of augmentations Daedalus
// asks for is not reached, faction work brings them faster than grafting) or ''.
export const installState = ({ install, daedalus, installed = 0, queued = 0, required = 0 }) => {
  if (install) return 'pending';
  if (daedalus?.joined) return 'hold';
  return installed + queued < required ? 'collect' : '';
};

const MAX_GAP_MS = 30000; // real time; longer gaps mean the game was closed or the computer slept

// Game minutes since the last install: real time between two runs times the time compression.
// state: the previous result or null; reset: time stamp of the last install.
export const gameClock = ({ state, reset, now, speed, maxGapMs = MAX_GAP_MS }) => {
  if (state?.reset !== reset) return { reset, at: now, minutes: 0 };
  return { reset, at: now, minutes: state.minutes + (Math.min(now - state.at, maxGapMs) / 60000) * speed };
};

// An install throws away a graft in progress, so it waits for it; the red pill ends the BitNode and
// is worth more than any graft.
export const waitsForGraft = ({ names, grafting }) => grafting && !names.includes(RED_PILL);

// Stock positions are lost on install. running: the stock daemon runs; flag: its answer to a request
// to sell ('done'); value: what it says its open positions are worth ('0': nothing to sell).
export const stocksClear = ({ running, flag, value }) => !running || flag === 'done' || value === '0';
