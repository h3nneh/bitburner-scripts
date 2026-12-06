// Fast IPvGO board for big boards (lib/gopolicy.js): typed arrays, a list of the vacant points kept
// up to date and liberty walks with stamps. A board is a private object that is changed in place
// (copy it with `cloneBoard` first); the game's strings are never changed.
// Points: 0 vacant, 1 black (us), 2 white, 3 offline.

const CODE = { '.': 0, X: 1, O: 2, '#': 3 };

// Neighbour table: 4 slots per point, -1 for none; offline points get no neighbours and are no
// neighbour of anything (they only shape the board).
const neighbourTable = (cells, n) => {
  const nb = new Int16Array(n * n * 4).fill(-1);
  for (let i = 0; i < n * n; i += 1) {
    if (cells[i] === '#') continue;
    const x = Math.floor(i / n);
    const y = i % n;
    const near = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([a, b]) => a >= 0 && a < n && b >= 0 && b < n && cells[a * n + b] !== '#');
    near.forEach(([a, b], k) => { nb[i * 4 + k] = a * n + b; });
  }
  return nb;
};

// A board from the game's flat string (see lib/goboard.js).
export const makeBoard = (cells) => {
  const n = Math.round(Math.sqrt(cells.length));
  const size = n * n;
  const b = Int8Array.from(cells, (c) => CODE[c] ?? 3);
  const board = { n, size, b, nb: neighbourTable(cells, n), free: new Int16Array(size), at: new Int16Array(size).fill(-1), count: 0,
    mark: new Int32Array(size), stamp: 0, stack: new Int16Array(size), lastLiberty: -1, captured: 0, ko: -1 };
  for (let i = 0; i < size; i += 1) if (b[i] === 0) addFree(board, i);
  return board;
};

// A copy that shares only the constant neighbour table and the scratch arrays.
export const cloneBoard = (src) => ({ ...src, b: Int8Array.from(src.b), free: Int16Array.from(src.free), at: Int16Array.from(src.at) });

const addFree = (board, i) => {
  board.at[i] = board.count;
  board.free[board.count] = i;
  board.count += 1;
};

const removeFree = (board, i) => {
  const k = board.at[i];
  const last = board.free[board.count - 1];
  board.free[k] = last;
  board.at[last] = k;
  board.at[i] = -1;
  board.count -= 1;
};

// Liberties of the chain at i, counting stops at `enough`; the last one found is board.lastLiberty.
export const libertiesOf = (board, i, enough) => {
  const { b, nb, mark, stack } = board;
  board.stamp += 2;
  const stamp = board.stamp;
  const kind = b[i];
  let top = 0;
  let libs = 0;
  stack[top++] = i;
  mark[i] = stamp;
  while (top > 0) {
    const p = stack[--top] * 4;
    for (let k = p; k < p + 4; k += 1) {
      const j = nb[k];
      if (j < 0 || mark[j] >= stamp) continue;
      if (b[j] === 0) {
        mark[j] = stamp + 1;
        board.lastLiberty = j;
        if (++libs >= enough) return libs;
      } else if (b[j] === kind) {
        mark[j] = stamp;
        stack[top++] = j;
      }
    }
  }
  return libs;
};

const removeChain = (board, i) => {
  const { b, nb, stack } = board;
  const kind = b[i];
  let top = 0;
  let count = 0;
  stack[top++] = i;
  b[i] = 0;
  while (top > 0) {
    const at = stack[--top];
    addFree(board, at);
    count += 1;
    for (let k = at * 4; k < at * 4 + 4; k += 1) {
      const j = nb[k];
      if (j >= 0 && b[j] === kind) {
        b[j] = 0;
        stack[top++] = j;
      }
    }
  }
  return count;
};

// True when all neighbours of vacant point i are stones of c (offline points do not count).
export const eyeLike = (board, i, c) => {
  const { b, nb } = board;
  for (let k = i * 4; k < i * 4 + 4; k += 1) if (nb[k] >= 0 && b[nb[k]] !== c) return false;
  return true;
};

// No stone of the same colour next to the stone at i.
const alone = (board, i) => {
  const { b, nb } = board;
  for (let k = i * 4; k < i * 4 + 4; k += 1) if (nb[k] >= 0 && b[nb[k]] === b[i]) return false;
  return true;
};

// Plays c at vacant point i in place with captures; returns false (board unchanged) for suicide and
// for retaking a simple ko. board.captured: stones taken by the move.
export const playAt = (board, i, c) => {
  const { b, nb } = board;
  const o = 3 - c;
  if (i === board.ko) return false;
  b[i] = c;
  let captured = 0;
  let single = -1;
  for (let k = i * 4; k < i * 4 + 4; k += 1) {
    const j = nb[k];
    if (j < 0 || b[j] !== o || libertiesOf(board, j, 1) > 0) continue;
    const taken = removeChain(board, j);
    captured += taken;
    single = taken === 1 ? j : -1;
  }
  if (captured === 0 && libertiesOf(board, i, 1) === 0) {
    b[i] = 0;
    return false;
  }
  removeFree(board, i);
  board.captured = captured;
  board.ko = captured === 1 && single >= 0 && alone(board, i) && libertiesOf(board, i, 2) === 1 ? single : -1;
  return true;
};

