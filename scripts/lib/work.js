// Pure choice of what the player works on. No ns calls in here.

// Factions that take no work and no reputation from infiltrations.
export const NO_WORK = ['Bladeburners', 'Church of the Machine God', 'Shadows of Anarchy'];
const FIRST = 'Daedalus'; // its red pill ends the BitNode, so it never waits behind other factions

// faction: { name, rep, goals: reputation requirements of the augmentations still wanted }
export const missingRep = (faction) => Math.max(0, Math.max(0, ...faction.goals) - faction.rep);

// The reputation missing for the cheapest augmentation the faction does not offer yet.
export const nextRep = (faction) => {
  const above = faction.goals.filter((goal) => goal > faction.rep);
  return above.length === 0 ? 0 : Math.min(...above) - faction.rep;
};

// The faction that needs the least reputation to offer everything wanted, or null. collect: the
// number of augmentations counts, so the faction with the cheapest next augmentation comes first.
export const chooseFaction = (factions, excluded = [], collect = false) => {
  const need = collect ? nextRep : missingRep;
  const open = factions.filter((f) => !NO_WORK.includes(f.name) && !excluded.includes(f.name) && missingRep(f) > 0);
  return open.find((f) => f.name === FIRST) ?? open.toSorted((a, b) => need(a) - need(b))[0] ?? null;
};

// faction.worths: what each augmentation of `goals` is worth (see worth in lib/augs.js), same order.
// The best ratio of the worth a reputation level opens to the reputation still missing for it.
export const worthPerRep = (faction) => {
  const worths = faction.worths ?? [];
  const opened = (level) => faction.goals.reduce((sum, goal, index) => (goal > faction.rep && goal <= level ? sum + (worths[index] ?? 0) : sum), 0);
  return Math.max(0, ...faction.goals.filter((goal) => goal > faction.rep).map((level) => opened(level) / (level - faction.rep)));
};

// Where reputation pays most once the number of augmentations no longer counts: the faction with
// the most worth per reputation, or the one with the cheapest next augmentation when no worth is known.
export const chooseByWorth = (factions, excluded = []) => {
  const open = factions.filter((f) => !NO_WORK.includes(f.name) && !excluded.includes(f.name) && missingRep(f) > 0);
  const best = open.toSorted((a, b) => worthPerRep(b) - worthPerRep(a))[0];
  if (best === undefined || worthPerRep(best) === 0) return chooseFaction(factions, excluded, true);
  return open.find((f) => f.name === FIRST) ?? best;
};

// levels: { faction: reputation to reach } (statDetour in lib/augs.js). The joined faction that still
// lacks its level and is nearest to it, or null.
export const detourFaction = (levels, factions) => {
  const open = factions.filter((f) => !NO_WORK.includes(f.name) && levels[f.name] !== undefined && f.rep < levels[f.name]);
  return open.toSorted((a, b) => levels[a.name] - a.rep - (levels[b.name] - b.rep))[0]?.name ?? null;
};

// Whether the player should work for the chosen faction. Infiltrations bring reputation many times
// faster than faction work, so until the gang exists the player's time goes into karma instead.
export const worthWorking = ({ choice, karmaDone, infiltrating }) => choice !== null && (!infiltrating || karmaDone || choice.name === FIRST);

// Skill level = M·(32·ln(exp + 534.6) − 200), M being the level multiplier (BitNode included).
const BASE_EXP = 534.6;
const bracket = (exp) => Math.max(1, 32 * Math.log(exp + BASE_EXP) - 200);
const TRAIN_RATE = 10; // experience per game second of the best gym or course, before the player's multiplier
const TRAIN_LIMIT_S = 3600; // game time the training may take; beyond that the stats come too slowly to pay
const TRAIN_STEP_S = 60;

// stats: [{ name, short, skill, exp, expMult }] (the stats that open infiltration targets);
// goal: the sum of their levels that is wanted. The stat to train now, as { stat, name }: the one a
// second of training raises most (levels grow with the logarithm of the experience, so that changes).
// null when the goal is reached or cannot be reached within `limit` seconds of such training.
export const trainingTask = ({ stats, goal, rate = TRAIN_RATE, limit = TRAIN_LIMIT_S }) => {
  const start = stats.map((s) => ({ ...s, m: s.skill / bracket(s.exp), gained: 0 }));
  const levelOf = (s) => s.m * bracket(s.exp + s.gained);
  const sumOf = (list) => list.reduce((sum, s) => sum + levelOf(s), 0);
  if (sumOf(start) >= goal) return null;
  const gainOf = (s) => s.m * bracket(s.exp + s.gained + rate * s.expMult * TRAIN_STEP_S) - levelOf(s);
  const best = (list) => list.reduce((top, s) => (gainOf(s) > gainOf(top) ? s : top));
  const trained = (list) => list.map((s) => (s === best(list) ? { ...s, gained: s.gained + rate * s.expMult * TRAIN_STEP_S } : s));
  const reached = Array.from({ length: Math.ceil(limit / TRAIN_STEP_S) }).reduce((list) => (sumOf(list) >= goal ? list : trained(list)), start);
  if (sumOf(reached) < goal) return null;
  const first = best(start);
  return { stat: first.short, name: first.name };
};
