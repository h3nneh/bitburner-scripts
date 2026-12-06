// Pure: the rows of the dashboard cards 'mults' (the player's multipliers) and 'plan' (what the next
// install buys and what the augmentations that matter still wait for). No ns calls in here.
import { short } from './dash.js';

// Labels short enough for a figure of the dashboard (four in a row).
const MULTS = [['hacking', 'hacking'], ['hack exp', 'hacking_exp'], ['speed', 'hacking_speed'], ['money', 'hacking_money'], ['fac. rep', 'faction_rep'], ['str', 'strength'], ['def', 'defense'], ['dex', 'dexterity'], ['agi', 'agility'], ['cha', 'charisma']];
const SHOWN = 0.04; // worth from which an augmentation that is not bought yet is listed (as MAJOR in lib/augs.js)
const WAITING_MAX = 8;

// mults: ns.getPlayer().mults (augmentations, Stanek's Gift and IPvGO included).
export const multRows = (mults) => MULTS.map(([label, key]) => [label, `x${Number((mults[key] ?? 1).toPrecision(3))}`]);

const percent = (log) => Math.round((Math.exp(log) - 1) * 100);
const gains = ({ hacking = 0, stats = 0 }) => [hacking > 0 ? `hacking +${percent(hacking)} %` : null, stats > 0 ? `stats +${percent(stats)} %` : null].filter((part) => part !== null).join(', ');
const withGain = (text, offer) => [text, gains(offer ?? {})].filter((part) => part !== '').join(' · ');
// The same augmentation is offered by several factions: the one closest to its reputation counts.
const closest = (offers, name) => offers.filter((o) => o.name === name).toSorted((a, b) => b.rep / b.repReq - a.rep / a.repReq)[0];

const waiting = ({ plan, offers, owned }) => {
  const names = [...new Set(offers.map((o) => o.name))].filter((name) => !owned.includes(name) && !plan.some((p) => p.name === name));
  return names
    .map((name) => closest(offers, name))
    .filter((o) => (o.value ?? 0) >= SHOWN)
    .toSorted((a, b) => Math.min(1, b.rep / b.repReq) - Math.min(1, a.rep / a.repReq) || b.value - a.value) // the nearest first
    .slice(0, WAITING_MAX)
    .map((o) => [o.name, withGain(o.rep >= o.repReq ? `needs ${short(o.price)}` : `rep ${short(o.rep)} of ${short(o.repReq)}`, o)]);
};

// plan: [{ name, cost }] in buying order; queued: names bought already; offers: [{ name, faction,
// hacking, stats, value, rep, repReq, price }]; gain: { hacking, stats } of the whole batch (logarithms).
export const planRows = ({ plan, queued, offers, owned, gain, money }) => {
  const rest = waiting({ plan, offers, owned });
  if (plan.length === 0 && queued.length === 0 && rest.length === 0) return [['next install', 'nothing to buy yet']];
  const head = [['next install', gains(gain) || 'no gain yet'], ...(plan.length > 0 ? [['costs', `${short(plan.reduce((sum, p) => sum + p.cost, 0))} of ${short(money)}`]] : [])];
  const bought = queued.map((name) => [name, 'bought']);
  const buying = plan.map((p) => [p.name, withGain(`buy ${short(p.cost)}`, offers.find((o) => o.name === p.name))]);
  return [...head, ...bought, ...buying, ...rest];
};
