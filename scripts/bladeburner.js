// Daemon: joins the Bladeburner division, spends skill points and runs the best action while
// the player is free (see data/player.txt, written by act/work.js).
import { bestCity, chooseAction, nextSkill } from './lib/blade.js';
import { statusFile, statusText } from './lib/status.js';
import { guarded } from './lib/guard.js';

const PLAYER_FILE = 'data/player.txt'; // 'free' when no other work needs the player
const CITIES = ['Sector-12', 'Aevum', 'Chongqing', 'New Tokyo', 'Ishima', 'Volhaven'];
const FACTION_RANK = 25;
const MAX_SKILLS = 50; // skill levels bought per update

const card = (ns, rows) => ns.write(statusFile('bladeburner'), statusText(rows, Date.now()), 'w');

const buySkills = (ns) => {
  const b = ns.bladeburner;
  const offers = () => b.getSkillNames().map((name) => ({ name, level: b.getSkillLevel(name), cost: b.getSkillUpgradeCost(name) }));
  for (let i = 0, pick = nextSkill(offers(), b.getSkillPoints()); i < MAX_SKILLS && pick !== null && b.upgradeSkill(pick); i += 1) pick = nextSkill(offers(), b.getSkillPoints());
};

const look = (ns) => {
  const b = ns.bladeburner;
  const rate = (type) => (name) => ({ type, name, chance: b.getActionEstimatedSuccessChance(type, name), count: b.getActionCountRemaining(type, name), rankGain: b.getActionRankGain(type, name), time: b.getActionTime(type, name) });
  const next = b.getNextBlackOp();
  const blackOp = next === null ? null : { name: next.name, chance: b.getActionEstimatedSuccessChance('Black Operations', next.name), rankOk: b.getRank() >= next.rank };
  return {
    stamina: b.getStamina(),
    hp: [ns.getPlayer().hp.current, ns.getPlayer().hp.max],
    chaos: b.getCityChaos(b.getCity()),
    current: b.getCurrentAction(),
    blackOp,
    actions: [...b.getContractNames().map(rate('Contracts')), ...b.getOperationNames().map(rate('Operations'))],
  };
};

const act = (ns) => {
  const b = ns.bladeburner;
  const city = bestCity(CITIES.map((name) => ({ name, population: b.getCityEstimatedPopulation(name) })), b.getCity());
  if (city !== b.getCity()) b.switchCity(city);
  const view = look(ns);
  const wanted = chooseAction(view);
  if (view.current?.type !== wanted.type || view.current?.name !== wanted.name) b.startAction(wanted.type, wanted.name);
  return `${wanted.name} in ${city}`;
};

/** @param {NS} ns */
export const main = guarded('bladeburner.js', async (ns) => {
  ns.disableLog('ALL');
  const b = ns.bladeburner;
  while (true) {
    if (!b.inBladeburner() && !b.joinBladeburnerDivision()) {
      card(ns, [['state', 'needs 100 in every combat stat to join']]);
      await ns.sleep(60000);
      continue;
    }
    if (b.getRank() >= FACTION_RANK) b.joinBladeburnerFaction();
    buySkills(ns);
    const free = ns.read(PLAYER_FILE) === 'free';
    const doing = free ? act(ns) : 'paused: the player works elsewhere';
    const next = b.getNextBlackOp();
    card(ns, [['action', doing], ['rank', Math.floor(b.getRank())], ['skill points', b.getSkillPoints()], ['next black op', next === null ? 'all done' : `${next.name} at rank ${next.rank}`]]);
    await b.nextUpdate();
  }
});
