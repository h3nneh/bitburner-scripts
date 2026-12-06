// Corporation glue for one city of a division: employees, warehouse, sales and exports.
import { RATIOS, boostPurchases, boostTargets, nextHire } from '../lib/corp.js';
import { affordable, safely } from './setup.js';

const GROW = 3; // employees per office upgrade
const MAX_GROWS = 20;
const PARTY = 500000; // per employee
const LOW = 95; // energy and morale below this get tea and a party
const FULL = 0.85;
const BOOST_PART = 0.5; // share of the warehouse for boost materials
const BOOSTS = { Hardware: 'hardwareFactor', 'Real Estate': 'realEstateFactor', Robots: 'robotFactor', 'AI Cores': 'aiCoreFactor' };
const EXPORT_AMOUNT = '(IPROD+IINV/10)*(-1)';

const ratiosFor = (def, city) => (def.products ? (city === def.main ? RATIOS.product : RATIOS.support) : RATIOS.material);

export const staff = (ns, def, city) => {
  const c = ns.corporation;
  const part = def.products && city === def.main ? 0.1 : 0.02;
  for (let i = 0; i < MAX_GROWS && affordable(ns, c.getOfficeSizeUpgradeCost(def.name, city, GROW), part); i += 1) c.upgradeOfficeSize(def.name, city, GROW);
  const office = c.getOffice(def.name, city);
  Array.from({ length: office.size - office.numEmployees }).reduce((jobs) => {
    const job = nextHire(jobs, ratiosFor(def, city));
    return c.hireEmployee(def.name, city, job) ? { ...jobs, [job]: (jobs[job] ?? 0) + 1 } : jobs;
  }, office.employeeJobs);
  if (office.avgEnergy < LOW) c.buyTea(def.name, city);
  if (office.avgMorale < LOW) c.throwParty(def.name, city, PARTY);
};

const buyBoosts = (ns, def, city, data) => {
  const c = ns.corporation;
  const names = Object.keys(BOOSTS);
  const factors = Object.fromEntries(names.map((name) => [name, data[BOOSTS[name]] ?? 0]));
  const sizes = Object.fromEntries(names.map((name) => [name, c.getMaterialData(name).size]));
  const stored = Object.fromEntries(names.map((name) => [name, c.getMaterial(def.name, city, name).stored]));
  const space = c.getWarehouse(def.name, city).size * BOOST_PART;
  boostPurchases(boostTargets(space, factors, sizes), stored).forEach(({ name, amount }) => {
    const wh = c.getWarehouse(def.name, city);
    const fitting = Math.min(amount, Math.floor(((wh.size - wh.sizeUsed) * 0.8) / sizes[name]));
    const cost = fitting * c.getMaterial(def.name, city, name).marketPrice;
    if (fitting > 0 && affordable(ns, cost, 0.1)) safely(() => c.bulkPurchase(def.name, city, name, fitting));
  });
};

export const supply = (ns, def, city, data) => {
  const c = ns.corporation;
  if (!c.hasWarehouse(def.name, city)) return;
  const wh = c.getWarehouse(def.name, city);
  if (wh.sizeUsed > wh.size * FULL && affordable(ns, c.getUpgradeWarehouseCost(def.name, city, 1), 0.05)) c.upgradeWarehouse(def.name, city, 1);
  if (!wh.smartSupplyEnabled && c.hasUnlock('Smart Supply')) c.setSmartSupply(def.name, city, true);
  buyBoosts(ns, def, city, data);
  const ta2 = c.hasResearched(def.name, 'Market-TA.II');
  (data.producedMaterials ?? []).forEach((name) => {
    c.sellMaterial(def.name, city, name, 'MAX', 'MP');
    if (ta2) c.setMaterialMarketTA2(def.name, city, name, true);
  });
};

// route: { from, to, material }, both divisions in the same city.
export const link = (ns, route, city) => {
  const c = ns.corporation;
  const ready = [route.from, route.to].every((name) => c.getCorporation().divisions.includes(name) && c.getDivision(name).cities.includes(city) && c.hasWarehouse(name, city));
  if (!ready) return;
  const exists = c.getMaterial(route.from, city, route.material).exports.some((e) => e.division === route.to && e.city === city);
  if (!exists) safely(() => c.exportMaterial(route.from, city, route.to, city, route.material, EXPORT_AMOUNT));
};
