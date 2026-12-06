// Corporation glue: unlocks, upgrades and the founding of divisions with all their cities.
import { within } from '../lib/corp.js';

export const CITIES = ['Sector-12', 'Aevum', 'Chongqing', 'New Tokyo', 'Ishima', 'Volhaven'];
// [name, share of the funds it may cost]
const UNLOCKS = [['Smart Supply', 1], ['Export', 0.5], ['Market Research - Demand', 0.05], ['Market Data - Competition', 0.05], ['Shady Accounting', 0.02], ['Government Partnership', 0.02]];
const UPGRADES = [
  ['Smart Factories', 0.02],
  ['Smart Storage', 0.02],
  ['Wilson Analytics', 0.1],
  ['FocusWires', 0.01],
  ['Neural Accelerators', 0.01],
  ['Speech Processor Implants', 0.01],
  ['Nuoptimal Nootropic Injector Implants', 0.01],
  ['ABC SalesBots', 0.01],
  ['Project Insight', 0.01],
];
const MAX_LEVELS = 10; // per upgrade and cycle

// Runs a corporation call that throws when it is not possible; false in that case.
export const safely = (fn) => {
  try {
    fn();
    return true;
  } catch {
    return false;
  }
};

export const fundsOf = (ns) => ns.corporation.getCorporation().funds;

const EARLY = 1e12; // below these funds the corporation spends a larger share to get going
const EARLY_FACTOR = 5;
const MOST = 0.5;

// Whether `cost` fits into `part` of the funds; a young corporation may spend five times the part.
export const affordable = (ns, cost, part) => {
  const funds = fundsOf(ns);
  return within(cost, funds, Math.min(MOST, part * (funds < EARLY ? EARLY_FACTOR : 1)));
};

export const unlock = (ns) => {
  const c = ns.corporation;
  UNLOCKS.filter(([name, part]) => !c.hasUnlock(name) && (part >= 0.5 ? within(c.getUnlockCost(name), fundsOf(ns), part) : affordable(ns, c.getUnlockCost(name), part))).forEach(([name]) => safely(() => c.purchaseUnlock(name)));
};

export const upgrade = (ns) => {
  const c = ns.corporation;
  UPGRADES.forEach(([name, part]) => {
    for (let i = 0; i < MAX_LEVELS && affordable(ns, c.getUpgradeLevelCost(name), part); i += 1) c.levelUpgrade(name);
  });
};

// def: { name, industry, needs: funds from which the division is started,
//        cushion: multiple of a city's cost that must be in the funds before expanding }. True once it exists.
export const found = (ns, def) => {
  const c = ns.corporation;
  const corp = c.getCorporation();
  if (!corp.divisions.includes(def.name) && (corp.funds < def.needs || !safely(() => c.expandIndustry(def.industry, def.name)))) return false;
  const k = c.getConstants();
  CITIES.forEach((city) => {
    const present = () => c.getDivision(def.name).cities.includes(city);
    const spare = city === def.main ? 1 : def.cushion;
    if (!present() && fundsOf(ns) >= k.officeInitialCost * spare) safely(() => c.expandCity(def.name, city));
    if (present() && !c.hasWarehouse(def.name, city) && fundsOf(ns) >= k.warehouseInitialCost * spare) safely(() => c.purchaseWarehouse(def.name, city));
  });
  return true;
};
