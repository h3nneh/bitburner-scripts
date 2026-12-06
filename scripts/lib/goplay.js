// The IPvGO game loop on top of an `ns`-like object (only ns.go is used): search, decide, cheat, move.
// Kept apart from go.js so an offline harness can drive it against the game's own AI.
import { candidates, play } from './goboard.js';
import { growTree, ranking, startSearch } from './gotree.js';
import { decideBig, estimate, rank } from './gopolicy.js';
import { cheatWorks, coords, decide, secondMove, shouldCheat } from './go.js';

const SEARCH_MS = 6; // real ms of search per move on small boards (blocks the page; 12 ms won no more games)
const BIG = 13; // from this board size on lib/gopolicy.js chooses the moves (MC search lost every 13x13 game in the harness)
export const DEFAULTS = { searchMs: SEARCH_MS, policy: { limit: 12 }, predict: true };

// Ranked root moves for black on `cells` after a short search: { list, ms } (ms: real search time).
const think = (cells, seen, komi, opts) => {
  const start = performance.now();
  const moves = candidates(cells, 'X', seen).map((m) => m.at);
  if (moves.length <= 1) return { list: moves.map((at) => ({ at, value: 0.5 })), ms: performance.now() - start };
  if (Math.sqrt(cells.length) >= BIG) return { list: rank(cells, moves, opts.policy), ms: performance.now() - start };
  return { list: ranking(growTree(startSearch(cells, komi, moves), opts.searchMs)), ms: performance.now() - start };
};

// Our choice on `cells`: { choice: { type: 'pass' } or { type: 'move', at }, list, ms }.
const plan = (cells, seen, komi, opponentPassed, opts) => {
  const first = think(cells, seen, komi, opts);
  if (Math.sqrt(cells.length) < BIG) return { ...first, choice: decide({ cells, komi, opponentPassed, ranking: first.list }) };
  return { ...first, choice: decideBig({ cells, komi, opponentPassed, ranking: first.list, now: estimate(cells, opts.policy), minGain: opts.policy.minGain }) };
};

// Chance of the next cheat, or 0 without the cheat API (Source-File 14.2).
const cheatChance = (ns) => {
  try {
    return ns.go.cheat.getCheatSuccessChance();
  } catch {
    return 0;
  }
};

// The player's total play time, the seed of the game's cheat roll (see cheatWorks in lib/go.js).
const playtime = (ns) => {
  try {
    return ns.getPlayer().totalPlaytime;
  } catch {
    return undefined;
  }
};

// How to cheat now: 'sure' when the roll is known to succeed, 'risk' when the chance alone is good
// enough (roll unknown or not trusted), else null.
const cheatNow = (ns, cheats, predict) => {
  const chance = cheatChance(ns);
  const time = predict ? playtime(ns) : undefined;
  if (Number.isFinite(time)) return cheatWorks(time, chance) ? 'sure' : null;
  return shouldCheat(chance, cheats) ? 'risk' : null;
};

// A double move: { answer, failed } — failed: the game skipped our turn instead (it applies the cheat
// before it returns the promise, so the board tells at once).
const doubleMove = async (ns, n, a, b) => {
  const promise = ns.go.cheat.playTwoMoves(...coords(a, n), ...coords(b, n));
  const [x, y] = coords(a, n);
  const failed = ns.go.getBoardState()[x][y] !== 'X';
  return { answer: await promise, failed };
};

// One turn of ours: { answer, ms, how?, failed? } with the game's answer and our search time; after a
// double move also how it was chosen (see cheatNow) and whether it failed. cheats: tried so far, or
// null when not allowed.
const turn = async (ns, komi, cheats, opponentPassed, opts) => {
  const board = ns.go.getBoardState();
  const cells = board.join('');
  const n = board.length;
  const seen = new Set(ns.go.getMoveHistory().map((b) => b.join('')));
  const first = plan(cells, seen, komi, opponentPassed, opts);
  const { choice } = first;
  if (choice.type === 'pass') return { answer: await ns.go.passTurn(), ms: first.ms };
  const how = cheats === null ? null : cheatNow(ns, cheats, opts.predict); // no await from here to the cheat
  if (how !== null) {
    const start = performance.now();
    const second = think(play(cells, choice.at, 'X'), new Set([...seen, cells]), komi, opts);
    const next = secondMove(cells, second.list);
    const ms = first.ms + performance.now() - start;
    if (next !== undefined) return { ...(await doubleMove(ns, n, choice.at, next.at)), how, ms };
  }
  return { answer: await ns.go.makeMove(...coords(choice.at, n)), ms: first.ms };
};

// Plays the game on the board to its end; returns { cheats, missed, moves, thinkMs } for the log.
// options.predict: cheat only when the roll is known to succeed (see cheatWorks in lib/go.js).
export const playGame = async (ns, allowCheats, options = {}) => {
  const opts = { ...DEFAULTS, ...options };
  if (ns.go.getCurrentPlayer() === 'White') await ns.go.opponentNextTurn(false); // e.g. after a restart
  const komi = ns.go.getGameState().komi;
  let game = { cheats: 0, missed: 0, moves: 0, thinkMs: 0 };
  let opponentPassed = false;
  while (ns.go.getCurrentPlayer() === 'Black') {
    const predict = opts.predict && game.missed === 0;
    const { answer, how, failed, ms } = await turn(ns, komi, allowCheats ? game.cheats : null, opponentPassed, { ...opts, predict });
    const missed = how === 'sure' && failed ? 1 : 0;
    game = { cheats: game.cheats + (how ? 1 : 0), missed: game.missed + missed, moves: game.moves + 1, thinkMs: game.thinkMs + ms };
    if (answer.type === 'gameOver') break;
    opponentPassed = answer.type === 'pass';
  }
  return game;
};
