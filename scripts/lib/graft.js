// Pure policy for grafting augmentations and for donating to factions. No ns calls in here.

export const CONGRUITY = 'nickofolas Congruity Implant'; // removes the entropy that grafting causes
// Exponents: the hacking level ends the BitNode, money is plentiful by the time grafting starts.
const WEIGHTS = { hacking: 3, hacking_exp: 1.5, faction_rep: 1, hacking_speed: 1, hacking_money: 0.3, hacking_grow: 0.3, hacking_chance: 0.3 };
const WORTH = 3; // a graft costs up to two game hours of the player and 2 % on everything: only the likes of QLink pay

export const graftValue = (stats) => Object.entries(WEIGHTS).reduce((value, [key, weight]) => value * (stats[key] ?? 1) ** weight, 1);

// offers: [{ name, price, stats, prereqs }], grafted: grafts done so far (entropy).
// blocked: the player has to stay free (an install is due or Daedalus needs the reputation).
// The name of the augmentation to graft next, or null.
export const chooseGraft = ({ offers, owned, money, part, grafted, blocked = false }) => {
  if (blocked) return null;
  const open = offers.filter((o) => o.price <= money * part && o.prereqs.every((name) => owned.includes(name)));
  if (grafted > 0 && open.some((o) => o.name === CONGRUITY)) return CONGRUITY;
  const best = open.filter((o) => o.name !== CONGRUITY && graftValue(o.stats) >= WORTH).toSorted((a, b) => graftValue(b.stats) - graftValue(a.stats))[0];
  return best?.name ?? null;
};

// factions: [{ name, missing, favor }], priceOf(rep) -> money for that reputation.
// Returns [{ faction, amount }], each within `part` of the money.
export const donations = ({ factions, favorNeeded, money, part, priceOf }) =>
  factions
    .filter((f) => f.missing > 0 && f.favor >= favorNeeded)
    .map((f) => ({ faction: f.name, amount: Math.min(money * part, priceOf(f.missing)) }));
