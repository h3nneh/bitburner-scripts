// Pure gang management policy (combat gang). No ns calls in here.

export const MAX_MEMBERS = 12;
const TRAIN_LEVEL = 600; // members below this strength train
const ASCEND_GAIN = 1.5; // ascend when a combat multiplier would grow by this factor
const WANTED_PENALTY = 0.9; // below this share of income the wanted level gets reduced
const WANTED_FLOOR = 10;
const FIGHT_ODDS = 0.6;
const COMBAT = ['str', 'def', 'dex', 'agi'];

const best = (m, tasks, gains, key) => tasks.toSorted((a, b) => gains(m, b)[key] - gains(m, a)[key])[0];

// members: member infos, gang: gang info, gains(member, task) -> { respect, money, wanted },
// tasks: the earning task names. Returns { memberName: taskName }.
export const assignments = ({ members, gang, gains, tasks }) => {
  const full = members.length >= MAX_MEMBERS;
  const ready = members.filter((m) => m.str >= TRAIN_LEVEL).toSorted((a, b) => b.str - a.str);
  const calming = gang.wantedPenalty < WANTED_PENALTY && gang.wantedLevel > WANTED_FLOOR ? Math.ceil(ready.length / 4) : 0;
  const earners = ready.slice(0, ready.length - calming);
  const jobOf = (m, index) => {
    if (!ready.includes(m)) return 'Train Combat';
    if (!earners.includes(m)) return 'Vigilante Justice';
    if (full && gang.territory < 1 && index % 2 === 1) return 'Territory Warfare';
    return best(m, tasks, gains, full ? 'money' : 'respect');
  };
  return Object.fromEntries(members.map((m) => [m.name, jobOf(m, earners.indexOf(m))]));
};

// result: what ascending would do to the multipliers (undefined if not possible).
export const shouldAscend = (result) => result !== undefined && COMBAT.some((stat) => result[stat] >= ASCEND_GAIN);

// Equipment the member lacks and that costs at most `part` of the money, cheapest first.
export const affordableGear = (member, prices, money, part) =>
  Object.entries(prices)
    .filter(([name, price]) => !member.upgrades.includes(name) && !member.augmentations.includes(name) && price <= money * part)
    .toSorted((a, b) => a[1] - b[1])
    .map(([name]) => name);

// chances: win chance against every rival gang that still holds territory.
export const shouldFight = (chances) => chances.length > 0 && chances.every((chance) => chance >= FIGHT_ODDS);
