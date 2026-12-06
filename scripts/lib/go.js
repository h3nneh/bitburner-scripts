// Pure IPvGO policy: when to pass, when to cheat, which opponent and board size to play.
// Boards are flat strings (see lib/goboard.js); moves are point indexes, x = floor(i / n), y = i % n.
import { score } from './goboard.js';

const HOPELESS = 0.03; // mean reward below which a lost game is ended as soon as the opponent passes

// What to do on our turn. ranking: root moves best first ([{ at, value }], lib/gotree.js).
// Returns { type: 'pass' } or { type: 'move', at }.
export const decide = ({ cells, komi, opponentPassed, ranking }) => {
  const now = score(cells, komi);
  if (opponentPassed && now.black > now.white) return { type: 'pass' }; // our pass ends the game as a win
  const best = ranking[0];
  if (best === undefined) return { type: 'pass' };
  if (opponentPassed && best.value < HOPELESS) return { type: 'pass' };
  return { type: 'move', at: best.at };
};

// A cheat that works gains a move, one that fails skips our turn, and once a cheat was tried in the
// game a failure also ends it as a loss without node power one time in ten. Measured on 5x5 against
// the Illuminati, each extra move is worth about 13 points of win rate (2 cheats 78 %, 3 cheats 91 %),
// so the first try pays from a chance above 0.5 and later ones from about 0.65; both keep a margin.
export const shouldCheat = (chance, tried) => (tried === 0 ? chance >= 0.6 : chance >= 0.8);

// The game decides a cheat with the first number of a Wichmann-Hill generator seeded with the
// player's total play time (Go/effects/netscriptGoImplementation.ts determineCheatSuccess, the
// generator in Casino/RNG.ts), read in the same synchronous step: with ns.getPlayer().totalPlaytime
// read right before the cheat call, its outcome is known beforehand.
export const cheatRoll = (playtime) => {
  const v = (playtime / 1000) % 30000;
  return ((171 * v) % 30269 / 30269.0 + (172 * v) % 30307 / 30307.0 + (170 * v) % 30323 / 30323.0) % 1.0;
};

export const cheatWorks = (playtime, chance) => Number.isFinite(playtime) && cheatRoll(playtime) <= chance;

// The second stone of a double move: the best move after the first one on a point that was already
// empty before it (the game places both stones first and takes captures afterwards).
export const secondMove = (cells, ranking) => ranking.find((m) => cells[m.at] === '.');

export const coords = (i, n) => [Math.floor(i / n), i % n];

// The opponent and board size to play: the 5x5 board against the Illuminati gives 8 times the node
// power per point (Go/effects/effect.ts getDifficultyMultiplier) for the most useful bonus.
const HOLD = 'hold';
const PATRON = 'Daedalus';
export const MATCH = { opponent: 'Illuminati', size: 5, cheats: true };

// The opponent that appears with the red pill: its bonus multiplies the hacking level, the last thing
// the BitNode waits for, and even a lost game adds to it. The game sets its board (19x19) itself.
export const DAEMON = { opponent: '????????????', size: 19, cheats: true };

// force: an optional { opponent, size, cheats } override from a dev file. install: the state
// act/augs.js publishes; 'hold' means Daedalus is joined and the run earns its reputation: then every
// second win in a row against Daedalus adds favor, which the donations for the red pill need.
// pill: the red pill is installed.
export const pickMatch = (force, install = '', pill = false) => {
  const plain = install === HOLD ? { ...MATCH, opponent: PATRON } : MATCH;
  const usual = pill ? DAEMON : plain;
  const base = force?.opponent && [5, 7, 9, 13].includes(force?.size) ? { ...usual, opponent: force.opponent, size: force.size } : usual;
  return force?.cheats === false ? { ...base, cheats: false } : base;
};
