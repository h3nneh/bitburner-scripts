// Pure helpers for Stanek's Gift: the game's effect and charge formulas and the charging policy.
// No ns calls in here.
import { BOOSTER, footprint, outline } from './staneklayout.js';

export { BOOSTER };

// What a fragment type is worth for this suite, relative to the hacking skill (see the layout and the
// charging policy). The hacking type multiplies the hacking skill and its experience: the level the
// runs wait for grows with the skill multiplier and only with the logarithm of the experience. The
// speed type makes hack, grow and weaken faster: more experience (about 0.07 of the skill's weight
// per doubling) and more money per second.
export const WEIGHTS = { 6: 1, 3: 0.15 };
export const REFERENCE = 0.5; // effect - 1 of a hacking fragment without boosters late in an install window
const SLOTS = 8; // entries of the most charged fragment in the manager's list
const MIN_GAIN = 0.0005; // weighted log gain a charge from home must bring

// CotMG/formulas/effect.ts: the effect of a fragment with these charges.
export const giftEffect = (highestCharge, numCharge, power, boost, nodePower) =>
  1 + (Math.log(highestCharge + 1) / 60) * Math.pow((numCharge + 1) / 5, 0.07) * power * boost * nodePower;

const cellsOf = (f) => footprint(f.shape, f.rotation).map(([x, y]) => [f.x + x, f.y + y]);
const holds = (f, [x, y]) => cellsOf(f).some((c) => c[0] === x && c[1] === y);

// StaneksGift.effect: product of the powers of the distinct boosters next to the fragment.
const boostOf = (f, active) => {
  const near = outline(cellsOf(f));
  const boosters = active.filter((b) => b.type === BOOSTER && near.some((cell) => holds(b, cell)));
  return { boost: boosters.reduce((product, b) => product * b.power, 1), boosters: boosters.length };
};

// active: ns.stanek.activeFragments() (with shape, type, power). The stat fragments with their boost
// and effect: [{ id, x, y, type, power, boost, boosters, highestCharge, numCharge, effect }].
export const fragmentEffects = (active, nodePower) =>
  active
    .filter((f) => f.type !== BOOSTER)
    .map((f) => {
      const { boost, boosters } = boostOf(f, active);
      const { id, x, y, type, power, highestCharge, numCharge } = f;
      return { id, x, y, type, power, boost, boosters, highestCharge, numCharge, effect: giftEffect(highestCharge, numCharge, power, boost, nodePower) };
    });

// The gift's factor on a multiplier: the product of the effects of one type.
export const typeEffect = (effects, type) => effects.filter((e) => e.type === type).reduce((product, e) => product * e.effect, 1);

// StaneksGift.charge: a charge above the record becomes the record and keeps the charge mass
// (highestCharge * numCharge); a smaller one adds threads / highestCharge charges.
export const afterCharge = ({ highestCharge, numCharge }, threads) =>
  threads > highestCharge ? { highestCharge: threads, numCharge: (highestCharge * numCharge) / threads + 1 } : { highestCharge, numCharge: numCharge + threads / highestCharge };

// ServerHelpers.getCoreBonus: a charge from a server with more cores counts more threads.
export const coreBonus = (cores) => 1 + (cores - 1) / 16;

// Weighted gain in ln(effect) of one charge with `threads` (core bonus included) on fragment f
// ({ highestCharge, numCharge, power, boost }).
export const chargeGain = (f, threads, weight, nodePower) => {
  if (!(weight > 0)) return 0;
  const before = giftEffect(f.highestCharge, f.numCharge, f.power, f.boost, nodePower);
  const next = afterCharge(f, threads);
  return weight * (Math.log(giftEffect(next.highestCharge, next.numCharge, f.power, f.boost, nodePower)) - Math.log(before));
};

// Root { x, y } of the fragment that gains most from one charge with `threads`, null when no charge
// is worth the RAM it holds for a game second.
export const pickCharge = (stats, threads, weights, nodePower) => {
  const best = stats.reduce((top, f) => {
    const value = chargeGain(f, threads, weights[f.type] ?? 0, nodePower);
    return top === null || value > top.value ? { f, value } : top;
  }, null);
  return best === null || best.value < MIN_GAIN ? null : { x: best.f.x, y: best.f.y };
};

// The list of roots the hack manager charges one after another (data/charge.txt). The effect grows
// with the charge mass to the power 0.07, so the weighted ln(effect) gains most when each fragment
// gets mass in proportion to weight * (effect - 1) / effect; repeats in the list give that share.
// stats: stat fragments with { x, y, type, power, boost }. Without weighted ones, each stat once.
export const chargeList = (stats, weights) => {
  const portion = (f) => {
    const r = REFERENCE * f.power * f.boost;
    return (weights[f.type] ?? 0) * (r / (1 + r));
  };
  const wanted = stats.filter((f) => f.type !== BOOSTER && portion(f) > 0);
  if (wanted.length === 0) return stats.filter((f) => f.type !== BOOSTER).map((f) => ({ x: f.x, y: f.y }));
  const top = Math.max(...wanted.map(portion));
  const turns = wanted.flatMap((f) => {
    const repeats = Math.max(1, Math.round((SLOTS * portion(f)) / top));
    return Array.from({ length: repeats }, (_, i) => ({ at: (i + 0.5) / repeats, root: { x: f.x, y: f.y } }));
  });
  return turns.toSorted((a, b) => a.at - b.at).map((t) => t.root);
};

// StaneksGiftPowerMultiplier of the BitNode, read back from the effect the game reports for a charged
// fragment (ns.getBitNodeMultipliers costs 4 GB). 1 while no fragment holds a charge.
export const nodePowerOf = (active) => {
  const plain = fragmentEffects(active, 1);
  const charged = plain.find((e) => e.highestCharge > 0);
  if (charged === undefined) return 1;
  const game = active.find((f) => f.x === charged.x && f.y === charged.y).chargedEffect;
  return (game - 1) / (charged.effect - 1);
};

// History of samples [game minutes in the BitNode, ...]: adds one when `every` minutes have passed
// since the last (or the clock went back: a new BitNode), keeps the newest `keep`.
export const addSample = (history, sample, every, keep) => {
  const last = history.at(-1);
  if (last !== undefined && sample[0] >= last[0] && sample[0] - last[0] < every) return history;
  return [...history, sample].slice(-keep);
};
