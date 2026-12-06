// One-shot: founds the gang once the karma allows it, then recruits, equips, ascends and assigns.
import { MAX_MEMBERS, affordableGear, assignments, shouldAscend, shouldFight } from '../lib/gang.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const FACTION = 'Slum Snakes';
const KARMA = -54000;
const FORMULAS = 'Formulas.exe';
const GEAR_PART = 0.02;
const SKIPPED = ['Unassigned', 'Train Combat', 'Train Hacking', 'Train Charisma', 'Vigilante Justice', 'Territory Warfare', 'Ethical Hacking'];

const found = (ns) => {
  const karma = ns.heart.break();
  const ok = karma <= KARMA && ns.getPlayer().factions.includes(FACTION) && ns.gang.createGang(FACTION);
  ns.write(statusFile('gang'), statusText([['state', ok ? 'founded' : `waiting: karma ${Math.round(karma)} of ${KARMA}`]], Date.now()), 'w');
};

const equip = (ns, member, prices) => affordableGear(member, prices, ns.getServerMoneyAvailable('home'), GEAR_PART).filter((name) => ns.gang.purchaseEquipment(member.name, name)).length;

const manage = (ns) => {
  const g = ns.gang;
  while (g.canRecruitMember() && g.recruitMember(`g${g.getMemberNames().length}-${Date.now() % 1000}`));
  g.getMemberNames().filter((name) => shouldAscend(g.getAscensionResult(name))).forEach((name) => g.ascendMember(name));
  const prices = Object.fromEntries(g.getEquipmentNames().map((name) => [name, g.getEquipmentCost(name)]));
  const members = g.getMemberNames().map((name) => g.getMemberInformation(name));
  const bought = members.reduce((sum, m) => sum + equip(ns, m, prices), 0);
  const gang = g.getGangInformation();
  const tasks = g.getTaskNames().filter((name) => !SKIPPED.includes(name));
  const stats = Object.fromEntries(tasks.map((name) => [name, g.getTaskStats(name)]));
  const f = ns.fileExists(FORMULAS, 'home') ? ns.formulas.gang : null; // without Formulas.exe the base values of the task have to do
  const gains = (m, task) => (f === null ? { respect: stats[task].baseRespect, money: stats[task].baseMoney, wanted: stats[task].baseWanted } : { respect: f.respectGain(gang, m, stats[task]), money: f.moneyGain(gang, m, stats[task]), wanted: f.wantedLevelGain(gang, m, stats[task]) });
  const plan = assignments({ members, gang, gains, tasks });
  members.filter((m) => m.task !== plan[m.name]).forEach((m) => g.setMemberTask(m.name, plan[m.name]));
  const rivals = Object.entries(g.getAllGangInformation()).filter(([name, info]) => name !== gang.faction && info.territory > 0);
  const fight = gang.territory < 1 && members.length >= MAX_MEMBERS && shouldFight(rivals.map(([name]) => g.getChanceToWinClash(name)));
  g.setTerritoryWarfare(fight);
  return { gang, members, plan, bought, fight };
};

/** @param {NS} ns */
export const main = guarded('act/gang.js', async (ns) => {
  if (!ns.gang.inGang()) return found(ns);
  const { gang, members, plan, bought, fight } = manage(ns);
  const jobs = Object.values(plan).reduce((acc, task) => ({ ...acc, [task]: (acc[task] ?? 0) + 1 }), {});
  const rows = [
    ['members', `${members.length}/${MAX_MEMBERS}`],
    ['respect', Math.round(gang.respect)],
    ['money/s', Math.round(gang.moneyGainRate * 5)],
    ['wanted penalty', `${Math.round((1 - gang.wantedPenalty) * 100)} %`],
    ['territory', `${(gang.territory * 100).toFixed(1)} %${fight ? ' (at war)' : ''}`],
    ['gear bought', bought],
    ...Object.entries(jobs),
  ];
  ns.write(statusFile('gang'), statusText(rows, Date.now()), 'w');
});
