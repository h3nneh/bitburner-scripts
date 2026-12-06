// Pure Monte Carlo tree search for IPvGO on small boards. Works on private typed arrays: the input
// board string is never changed. Points: 0 empty, 1 black (us), 2 white, 3 offline.
import { neighbours } from './goboard.js';

const CODE = { '.': 0, X: 1, O: 2, '#': 3 };
const opp = (c) => 3 - c;

export const encode = (cells) => Int8Array.from(cells, (c) => CODE[c] ?? 3);

// Shared scratch for chain walks; a fresh one per call would be the main cost of a playout.
const scratch = (size) => ({ mark: new Int32Array(size), stack: new Int32Array(size), empty: new Int32Array(size), stamp: 0 });

// Liberty count of the chain at i, stopping early once `enough` liberties are found.
const libertiesOf = (b, near, s, i, enough) => {
  s.stamp += 2;
  const kind = b[i];
  let top = 0;
  let libs = 0;
  s.stack[top++] = i;
  s.mark[i] = s.stamp;
  while (top > 0) {
    const at = s.stack[--top];
    for (const j of near[at]) {
      if (s.mark[j] >= s.stamp) continue;
      if (b[j] === 0) {
        s.mark[j] = s.stamp + 1;
        s.lastLiberty = j;
        libs += 1;
        if (libs >= enough) return libs;
      } else if (b[j] === kind) {
        s.mark[j] = s.stamp;
        s.stack[top++] = j;
      }
    }
  }
  return libs;
};

const removeChain = (b, near, i) => {
  const kind = b[i];
  const stack = [i];
  b[i] = 0;
  let count = 0;
  while (stack.length > 0) {
    const at = stack.pop();
    count += 1;
    for (const j of near[at]) {
      if (b[j] === kind) {
        b[j] = 0;
        stack.push(j);
      }
    }
  }
  return count;
};

// True eye-like point of colour c: all neighbours are c (playouts never fill those).
const eyeLike = (b, near, i, c) => {
  for (const j of near[i]) if (b[j] !== c && b[j] !== 3) return false;
  return true;
};

// Plays c at empty point i in place if legal; returns false (board unchanged) on suicide.
export const tryPlay = (b, near, s, i, c) => {
  b[i] = c;
  let captured = false;
  for (const j of near[i]) {
    if (b[j] === opp(c) && libertiesOf(b, near, s, j, 1) === 0) {
      removeChain(b, near, j);
      captured = true;
    }
  }
  if (!captured && libertiesOf(b, near, s, i, 1) === 0) {
    b[i] = 0;
    return false;
  }
  return true;
};

// The game's area score for black minus white's (komi included).
export const margin = (b, near, n, komi) => {
  const seen = new Uint8Array(b.length);
  let total = -komi;
  for (let i = 0; i < b.length; i += 1) {
    if (b[i] === 1) total += 1;
    else if (b[i] === 2) total -= 1;
    else if (b[i] === 0 && !seen[i]) total += regionValue(b, near, n, seen, i);
  }
  return total;
};

const regionValue = (b, near, n, seen, start) => {
  const stack = [start];
  seen[start] = 1;
  let size = 0;
  let border = 0;
  while (stack.length > 0) {
    const at = stack.pop();
    size += 1;
    for (const j of near[at]) {
      if (b[j] === 0 && !seen[j]) {
        seen[j] = 1;
        stack.push(j);
      } else if (b[j] === 1 || b[j] === 2) border |= b[j];
    }
  }
  if (size > n * n - 3) return 0;
  return border === 1 ? size : border === 2 ? -size : 0;
};

// Random playout from b (changed in place) with c to move after the move `last` (-1: none);
// returns black's final margin.
const playout = (b, near, n, s, c, komi, random, last = -1) => {
  let toMove = c;
  let passes = 0;
  let previous = last;
  for (let step = 0; step < b.length * 3 && passes < 2; step += 1) {
    const at = (previous >= 0 ? replyTo(b, near, s, toMove, previous) : -1);
    const moved = at >= 0 ? at : randomMove(b, near, s, toMove, random);
    passes = moved >= 0 ? 0 : passes + 1;
    previous = moved;
    toMove = opp(toMove);
  }
  return margin(b, near, n, komi);
};

// Tactical answer of c to the move at `last`: take a chain left in atari, else rescue an own chain
// in atari when extending gives it two liberties. Plays it and returns the point, or -1.
const replyTo = (b, near, s, c, last) => {
  if (b[last] === opp(c) && libertiesOf(b, near, s, last, 2) === 1 && tryPlay(b, near, s, s.lastLiberty, c)) return s.lastLiberty;
  for (const j of near[last]) {
    if (b[j] === opp(c) && libertiesOf(b, near, s, j, 2) === 1 && tryPlay(b, near, s, s.lastLiberty, c)) return s.lastLiberty;
  }
  for (const j of near[last]) {
    if (b[j] !== c || libertiesOf(b, near, s, j, 2) !== 1) continue;
    const at = s.lastLiberty;
    if (tryPlay(b, near, s, at, c)) {
      if (libertiesOf(b, near, s, at, 2) >= 2) return at;
      undo(b, at);
    }
  }
  return -1;
};

const undo = (b, at) => { b[at] = 0; }; // only after a move that captured nothing

// Plays a random legal non-eye move for c; returns the point or -1 when there is none (a pass).
const randomMove = (b, near, s, c, random) => {
  const empty = s.empty;
  let count = 0;
  for (let i = 0; i < b.length; i += 1) if (b[i] === 0 && !eyeLike(b, near, i, c)) empty[count++] = i;
  while (count > 0) {
    const k = Math.floor(random() * count);
    const i = empty[k];
    if (tryPlay(b, near, s, i, c)) return i;
    empty[k] = empty[--count];
  }
  return -1;
};

export const internals = { playout, libertiesOf, eyeLike, scratch };
