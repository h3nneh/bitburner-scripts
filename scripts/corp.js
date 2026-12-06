// Daemon: founds and runs the corporation (Agriculture, Tobacco, Chemical), takes investors,
// goes public, pays dividends and bribes factions. Needs about 730 GB of RAM.
// Runs only where a corporation can pay back (see corpVerdict); elsewhere it reports why and exits.
import { addBribed, corpStage, corpVerdict, short } from './lib/corp.js';
import { statusFile, statusText } from './lib/status.js';
import { bribeFactions, develop, finance, improve } from './corp/growth.js';
import { CITIES, found, unlock, upgrade } from './corp/setup.js';
import { link, staff, supply } from './corp/site.js';
import { guarded } from './lib/guard.js';

const NAME = 'Claude Corp';
const SEED = 150e9;
const WANTED_FILE = 'data/wanted.txt'; // tells the stock daemon how much cash to keep free
const RUNS_FILE = 'data/runs.txt'; // finished BitNodes, written by act/destroy.js
const BRIBED_FILE = 'data/corpbribe.txt'; // { reset, rep } reputation bribed in this BitNode
const BRIBE_AT = 100e12; // valuation from which the game allows bribes (constant bribeThreshold)
const MAIN = 'Sector-12';
const DIVISIONS = [
  { name: 'Agri', industry: 'Agriculture', needs: 40e9, cushion: 2, products: false, main: MAIN },
  { name: 'Tob', industry: 'Tobacco', needs: 60e9, cushion: 10, products: true, main: MAIN },
  { name: 'Chem', industry: 'Chemical', needs: 400e9, cushion: 5, products: false, main: MAIN },
];
const ROUTES = [
  { from: 'Agri', to: 'Tob', material: 'Plants' },
  { from: 'Agri', to: 'Chem', material: 'Plants' },
  { from: 'Chem', to: 'Agri', material: 'Chemicals' },
];

const card = (ns, rows) => ns.write(statusFile('corp'), statusText(rows, Date.now()), 'w');

// What the corporation has given the player in this BitNode: net money (dividends and share
// sales minus the seed) and reputation bribed.
const contribution = (ns, bribed) => ['contributed', `${short(ns.getMoneySources().sinceStart.corporation ?? 0)} money net, ${short(bribed.rep)} reputation bribed`];

const loadBribed = (ns) => addBribed(JSON.parse(ns.read(BRIBED_FILE) || 'null'), ns.getResetInfo().lastNodeReset, 0);

const create = (ns, bribed) => {
  const c = ns.corporation;
  const check = c.canCreateCorporation(true);
  const money = ns.getServerMoneyAvailable('home');
  const done = check === 'Success' && money >= SEED && c.createCorporation(NAME, true);
  ns.write(WANTED_FILE, String(done || check !== 'Success' ? 0 : SEED * 1.05), 'w');
  const { stage, waits } = corpStage(null, { seed: SEED });
  card(ns, [['stage', done ? 'founded' : stage], ['waits for', check === 'Success' ? waits : `nothing, not possible: ${check}`], contribution(ns, bribed)]);
};

const operate = (ns, def, prices) => {
  const c = ns.corporation;
  const data = c.getIndustryData(def.industry);
  c.getDivision(def.name).cities.forEach((city) => {
    staff(ns, def, city);
    supply(ns, def, city, data);
  });
  improve(ns, def);
  return def.products ? develop(ns, def, prices) : {};
};

const report = (ns, active, bribed) => {
  const c = ns.corporation;
  const corp = c.getCorporation();
  const offer = c.getInvestmentOffer();
  const money = (value) => ns.format.number(value);
  const { stage, waits } = corpStage({ public: corp.public, round: offer.round, valuation: corp.valuation }, { bribeAt: BRIBE_AT });
  const rows = [
    ['stage', corp.public ? `${stage}, dividends ${money(corp.dividendEarnings)}/s` : `${stage}, offer ${money(offer.funds)}`],
    ['waits for', waits],
    contribution(ns, bribed),
    ['funds', money(corp.funds)],
    ['profit/s', money(corp.revenue - corp.expenses)],
    ['valuation', money(corp.valuation)],
    ['own shares', `${Math.round((corp.numShares / corp.totalShares) * 100)} %`],
    ...active.map((def) => [def.name, `${c.getDivision(def.name).cities.length} cities, ${money(c.getDivision(def.name).lastCycleRevenue - c.getDivision(def.name).lastCycleExpenses)}/s${def.products ? `, ${c.getDivision(def.name).products.length} products` : ''}`]),
  ];
  card(ns, rows);
};

const MATURE = 100; // cycles a division set has to run before investors are asked

// Investors come when the current divisions have matured; the listing waits for the first product.
const readiness = (ns, active, age) => {
  const c = ns.corporation;
  const products = active.filter((def) => def.products).flatMap((def) => c.getDivision(def.name).products.map((name) => c.getProduct(def.name, def.main, name)));
  return { invest: age >= MATURE, listing: products.some((p) => p.developmentProgress >= 100) };
};

const step = (ns, memo) => {
  unlock(ns);
  const active = DIVISIONS.filter((def) => found(ns, def));
  upgrade(ns);
  const prices = active.reduce((acc, def) => ({ ...acc, ...operate(ns, def, memo.prices) }), {});
  if (ns.corporation.hasUnlock('Export')) ROUTES.forEach((route) => CITIES.forEach((city) => link(ns, route, city)));
  const round = ns.corporation.getInvestmentOffer().round;
  // Fresh money or a new division needs time to turn into value before investors are asked again.
  const age = active.length === memo.divisions && round === memo.round ? memo.age + 1 : 0;
  const offers = finance(ns, memo.offers, readiness(ns, active, age));
  const rep = bribeFactions(ns);
  const bribed = addBribed(memo.bribed, memo.bribed.reset, rep);
  if (rep > 0) ns.write(BRIBED_FILE, JSON.stringify(bribed), 'w');
  report(ns, active, bribed);
  return { offers, prices, age, divisions: active.length, round, bribed };
};

// Exits when the corporation cannot pay back in this BitNode: frees its RAM and the stock daemon's cash.
const worthless = (ns, bribed) => {
  const verdict = corpVerdict({ node: ns.getResetInfo().currentNode, runs: JSON.parse(ns.read(RUNS_FILE) || '[]') });
  if (verdict.worth) return false;
  ns.write(WANTED_FILE, '0', 'w');
  card(ns, [['stage', ns.corporation.hasCorporation() ? 'off, left alone' : 'off, not founded'], ['why', verdict.reason], contribution(ns, bribed)]);
  return true;
};

/** @param {NS} ns */
export const main = guarded('corp.js', async (ns) => {
  ns.disableLog('ALL');
  const bribed = loadBribed(ns);
  if (worthless(ns, bribed)) return;
  let memo = { offers: [], prices: {}, age: 0, divisions: 0, round: 0, bribed };
  while (true) {
    if (!ns.corporation.hasCorporation()) {
      create(ns, bribed);
      await ns.sleep(30000);
      continue;
    }
    if ((await ns.corporation.nextUpdate()) !== 'START') continue;
    try {
      memo = step(ns, memo);
    } catch (error) {
      card(ns, [['error', String(error?.message ?? error).slice(0, 300)]]);
    }
  }
});
