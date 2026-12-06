// Pure: predicting the casino's roulette wheel. No ns calls in here.
// The wheel is a Wichmann-Hill generator seeded with the time (ms) at which the table was opened;
// knowing that time to a few milliseconds leaves a handful of candidates that the first spins tell apart.

const SLOTS = 37;
const TABLE_MAX = 1e7;
export const HOUSE_LIMIT = 1e10; // winnings since the last install after which the casino throws the player out
const ENOUGH = 1e11; // money from which ten billion more no longer matter
const TRAVEL = 2e5;
const MIN_MONEY = 1000;

export const wheel = (seedMs) => {
  const v = (seedMs / 1000) % 30000;
  return [v, v, v];
};

const turn = ([a, b, c]) => [(171 * a) % 30269, (172 * b) % 30307, (170 * c) % 30323];
const numberOf = ([a, b, c]) => Math.floor(((a / 30269 + b / 30307 + c / 30323) % 1) * SLOTS);

// The number the wheel in this state shows next.
export const nextNumber = (state) => numberOf(turn(state));

// The wheel after a spin on which `bet` was played and `shown` came up; null if this wheel cannot
// have produced that. The house rerolls one win in ten until the bet loses.
export const afterSpin = (state, bet, shown) => {
  const next = turn(state);
  const first = numberOf(next);
  if (first === shown) return next;
  if (first !== bet) return null;
  const reroll = (current) => (numberOf(current) === bet ? reroll(turn(current)) : current);
  const settled = reroll(turn(next));
  return numberOf(settled) === shown ? settled : null;
};

// One wheel per millisecond between the two time stamps taken around opening the table.
export const candidates = (fromMs, toMs) => Array.from({ length: toMs - fromMs + 1 }, (_, i) => wheel(fromMs + i));

// How much to bet: a quarter of the money on a known wheel (other scripts spend money meanwhile), a
// small probe while several wheels are possible.
export const stake = ({ money, sure }) => Math.max(1, Math.min(TABLE_MAX, Math.floor(money * (sure ? 0.25 : 0.02))));

// won: casino winnings since the last install; inCity: already in the city of the casino.
export const worthPlaying = ({ won, money, inCity }) => won < HOUSE_LIMIT && money < ENOUGH && money >= (inCity ? MIN_MONEY : TRAVEL + MIN_MONEY);
