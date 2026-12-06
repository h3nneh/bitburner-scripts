// Daemon: founds and runs the corporation (Agriculture, Tobacco, Chemical), takes investors,
// goes public, pays dividends and bribes factions. Needs about 1 TB of RAM.
import { statusFile, statusText } from './lib/status.js';
import { bribeFactions, develop, finance, improve } from './corp/growth.js';
import { CITIES, found, unlock, upgrade } from './corp/setup.js';
import { link, staff, supply } from './corp/site.js';
import { guarded } from './lib/guard.js';

const NAME = 'Claude Corp';
const SEED = 150e9;
const WANTED_FILE = 'data/wanted.txt'; // tells the stock daemon how much cash to keep free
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

const create = (ns) => {
  const c = ns.corporation;
  const check = c.canCreateCorporation(true);
  const money = ns.getServerMoneyAvailable('home');
  const done = check === 'Success' && money >= SEED && c.createCorporation(NAME, true);
  ns.write(WANTED_FILE, String(done || check !== 'Success' ? 0 : SEED * 1.05), 'w');
  card(ns, [['state', done ? 'founded' : check === 'Success' ? `waiting for ${ns.format.number(SEED)}` : `not possible: ${check}`]]);
};

const run = (ns, def, prices) => {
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
  const money = (value) => ns.format.number(value);
  const rows = [
    ['funds', money(corp.funds)],
    ['profit/s', money(corp.revenue - corp.expenses)],
    ['valuation', money(corp.valuation)],
    ['stage', corp.public ? `public, dividends ${money(corp.dividendEarnings)}/s` : `private, round ${c.getInvestmentOffer().round}, offer ${money(c.getInvestmentOffer().funds)}`],
    ['factions bribed', bribed],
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
  const prices = active.reduce((acc, def) => ({ ...acc, ...run(ns, def, memo.prices) }), {});
  if (ns.corporation.hasUnlock('Export')) ROUTES.forEach((route) => CITIES.forEach((city) => link(ns, route, city)));
  const round = ns.corporation.getInvestmentOffer().round;
  // Fresh money or a new division needs time to turn into value before investors are asked again.
  const age = active.length === memo.divisions && round === memo.round ? memo.age + 1 : 0;
  const offers = finance(ns, memo.offers, readiness(ns, active, age));
  report(ns, active, bribeFactions(ns));
  return { offers, prices, age, divisions: active.length, round };
};

/** @param {NS} ns */
export const main = guarded('corp.js', async (ns) => {
  ns.disableLog('ALL');
  let memo = { offers: [], prices: {}, age: 0, divisions: 0, round: 0 };
  while (true) {
    if (!ns.corporation.hasCorporation()) {
      create(ns);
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
