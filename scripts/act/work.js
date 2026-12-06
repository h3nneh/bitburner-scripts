// One-shot: puts the player on the most useful work: faction reputation first, otherwise crime.
import { NFG } from '../lib/augs.js';
import { statusFile, statusText } from '../lib/status.js';
import { idleTask, sameTask } from '../lib/sleeves.js';
import { nextTier } from '../lib/infil.js';
import { chooseByWorth, chooseFaction, missingRep, nextRep, trainingTask, worthWorking, detourFaction } from '../lib/work.js';
import { guarded } from '../lib/guard.js';

const WORK_TYPES = ['hacking', 'field', 'security'];
const GYM = 'Powerhouse Gym';
const SCHOOL = 'Rothman University';
const COURSE = 'Leadership';
const DRILL_CITY = 'Sector-12'; // where both are
const DRILL_SHORT_S = 3600; // game time of training that faction work is given up for
const DRILL_LONG_S = 4 * 3600; // and that crime is given up for
const DRILL_FILE = 'data/drill.txt'; // 'gym' | 'course' | '': what the player trains, for the hashes (act/hacknet.js)
const COURSE_STAT = 'charisma';
const DRILL_MONEY = 5e6; // travelling and the fees must not eat the first money after an install
const REP_FILE = 'data/rep.txt'; // factions that still need reputation, for the sleeves
const MISSING_FILE = 'data/missing.txt'; // missing reputation per faction, for the corporation's bribes
const INSTALL_FILE = 'data/install.txt'; // 'collect' while the number of augmentations counts, from act/augs.js
const INFIL_FILE = 'data/infil.txt'; // faction that gets the reputation of the infiltrations (infil.js)
const WORTH_FILE = 'data/worth.txt'; // { augmentation: worth }, from act/augs.js
const DETOUR_FILE = 'data/detour.txt'; // { faction: reputation } the infiltrations pay first, from act/augs.js
const GANG_FILE = 'data/gang.txt'; // the gang's faction (the infiltrations cannot pay into it), for act/augs.js
const INFIL_SCRIPT = 'infil.js';
const FOCUS = false;

const gangFaction = (ns) => (ns.gang.inGang() ? [ns.gang.getGangInformation().faction] : []);

const workFor = (ns, faction, current) => {
  if (current?.type === 'FACTION' && current.factionName === faction) return true;
  return WORK_TYPES.some((type) => ns.singularity.workForFaction(faction, type, FOCUS));
};

const GANG_KARMA = -54000;
const JOBS_FILE = 'data/jobs.txt';
const PLAYER_FILE = 'data/player.txt'; // 'free' when the Bladeburner daemon may use the player
const SIMULACRUM = "The Blade's Simulacrum";

// Company work, gym or crime while no faction needs the player; returns a label for the status.
const idle = (ns, current, karmaDone) => {
  const player = ns.getPlayer();
  const task = idleTask({ skills: player.skills, money: player.money, karmaDone, companies: JSON.parse(ns.read(JOBS_FILE) || '[]') });
  const label = `${task.type} ${task.company ?? task.stat ?? task.crime}`;
  if (sameTask(current, task)) return label;
  if (task.type === 'company' && ns.singularity.workForCompany(task.company, FOCUS)) return label;
  if (task.type === 'gym' && player.city === 'Sector-12') ns.singularity.gymWorkout(GYM, task.stat, FOCUS);
  else ns.singularity.commitCrime(task.crime ?? 'Homicide', FOCUS);
  return label;
};

const DRILL_STATS = [['strength', 'str'], ['defense', 'def'], ['dexterity', 'dex'], ['agility', 'agi'], ['charisma', 'cha']];

// Stats open the infiltration targets, and those bring most of the reputation: while the next
// better target is within reach, the player trains for it. Returns a label, or null when no
// training is wanted or possible.
const drill = (ns, player, current, limit) => {
  const sum = DRILL_STATS.reduce((total, [name]) => total + player.skills[name], 0);
  const tier = nextTier({ stats: sum, intelligence: player.skills.intelligence });
  if (tier === null || player.money < DRILL_MONEY) return null;
  const stats = DRILL_STATS.map(([name, short]) => ({ name, short, skill: player.skills[name], exp: player.exp[name], expMult: player.mults[`${name}_exp`] }));
  const task = trainingTask({ stats, goal: tier.stats, limit });
  if (task === null) return null;
  const label = `training ${task.name} for ${tier.name} (${sum}/${tier.stats})`;
  const course = task.stat === 'cha' ? COURSE : task.stat;
  if (current?.type === 'CLASS' && current.classType === course) return label;
  if (player.city !== DRILL_CITY && !ns.singularity.travelToCity(DRILL_CITY)) return null;
  const started = task.stat === 'cha' ? ns.singularity.universityCourse(SCHOOL, COURSE, FOCUS) : ns.singularity.gymWorkout(GYM, task.stat, FOCUS);
  return started ? label : null;
};

/** @param {NS} ns */
export const main = guarded('act/work.js', async (ns) => {
  const sing = ns.singularity;
  const owned = sing.getOwnedAugmentations(true);
  const worthOf = JSON.parse(ns.read(WORTH_FILE) || '{}');
  const wanted = (faction) => sing.getAugmentationsFromFaction(faction).filter((aug) => aug !== NFG && !owned.includes(aug));
  const factions = ns.getPlayer().factions.map((name) => ({ name, rep: sing.getFactionRep(name), goals: wanted(name).map((aug) => sing.getAugmentationRepReq(aug)), worths: wanted(name).map((aug) => worthOf[aug] ?? 0) }));
  const excluded = gangFaction(ns);
  const collect = ns.read(INSTALL_FILE) === 'collect';
  const need = collect ? nextRep : missingRep;
  const choice = chooseFaction(factions, excluded, collect);
  const current = sing.getCurrentWork();
  const blade = ns.bladeburner.inBladeburner();
  const simulacrum = sing.getOwnedAugmentations(false).includes(SIMULACRUM);
  const karmaDone = ns.gang.inGang() || ns.heart.break() <= GANG_KARMA;
  // Without the Simulacrum Bladeburner needs the player: it gets them once the gang supplies the augmentations.
  const grafting = current?.type === 'GRAFTING'; // act/graft.js started it; it must not be interrupted
  const handOver = grafting || (blade && !simulacrum && karmaDone && (choice === null || ns.gang.inGang()));
  const infiltrating = ns.isRunning(INFIL_SCRIPT, 'home');
  // Training costs nothing where the player would only commit crimes; faction work is given up for
  // it only when the next target is close.
  const needed = !handOver && worthWorking({ choice, karmaDone, infiltrating });
  const drilling = handOver || !infiltrating ? null : drill(ns, ns.getPlayer(), current, needed ? DRILL_SHORT_S : DRILL_LONG_S);
  ns.write(DRILL_FILE, drilling === null ? '' : drilling.includes(COURSE_STAT) ? 'course' : 'gym', 'w');
  const working = needed && drilling === null && workFor(ns, choice.name, current);
  const label = drilling ?? (working ? `faction work for ${choice.name}` : grafting ? `grafting ${current.augmentation}` : handOver ? 'bladeburner' : idle(ns, current, karmaDone));
  ns.write(PLAYER_FILE, (handOver && !grafting) || (blade && simulacrum) ? 'free' : 'busy', 'w');
  const taken = working ? choice.name : undefined;
  const others = factions.filter((f) => f.name !== taken && chooseFaction([f], excluded) !== null).toSorted((a, b) => need(a) - need(b));
  ns.write(REP_FILE, JSON.stringify(others.map((f) => f.name)), 'w');
  const detour = detourFaction(JSON.parse(ns.read(DETOUR_FILE) || '{}'), factions.filter((f) => !excluded.includes(f.name)));
  ns.write(GANG_FILE, excluded[0] ?? '', 'w');
  ns.write(INFIL_FILE, detour ?? (collect ? chooseFaction(factions, excluded, true) : chooseByWorth(factions, excluded))?.name ?? '', 'w');
  ns.write(MISSING_FILE, JSON.stringify(factions.filter((f) => !excluded.includes(f.name)).map((f) => ({ name: f.name, missing: missingRep(f) }))), 'w');
  const rows = [['player', label], ['karma', Math.round(ns.heart.break())], ...factions.filter((f) => missingRep(f) > 0).toSorted((a, b) => missingRep(a) - missingRep(b)).map((f) => [f.name, `${Math.round(f.rep)} rep, ${Math.round(missingRep(f))} missing`])];
  ns.write(statusFile('work'), statusText(rows, Date.now()), 'w');
});
