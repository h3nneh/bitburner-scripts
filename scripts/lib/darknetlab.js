// Pure path finder for the darknet labyrinth. No ns calls in here.
// The maze has its cells at odd coordinates; a move ("go east") jumps two squares when the square in
// between is open. Every answer of the lab server names the position and shows the 3x3 squares around
// it, so the solver keeps a map { "x,y": [open sides] } and walks to unexplored squares, near ones and
// those to the bottom right (where the exit is) first. The map can come from an earlier solver of this maze.

const STEPS = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const SIDES = ['north', 'east', 'south', 'west'];
const ORDER = ['east', 'south', 'north', 'west']; // the exit lies to the bottom right
const OPEN = ' ';

const key = ([x, y]) => `${x},${y}`;
const cellAt = ([x, y], side) => [x + 2 * STEPS[side][0], y + 2 * STEPS[side][1]];

export const startMaze = (open = {}) => ({ pos: null, open });

// The open sides in a 3x3 view with the player in the middle.
const sidesOf = (data) => {
  const rows = String(data ?? '').split('\n');
  const squares = { north: rows[0]?.[1], east: rows[1]?.[2], south: rows[2]?.[1], west: rows[1]?.[0] };
  return SIDES.filter((side) => squares[side] === OPEN);
};

// reply: what authenticate() answered to `go <move>`.
export const mazeLearn = (state, move, reply) => {
  const found = String(reply?.message ?? '').match(/(\d+),(\d+)/);
  if (found === null) return state;
  const pos = [Number(found[1]), Number(found[2])];
  return { pos, open: { ...state.open, [key(pos)]: sidesOf(reply.data) } };
};

// A square is worth its progress towards the bottom right minus the moves to reach it.
const worth = (option) => option.score - option.dist;
const better = (best, option) => {
  if (best === null || worth(option) > worth(best)) return option;
  return worth(option) === worth(best) && option.dist < best.dist ? option : best;
};

// The next move: 'north' first to see where the solver stands, then the first step towards the most
// promising unexplored square; null when nothing is left to explore.
export const mazeMove = (state) => {
  if (state.pos === null) return 'north';
  const queue = [{ pos: state.pos, first: null, dist: 0 }];
  const seen = new Set([key(state.pos)]);
  let best = null;
  while (queue.length > 0) {
    const { pos, first, dist } = queue.shift();
    const open = state.open[key(pos)] ?? [];
    for (const side of ORDER.filter((s) => open.includes(s))) {
      const next = cellAt(pos, side);
      if (seen.has(key(next))) continue;
      seen.add(key(next));
      const step = { move: first ?? side, dist: dist + 1, score: next[0] + next[1] };
      if (key(next) in state.open) queue.push({ pos: next, first: step.move, dist: step.dist });
      else best = better(best, step);
    }
  }
  return best?.move ?? null;
};
