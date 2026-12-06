// One-shot: accepts Stanek's Gift when possible, fills it once and lists the fragments to charge.
import { BOOSTER, chargeable, placementOrder, spots } from '../lib/stanek.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const CHARGE_FILE = 'data/charge.txt'; // roots of the fragments the hack manager charges with idle threads
// Hacking skill, hack speed, hack power, grow power, reputation, Bladeburner, crime.
const TYPES = [6, 3, 4, 5, 14, 17, 16];
const MAX_BOOSTERS = 60;

const card = (ns, rows) => ns.write(statusFile('stanek'), statusText(rows, Date.now()), 'w');

// Greedy fill: stat fragments first, then boosters wherever one still fits.
const fill = (ns) => {
  const st = ns.stanek;
  const all = spots(st.giftWidth(), st.giftHeight());
  const put = (id) => {
    const spot = all.find(([x, y, rotation]) => st.canPlaceFragment(x, y, rotation, id));
    return spot !== undefined && st.placeFragment(spot[0], spot[1], spot[2], id);
  };
  const order = placementOrder(st.fragmentDefinitions(), TYPES);
  order.stats.forEach(put);
  for (let i = 0; i < MAX_BOOSTERS && order.boosters.some(put); i += 1);
};

/** @param {NS} ns */
export const main = guarded('act/stanek.js', async (ns) => {
  const st = ns.stanek;
  if (!st.acceptGift()) {
    ns.write(CHARGE_FILE, '[]', 'w');
    return card(ns, [['state', 'not accepted: only possible before the first augmentation of a BitNode']]);
  }
  if (st.activeFragments().length === 0) fill(ns);
  const active = st.activeFragments();
  const stats = active.filter((f) => f.type !== BOOSTER);
  ns.write(CHARGE_FILE, JSON.stringify(chargeable(active)), 'w');
  const mean = (key) => (stats.length === 0 ? 0 : stats.reduce((sum, f) => sum + f[key], 0) / stats.length);
  card(ns, [['fragments', `${stats.length} charged, ${active.length - stats.length} boosters`], ['mean charges', Math.round(mean('numCharge'))], ['mean strongest charge', ns.format.number(mean('highestCharge'))]]);
});
