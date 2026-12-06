// UCT search over lib/gomc.js playouts. A search is a private, growing tree (it is changed by
// `growTree`, nothing passed in is changed): start it, growTree it in time slices, then read the ranking.
import { neighbours, sizeOf } from './goboard.js';
import { encode, internals, tryPlay } from './gomc.js';

const { playout, eyeLike, scratch } = internals;
const EXPLORE = 0.6;

// Reward for black of a final margin: a win counts most, the margin breaks ties (also in a loss).
export const reward = (margin, points) => (margin > 0 ? 0.9 : 0) + 0.1 * Math.min(1, Math.max(0, (margin + points) / (2 * points)));

const newNode = (move, toMove) => ({ move, toMove, visits: 0, total: 0, children: null });

// Legal non-eye moves of c on b, as point indexes.
const movesFor = (b, near, s, c) => {
  const list = [];
  for (let i = 0; i < b.length; i += 1) {
    if (b[i] !== 0 || eyeLike(b, near, i, c)) continue;
    const copy = Int8Array.from(b);
    if (tryPlay(copy, near, s, i, c)) list.push(i);
  }
  return list;
};

// rootMoves: the legal root moves (superko already checked by the caller).
export const startSearch = (cells, komi, rootMoves, random = Math.random) => {
  const n = sizeOf(cells);
  const root = newNode(-1, 1);
  root.children = rootMoves.map((i) => newNode(i, 2));
  return { n, komi, board: encode(cells), near: neighbours(n), s: scratch(n * n), root, random, playouts: 0 };
};

// UCB1 choice among children; unvisited children first. Values are from the mover's view.
const select = (node) => {
  const log = Math.log(node.visits + 1);
  let best = null;
  let bestScore = -Infinity;
  for (const child of node.children) {
    if (child.visits === 0) return child;
    const mean = child.total / child.visits;
    const value = mean + EXPLORE * Math.sqrt(log / child.visits);
    if (value > bestScore) {
      bestScore = value;
      best = child;
    }
  }
  return best;
};

// One iteration: walk down, expand one level, play out, back up.
const iterate = (search) => {
  const { n, komi, near, s, random } = search;
  const b = Int8Array.from(search.board);
  const path = [search.root];
  let node = search.root;
  while (node.children !== null && node.children.length > 0 && node.visits > 0) {
    node = select(node);
    tryPlay(b, near, s, node.move, 3 - node.toMove);
    path.push(node);
  }
  if (node.children === null && node.visits > 0) node.children = movesFor(b, near, s, node.toMove).map((i) => newNode(i, 3 - node.toMove));
  const black = reward(playout(b, near, n, s, node.toMove, komi, random, node.move), n * n);
  path.forEach((p) => {
    p.visits += 1;
    p.total += p.toMove === 2 ? black : 1 - black; // the node's mover is the colour not to move
  });
  search.playouts += 1;
};

// Grows the tree until `ms` have passed on the clock `now`.
export const growTree = (search, ms, now = () => performance.now()) => {
  const end = now() + ms;
  do iterate(search);
  while (now() < end);
  return search;
};

// Root moves, most visited first: [{ at, visits, value }] with value = black's mean reward.
export const ranking = (search) => search.root.children
  .map((c) => ({ at: c.move, visits: c.visits, value: c.visits > 0 ? c.total / c.visits : 0 }))
  .toSorted((a, b) => b.visits - a.visits || b.value - a.value);
