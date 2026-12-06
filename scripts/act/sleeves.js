// One-shot: gives every sleeve its task and buys cheap sleeve augmentations.
import { planSleeves, sameTask } from '../lib/sleeves.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const GYM = 'Powerhouse Gym';
const WORK_TYPES = ['hacking', 'field', 'security'];
const GANG_KARMA = -54000;
const AUG_PART = 0.01; // a sleeve augmentation may cost this share of the money
const REP_FILE = 'data/rep.txt';
const JOBS_FILE = 'data/jobs.txt';

const apply = (ns, index, task) => {
  const s = ns.sleeve;
  if (task.type === 'recover') return s.setToShockRecovery(index);
  if (task.type === 'sync') return s.setToSynchronize(index);
  if (task.type === 'gym') return s.setToGymWorkout(index, GYM, task.stat);
  if (task.type === 'crime') return s.setToCommitCrime(index, task.crime);
  if (task.type === 'company') return s.setToCompanyWork(index, task.company);
  if (task.type === 'blade') return s.setToBladeburnerAction(index, task.action);
  return WORK_TYPES.some((type) => s.setToFactionWork(index, task.faction, type));
};

// The game throws when a task is not possible (e.g. another sleeve still holds the job): false then.
const assign = (ns, index, task) => {
  try {
    return apply(ns, index, task);
  } catch {
    return false;
  }
};

const buyAugs = (ns, index, sleeve) => {
  if (sleeve.shock > 0) return 0;
  const cheap = ns.sleeve.getSleevePurchasableAugs(index).filter((aug) => aug.cost <= ns.getServerMoneyAvailable('home') * AUG_PART);
  return cheap.filter((aug) => ns.sleeve.purchaseSleeveAug(index, aug.name)).length;
};

/** @param {NS} ns */
export const main = guarded('act/sleeves.js', async (ns) => {
  const factions = JSON.parse(ns.read(REP_FILE) || '[]');
  const jobs = JSON.parse(ns.read(JOBS_FILE) || '[]');
  const companies = [...jobs.slice(1), ...jobs.slice(0, 1)]; // the player takes the first one
  const karmaDone = ns.gang.inGang() || ns.heart.break() <= GANG_KARMA;
  const indexes = Array.from({ length: ns.sleeve.getNumSleeves() }, (_, i) => i);
  const sleeves = indexes.map((i) => ({ ...ns.sleeve.getSleeve(i), current: ns.sleeve.getTask(i) }));
  const plan = planSleeves({ sleeves, karmaDone, money: ns.getServerMoneyAvailable('home'), factions, companies, blade: ns.bladeburner.inBladeburner() });
  const labels = indexes.map((i) => {
    const task = plan[i];
    const ok = sameTask(sleeves[i].current, task) || assign(ns, i, task);
    const bought = buyAugs(ns, i, sleeves[i]);
    return `${task.type} ${task.crime ?? task.faction ?? task.company ?? task.stat ?? task.action ?? ''}${ok ? '' : ' (refused)'}${bought > 0 ? ` (+${bought} augs)` : ''}`.trim();
  });
  const groups = [...new Set(labels)].map((label) => [label, `sleeve ${indexes.filter((i) => labels[i] === label).join(', ')}`]);
  const rows = [...groups, ['strength', sleeves.map((s) => Math.round(s.skills.strength)).join(' ')]];
  ns.write(statusFile('sleeves'), statusText(rows, Date.now()), 'w');
});
