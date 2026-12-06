// Pure Bladeburner policy. No ns calls in here.

const REST = { type: 'General', name: 'Hyperbolic Regeneration Chamber' };
const general = (name) => ({ type: 'General', name });
const REST_BELOW = 0.5; // share of the stamina at which resting starts
const REST_UNTIL = 0.95;
const CHAOS_LIMIT = 50;
const SAFE = 0.8; // lowest success estimate accepted for contracts and operations
const BLACK_OP_SAFE = 0.95;
const FRAGILE_HP = 150; // maximum health below which a single failure can mean hospital
const UNSURE = 0.1; // spread of an estimate that calls for field analysis
const AVOIDED = ['Raid', 'Stealth Retirement Operation']; // they kill the population the other actions need

const resting = (current) => current?.name === REST.name;

const worth = (a) => (a.rankGain * a.chance[0]) / a.time;

// view: { stamina: [now, max], hp: [now, max] (of the player), chaos, current: { type, name } | null,
//         blackOp: { name, chance: [min, max], rankOk } | null,
//         actions: [{ type, name, chance: [min, max], count, rankGain, time }] }
export const chooseAction = (view) => {
  const hp = view.hp ?? [FRAGILE_HP, FRAGILE_HP]; // unknown health counts as sound
  const share = Math.min(view.stamina[0] / view.stamina[1], hp[0] / hp[1]); // the chamber restores both
  if (share < REST_BELOW || (resting(view.current) && share < REST_UNTIL)) return REST;
  if (view.chaos > CHAOS_LIMIT) return general('Diplomacy');
  const open = view.actions.filter((a) => a.count >= 1 && !AVOIDED.includes(a.name));
  if (open.some((a) => a.chance[1] - a.chance[0] > UNSURE)) return general('Field Analysis');
  if (view.blackOp?.rankOk && view.blackOp.chance[0] >= BLACK_OP_SAFE) return { type: 'Black Operations', name: view.blackOp.name };
  const safe = hp[1] < FRAGILE_HP ? BLACK_OP_SAFE : SAFE; // a failed action costs health: a weak player cannot afford one
  const pick = open.filter((a) => a.chance[0] >= safe).toSorted((a, b) => worth(b) - worth(a))[0];
  return pick === undefined ? general('Training') : { type: pick.type, name: pick.name };
};

// Skill weights: higher means bought earlier. Skills without a weight are never bought.
const WEIGHTS = { "Blade's Intuition": 3, Cloak: 2, 'Short-Circuit': 2, 'Digital Observer': 2, Overclock: 3, Reaper: 2, 'Evasive System': 2, Hyperdrive: 1, 'Hands of Midas': 0.5 };
const CAPS = { Overclock: 90 };

// skills: [{ name, level, cost }]. The affordable skill with the most weight per point, or null.
export const nextSkill = (skills, points) =>
  skills
    .filter((s) => WEIGHTS[s.name] !== undefined && s.level < (CAPS[s.name] ?? Infinity) && s.cost <= points)
    .toSorted((a, b) => WEIGHTS[b.name] / b.cost - WEIGHTS[a.name] / a.cost)[0]?.name ?? null;

const LOW_POPULATION = 1e9;

// cities: [{ name, population }]. Stays unless the current city has too few synthoids left.
export const bestCity = (cities, current) => {
  const here = cities.find((c) => c.name === current);
  if (here !== undefined && here.population >= LOW_POPULATION) return current;
  return cities.toSorted((a, b) => b.population - a.population)[0]?.name ?? current;
};
