// Pure: the rows of the dashboard card 'mults': the player's multipliers now and after the next
// install, as on the game's own augmentation page. No ns calls in here.
import { short } from './dash.js';

const MULTS = [['hacking', 'hacking'], ['hacking exp', 'hacking_exp'], ['hack speed', 'hacking_speed'], ['hack money', 'hacking_money'], ['faction rep', 'faction_rep'], ['strength', 'strength'], ['defense', 'defense'], ['dexterity', 'dexterity'], ['agility', 'agility'], ['charisma', 'charisma']];
const GOVERNOR = 1.01; // one NeuroFlux level raises every multiplier by 1 %

const shown = (value) => `x${Number(value.toPrecision(3))}`;
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// mults: ns.getPlayer().mults (Stanek's Gift and IPvGO included; an install resets those two).
// batch: the multipliers of every augmentation queued or planned; levels: NeuroFlux levels on top;
// cost: what is still to pay.
export const multRows = ({ mults, batch, levels, cost }) => {
  const after = (key) => batch.reduce((value, stats) => value * (stats[key] ?? 1), (mults[key] ?? 1) * GOVERNOR ** levels);
  const parts = [batch.length > 0 ? plural(batch.length, 'augmentation') : null, levels > 0 ? `${levels} NeuroFlux` : null].filter((part) => part !== null);
  const head = ['next install', parts.length === 0 ? 'nothing to buy yet' : `${parts.join(' + ')} for ${short(cost)}`];
  const rows = MULTS.map(([label, key]) => [label, shown(after(key)) === shown(mults[key] ?? 1) ? shown(mults[key] ?? 1) : `${shown(mults[key] ?? 1)} → ${shown(after(key))}`]);
  return [head, ...rows];
};
