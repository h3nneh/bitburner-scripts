// Move choice for big IPvGO boards (19x19 against w0r1d_d43m0n): tactics first, then the move with
// the best static score estimate (lib/goclaim.js) after it, optionally after the opponent's best
// answer too. Random playouts are far too few on that board to tell good moves from bad ones; this
// estimate beats them at a fraction of the time.
import { cloneBoard, eyeLike, libertiesOf, makeBoard, playAt } from './gofast.js';
import { claim, makeClaimScratch } from './goclaim.js';
import { score } from './goboard.js';

export const POLICY = { limit: 30, width: 0, jitter: 0.1 }; // width: own moves that get a look at the answer

// Chains in atari: { take: [point], save: [{ at, size }] } — the last liberty of white chains we can
// take and of our own chains that are about to be taken.
const ataris = (board) => {
  const { b, size } = board;
  const take = [];
  const save = [];
  for (let i = 0; i < size; i += 1) {
    if ((b[i] !== 1 && b[i] !== 2) || libertiesOf(board, i, 2) !== 1) continue;
    if (b[i] === 2) take.push(board.lastLiberty);
    else save.push(board.lastLiberty);
  }
  return { take, save };
};

// The board after c plays i, or null when it is illegal, fills an own eye or is a self-atari that
// takes nothing.
const tryMove = (board, i, c) => {
  if (eyeLike(board, i, c)) return null;
  const copy = cloneBoard(board);
  if (!playAt(copy, i, c)) return null;
  if (copy.captured === 0 && libertiesOf(copy, i, 2) < 2) return null;
  return copy;
};

// A tactical move: take a white chain in atari, else rescue an own chain in atari by extending it
// to at least two liberties. Returns a point or -1.
const tactical = (board, legal) => {
  const { take, save } = ataris(board);
  const found = take.find((i) => legal.has(i));
  if (found !== undefined) return found;
  for (const i of save) {
    if (!legal.has(i)) continue;
    const after = tryMove(board, i, 1);
    if (after !== null && libertiesOf(after, i, 2) >= 2) return i;
  }
  return -1;
};

// Every candidate of c with its estimate (black's view): [{ at, value, after }], best for c first.
const rated = (board, c, points, s, opts) => {
  const list = [];
  for (const i of points) {
    const after = tryMove(board, i, c);
    if (after === null) continue;
    list.push({ at: i, value: claim(after, s, opts.limit), after });
  }
  return list.toSorted((a, b) => (c === 1 ? b.value - a.value : a.value - b.value));
};

// The estimate after white's best answer (by the same estimate) to the board `after`.
const answered = (after, s, opts) => {
  const replies = rated(after, 2, [...after.free.subarray(0, after.count)], s, opts);
  return replies.length > 0 ? replies[0].value : claim(after, s, opts.limit);
};

// The estimate for the board as it is (black minus white points, komi not included).
export const estimate = (cells, options = {}) => {
  const board = makeBoard(cells);
  return claim(board, makeClaimScratch(board.size), { ...POLICY, ...options }.limit);
};

// Ranked moves for black: [{ at, value, gain }] best first (gain: estimated black minus white points
// after the move, value: the same after white's best answer for the `width` best moves, else gain).
// cells: the game's flat board; legal: superko-checked legal points for black.
export const rank = (cells, legal, options = {}, random = Math.random) => {
  const opts = { ...POLICY, ...options };
  const board = makeBoard(cells);
  const allowed = new Set(legal);
  const urgent = tactical(board, allowed);
  if (urgent >= 0) return [{ at: urgent, value: Infinity, gain: Infinity }];
  const s = makeClaimScratch(board.size);
  const first = rated(board, 1, legal, s, opts).map((m) => ({ ...m, value: m.value + opts.jitter * random() }));
  const deep = first.slice(0, opts.width).map((m) => ({ at: m.at, value: answered(m.after, s, opts) + opts.jitter * random(), gain: m.value }));
  const rest = first.slice(opts.width).map((m) => ({ at: m.at, value: m.value, gain: m.value }));
  return [...deep.toSorted((a, b) => b.value - a.value), ...rest];
};

const MIN_GAIN = 0.5; // estimated points a move must add over the board as it is

// What to do on our turn on a big board: { type: 'pass' } or { type: 'move', at }. ranking: from
// rank(); now: estimate() of the board as it is. A pass that ends the game as a win is taken; a move
// that adds nothing is not played, so that the opponent can pass and end the game early.
export const decideBig = ({ cells, komi, opponentPassed, ranking, now, minGain = MIN_GAIN }) => {
  const game = score(cells, komi);
  if (opponentPassed && game.black > game.white) return { type: 'pass' };
  const best = ranking[0];
  if (best === undefined || (best.gain ?? best.value) - now < minGain) return { type: 'pass' };
  return { type: 'move', at: best.at };
};
