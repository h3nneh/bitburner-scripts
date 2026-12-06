// Pure task choice for sleeves and for the idle player. No ns calls in here.

const TRAIN_UNTIL = 30; // combat level below which the gym beats crime (also the Slum Snakes requirement)
const GYM_MONEY = 1e6;
const STATS = [['strength', 'str'], ['defense', 'def'], ['dexterity', 'dex'], ['agility', 'agi']];
const RUNNING = { recover: 'RECOVERY', sync: 'SYNCHRO', crime: 'CRIME', gym: 'CLASS', faction: 'FACTION', company: 'COMPANY' };

// Shock only slows experience and reputation, not karma, and full recovery takes about 28 game hours,
// longer than a BitNode should last: a sleeve starts crime as soon as it can learn at all and takes
// jobs once the shock leaves it a useful share (it keeps falling at half speed while working).
const SHOCK_OK = 97;
const SHOCK_JOBS = 85;
const INFILTRATE = 'Infiltrate Synthoids'; // refills the contracts and operations of the player
const ANALYSIS = 'Field Analysis';

const weakest = (skills) => STATS.toSorted((a, b) => skills[a[0]] - skills[b[0]])[0];

// Gym for the weakest combat stat while it is low and money allows, otherwise crime.
const combatTask = (skills, money) => {
  const [name, short] = weakest(skills);
  if (skills[name] >= TRAIN_UNTIL) return { type: 'crime', crime: 'Homicide' };
  return money >= GYM_MONEY ? { type: 'gym', stat: short } : { type: 'crime', crime: 'Mug' };
};

// view: { sleeve: { shock, sync, skills }, index, karmaDone, money,
//         factions: names that need reputation, companies: names with a job that needs reputation }
export const sleeveTask = ({ sleeve, index, karmaDone, money, factions, companies = [] }) => {
  if (sleeve.shock > (karmaDone ? SHOCK_JOBS : SHOCK_OK)) return { type: 'recover' };
  if (sleeve.sync < 100) return { type: 'sync' };
  if (karmaDone && factions[index] !== undefined) return { type: 'faction', faction: factions[index] };
  const company = companies[index - factions.length];
  if (karmaDone && company !== undefined) return { type: 'company', company };
  return combatTask(sleeve.skills, money);
};

// What the player does when no faction needs work.
export const idleTask = ({ skills, money, karmaDone = false, companies = [] }) =>
  karmaDone && companies.length > 0 ? { type: 'company', company: companies[0] } : combatTask(skills, money);

// current: task object from the game (or null), wanted: task from sleeveTask.
export const sameTask = (current, wanted) => {
  if (wanted.type === 'blade') return wanted.action === INFILTRATE ? current?.type === 'INFILTRATE' : current?.type === 'BLADEBURNER' && current.actionName === wanted.action;
  if (current?.type !== RUNNING[wanted.type]) return false;
  if (wanted.type === 'crime') return current.crimeType === wanted.crime;
  if (wanted.type === 'gym') return current.classType === wanted.stat;
  if (wanted.type === 'faction') return current.factionName === wanted.faction;
  if (wanted.type === 'company') return current.companyName === wanted.company;
  return true;
};

const jobKey = (job) => `${job.type}:${job.faction ?? job.company}`;

// The job a sleeve already does, if it is one of the wanted ones.
const heldJob = (current, jobs) => jobs.find((job) => sameTask(current, job));

// Tasks for all sleeves at once. Each faction and company gets one sleeve at most (the game allows
// no more); a sleeve that already does wanted work keeps it, so nothing is swapped around.
// Sleeves left without a job support the player's Bladeburner work (blade: the player is a member).
// sleeves: [{ shock, sync, skills, current: running task or null }]
export const planSleeves = ({ sleeves, karmaDone, money, factions, companies, blade = false }) => {
  const spare = (s, used) => (karmaDone && blade ? { type: 'blade', action: used === 0 ? INFILTRATE : ANALYSIS } : sleeveTask({ sleeve: s, index: 0, karmaDone: false, money, factions: [] }));
  const able = (s) => s.shock <= (karmaDone ? SHOCK_JOBS : SHOCK_OK) && s.sync >= 100;
  const ranked = karmaDone ? [...factions.map((faction) => ({ type: 'faction', faction })), ...companies.map((company) => ({ type: 'company', company }))] : [];
  const jobs = ranked.slice(0, sleeves.filter(able).length); // only the most important jobs, one per sleeve
  const kept = sleeves.map((s) => (able(s) ? heldJob(s.current, jobs) : undefined));
  const taken = kept.filter((job) => job !== undefined).map(jobKey);
  const open = jobs.filter((job) => !taken.includes(jobKey(job)));
  return sleeves.reduce(
    (acc, s, i) => {
      if (!able(s)) return { ...acc, tasks: [...acc.tasks, sleeveTask({ sleeve: s, index: 0, karmaDone, money, factions: [] })] };
      if (kept[i] !== undefined) return { ...acc, tasks: [...acc.tasks, kept[i]] };
      const [next, ...rest] = acc.open;
      return next === undefined ? { ...acc, spare: acc.spare + 1, tasks: [...acc.tasks, spare(s, acc.spare)] } : { ...acc, open: rest, tasks: [...acc.tasks, next] };
    },
    { open, spare: 0, tasks: [] },
  ).tasks;
};
