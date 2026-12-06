// Pure IPvGO board rules on a flat string: cells[x * n + y] is 'X' (black, us), 'O' (white), '.' (empty)
// or '#' (offline). The game's column strings joined give exactly this string.

export const BLACK = 'X';
export const WHITE = 'O';
export const EMPTY = '.';

export const other = (who) => (who === BLACK ? WHITE : BLACK);

const NEIGHBOURS = new Map(); // n -> neighbour index lists, computed once per board size

// Neighbour indexes of every point of an n x n board (offline points included; callers check them).
export const neighbours = (n) => {
  if (!NEIGHBOURS.has(n)) {
    const list = Array.from({ length: n * n }, (_, i) => {
      const x = Math.floor(i / n);
      const y = i % n;
      return [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([a, b]) => a >= 0 && a < n && b >= 0 && b < n).map(([a, b]) => a * n + b);
    });
    NEIGHBOURS.set(n, list);
  }
  return NEIGHBOURS.get(n);
};

export const sizeOf = (cells) => Math.round(Math.sqrt(cells.length));

// The chain through point i: { stones: [index], liberties: [index] }.
export const chainAt = (cells, i) => {
  const near = neighbours(sizeOf(cells));
  const kind = cells[i];
  const seen = new Set([i]);
  const libs = new Set();
  const stack = [i];
  while (stack.length > 0) {
    const at = stack.pop();
    for (const j of near[at]) {
      if (cells[j] === EMPTY) libs.add(j);
      else if (cells[j] === kind && !seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return { stones: [...seen], liberties: [...libs] };
};

const clear = (cells, stones) => {
  const chars = [...cells];
  stones.forEach((i) => { chars[i] = EMPTY; });
  return chars.join('');
};

const putAt = (cells, i, kind) => cells.slice(0, i) + kind + cells.slice(i + 1);

// The board after `who` plays point i with captures, or null if the point is taken or the move is suicide.
export const play = (cells, i, who) => {
  if (cells[i] !== EMPTY) return null;
  const placed = putAt(cells, i, who);
  const near = neighbours(sizeOf(cells))[i];
  const dead = near.filter((j) => placed[j] === other(who)).map((j) => chainAt(placed, j)).filter((c) => c.liberties.length === 0).flatMap((c) => c.stones);
  const after = dead.length > 0 ? clear(placed, dead) : placed;
  return chainAt(after, i).liberties.length === 0 ? null : after;
};

// Legal move: playable and not repeating an earlier board (seen: Set of earlier board strings).
export const legalAfter = (cells, i, who, seen) => {
  const after = play(cells, i, who);
  return after !== null && !seen.has(after) ? after : null;
};

// Empty regions: [{ points: [index], border: Set of stone kinds next to it }].
export const regions = (cells) => {
  const near = neighbours(sizeOf(cells));
  const done = new Set();
  return [...cells].flatMap((kind, start) => {
    if (kind !== EMPTY || done.has(start)) return [];
    const points = [start];
    const border = new Set();
    done.add(start);
    for (let k = 0; k < points.length; k += 1) {
      for (const j of near[points[k]]) {
        if (cells[j] === EMPTY && !done.has(j)) {
          done.add(j);
          points.push(j);
        } else if (cells[j] === BLACK || cells[j] === WHITE) border.add(cells[j]);
      }
    }
    return [{ points, border }];
  });
};

// The game's score: stones plus empty regions that touch only one colour (regions larger than
// n*n - 3 count for nobody); komi goes to white.
export const score = (cells, komi) => {
  const n = sizeOf(cells);
  const stones = (kind) => [...cells].filter((c) => c === kind).length;
  const owned = (kind) => regions(cells).filter((r) => r.points.length <= n * n - 3 && r.border.size === 1 && r.border.has(kind)).reduce((sum, r) => sum + r.points.length, 0);
  return { black: stones(BLACK) + owned(BLACK), white: stones(WHITE) + owned(WHITE) + komi };
};

// An empty point whose neighbours are all stones of `who` that are not in atari: an own eye.
export const isOwnEye = (cells, i, who) => {
  const near = neighbours(sizeOf(cells))[i].filter((j) => cells[j] !== '#');
  return cells[i] === EMPTY && near.length > 0 && near.every((j) => cells[j] === who && chainAt(cells, j).liberties.length > 1);
};

// Legal moves of `who` that do not fill an own eye: [{ at, after }].
export const candidates = (cells, who, seen) => [...cells].flatMap((c, i) => {
  if (c !== EMPTY || isOwnEye(cells, i, who)) return [];
  const after = legalAfter(cells, i, who, seen);
  return after === null ? [] : [{ at: i, after }];
});
