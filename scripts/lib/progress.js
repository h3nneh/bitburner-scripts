// Pure decisions for programs, upgrades and faction membership. No ns calls in here.

export const PROGRAMS = ['BruteSSH.exe', 'FTPCrack.exe', 'relaySMTP.exe', 'HTTPWorm.exe', 'SQLInject.exe', 'Formulas.exe']; // Formulas.exe: free with Source-File 5, otherwise the gang and hacknet actions wait for it
const TOR_COST = 200000;
const TRAVEL_COST = 200000;
// City factions of different groups exclude each other until the next augmentation install.
const CITY_GROUPS = [['Sector-12', 'Aevum'], ['Chongqing', 'New Tokyo', 'Ishima'], ['Volhaven']];
const CITY_MONEY = { 'Sector-12': 15e6, Aevum: 40e6, Volhaven: 50e6, Chongqing: 20e6, 'New Tokyo': 20e6, Ishima: 30e6 };
const CITIES = CITY_GROUPS.flat();
const TIAN_DI_HUI = { name: 'Tian Di Hui', cities: CITY_GROUPS[1], money: 1e6, hacking: 50 };

// 'tor', a program name, or null when nothing is affordable or missing.
export const nextPurchase = ({ hasTor, owned, money, costOf }) => {
  if (!hasTor) return money >= TOR_COST ? 'tor' : null;
  const missing = PROGRAMS.find((name) => !owned.includes(name));
  return missing !== undefined && costOf(missing) <= money ? missing : null;
};

export const worthIt = (price, money, part) => Number.isFinite(price) && price <= money * part;

const groupOf = (faction) => CITY_GROUPS.find((group) => group.includes(faction));
const compatible = (faction, joined) => joined.filter((f) => CITIES.includes(f)).every((f) => groupOf(f) === groupOf(faction));

// Ordinary factions are always joined; city factions only if wanted and not excluded.
export const invitesToAccept = (invites, joined, wanted) =>
  invites.reduce((taken, faction) => {
    if (!CITIES.includes(faction)) return [...taken, faction];
    return wanted.includes(faction) && compatible(faction, [...joined, ...taken]) ? [...taken, faction] : taken;
  }, []);

// A city to travel to so that a wanted faction sends its invitation, or null.
export const cityToVisit = ({ money, joined, wanted, city, hacking }) => {
  const open = CITIES.filter((c) => wanted.includes(c) && !joined.includes(c) && compatible(c, joined) && money >= CITY_MONEY[c] + TRAVEL_COST);
  const first = open.find((c) => groupOf(c) === groupOf(open[0]) && c !== city);
  if (open.includes(city)) return null;
  if (first !== undefined) return first;
  const tdh = wanted.includes(TIAN_DI_HUI.name) && !joined.includes(TIAN_DI_HUI.name) && hacking >= TIAN_DI_HUI.hacking;
  if (!tdh || TIAN_DI_HUI.cities.includes(city) || money < TIAN_DI_HUI.money + TRAVEL_COST) return null;
  return TIAN_DI_HUI.cities[0];
};
