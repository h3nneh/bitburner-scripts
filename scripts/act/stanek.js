// One-shot: accepts Stanek's Gift, lays out the board (stored in lib/stanekboards.js, else searched
// once), charges the fragment that gains most from the free RAM of home (the biggest single charge
// sets the record the effect grows with) and lists the fragments the hack manager charges.
import { WEIGHTS, REFERENCE, addSample, chargeList, coreBonus, fragmentEffects, nodePowerOf, pickCharge, typeEffect } from '../lib/stanek.js';
import { boardFor } from '../lib/stanekboards.js';
import { sameLayout, searchLayout, validLayout } from '../lib/staneklayout.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const CHARGE_FILE = 'data/charge.txt'; // roots of the fragments the hack manager charges, in turn
const LAYOUT_FILE = 'data/stanek-layout.txt'; // { size, fragments } searched for a size without a stored board
const HISTORY_FILE = 'data/stanek-history.txt'; // [[BitNode min, install min, hacking x, speed x, record]]
const HOME_FILE = 'data/home.txt'; // { cores } from act/home.js
const CLOCK_FILE = 'data/clock.txt'; // game minutes since the install, from act/augs.js
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game minutes in this BitNode, from main.js
const CHARGER = 'w/charge.js';
const CHARGER_RAM = 2;
const HOME_KEEP = 0.05; // share of home RAM a charge leaves to the others
const HOME_CHARGES = 4; // charges from home per run at most, one game second each
const POLL_MS = 100;
const SEARCH = { rounds: 400, elite: 2 }; // in-game search, about a second
const SAMPLE_MIN = 2;
const SAMPLES = 3000;
const HACKING = 6;
const SPEED = 3;

const card = (ns, rows) => ns.write(statusFile('stanek'), statusText(rows, Date.now()), 'w');
const json = (ns, file) => JSON.parse(ns.read(file) || 'null');

// The layout for this size: stored, searched before, or searched now.
const target = (ns, defs, width, height) => {
  const size = `${width}x${height}`;
  const stored = boardFor(width, height);
  if (stored !== null) return { fragments: stored, source: 'stored' };
  const cached = json(ns, LAYOUT_FILE);
  if (cached?.size === size) return { fragments: cached.fragments, source: 'searched' };
  const found = searchLayout({ width, height, fragments: defs, weights: WEIGHTS, reference: REFERENCE, ...SEARCH });
  ns.write(LAYOUT_FILE, JSON.stringify({ size, fragments: found.fragments }), 'w');
  return { fragments: found.fragments, source: 'searched' };
};

// Lays the target out when the board holds anything else; that clears every charge.
const layOut = (ns) => {
  const st = ns.stanek;
  const defs = st.fragmentDefinitions();
  const [width, height] = [st.giftWidth(), st.giftHeight()];
  const want = target(ns, defs, width, height);
  const have = st.activeFragments().map(({ id, x, y, rotation }) => ({ id, x, y, rotation }));
  const name = `${width}x${height} ${want.source}`;
  if (sameLayout(have, want.fragments)) return name;
  if (!validLayout(want.fragments, width, height, defs)) return `${name}, does not fit`;
  st.clearGift();
  const placed = want.fragments.filter((f) => st.placeFragment(f.x, f.y, f.rotation, f.id)).length;
  return `${name}, laid out now (${placed}/${want.fragments.length})`;
};

const homeThreads = (ns) => {
  const max = ns.getServerMaxRam('home');
  return Math.max(0, Math.floor((max * (1 - HOME_KEEP) - ns.getServerUsedRam('home')) / CHARGER_RAM));
};

// Charges from home while a charge is worth it; returns the number of charges.
const chargeFromHome = async (ns, bonus) => {
  for (let done = 0; done < HOME_CHARGES; done += 1) {
    const active = ns.stanek.activeFragments();
    const power = nodePowerOf(active);
    const threads = homeThreads(ns);
    const root = threads > 0 ? pickCharge(fragmentEffects(active, power), threads * bonus, WEIGHTS, power) : null;
    const pid = root === null ? 0 : ns.exec(CHARGER, 'home', threads, root.x, root.y, 1);
    if (pid === 0) return done;
    while (ns.isRunning(pid)) await ns.sleep(POLL_MS);
  }
  return HOME_CHARGES;
};

const record = (ns, stats) => {
  const clock = json(ns, CLOCK_FILE);
  const install = clock?.reset === ns.getResetInfo().lastAugReset ? Math.round(clock.minutes) : 0;
  const hc = Math.min(...stats.filter((e) => e.type === HACKING).map((e) => e.highestCharge));
  const sample = [Math.round(json(ns, NODE_CLOCK_FILE)?.minutes ?? 0), install, ...[HACKING, SPEED].map((t) => Number(typeEffect(stats, t).toFixed(4))), Math.round(hc)];
  ns.write(HISTORY_FILE, JSON.stringify(addSample(json(ns, HISTORY_FILE) ?? [], sample, SAMPLE_MIN, SAMPLES)), 'w');
};

/** @param {NS} ns */
export const main = guarded('act/stanek.js', async (ns) => {
  const st = ns.stanek;
  if (!st.acceptGift()) {
    ns.write(CHARGE_FILE, '[]', 'w');
    return card(ns, [['state', 'not accepted: only possible before the first augmentation of a BitNode']]);
  }
  const board = layOut(ns);
  const charges = await chargeFromHome(ns, coreBonus(json(ns, HOME_FILE)?.cores ?? 1));
  const active = st.activeFragments();
  const stats = fragmentEffects(active, nodePowerOf(active));
  ns.write(CHARGE_FILE, JSON.stringify(chargeList(stats, WEIGHTS)), 'w');
  record(ns, stats);
  const fmt = (n) => ns.format.number(n);
  const hacking = stats.filter((e) => e.type === HACKING);
  card(ns, [
    ['board', board],
    ['hacking', `x${typeEffect(stats, HACKING).toFixed(3)} (boosters ${hacking.map((e) => e.boosters).join('+')})`],
    ['speed', `x${typeEffect(stats, SPEED).toFixed(3)}`],
    ['record charge', hacking.map((e) => fmt(e.highestCharge)).join(' / ')],
    ['charges', hacking.map((e) => fmt(e.numCharge)).join(' / ')],
    ['home charges', `${charges} this run`],
  ]);
});
