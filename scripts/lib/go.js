// Pure IPvGO player. Boards are the game's column strings: board[x][y] is 'X' (us, black),
// 'O' (white), '.' (empty) or '#' (no node).

const ME = 'X';
const FOE = 'O';
const key = (x, y) => `${x},${y}`;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const around = (board, x, y) => STEPS.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => board[a]?.[b] !== undefined && board[a][b] !== '#');

// Flood fill from (x, y) over points of the same kind: { points, border: neighbouring points of other kinds }.
const flood = (board, x, y) => {
  const kind = board[x][y];
  const seen = new Set([key(x, y)]);
  const edge = new Map();
  const walk = (queue, points) => {
    if (queue.length === 0) return points;
    const next = queue.flatMap(([a, b]) => around(board, a, b)).filter(([a, b]) => {
      if (board[a][b] !== kind) edge.set(key(a, b), [a, b]);
      if (board[a][b] !== kind || seen.has(key(a, b))) return false;
      seen.add(key(a, b));
      return true;
    });
    return walk(next, [...points, ...next]);
  };
  const points = walk([[x, y]], [[x, y]]);
  return { points, border: [...edge.values()] };
};

export const chainAt = (board, x, y) => {
  const { points, border } = flood(board, x, y);
  return { stones: points, liberties: border.filter(([a, b]) => board[a][b] === '.') };
};

const setPoints = (board, points, kind) => {
  const keys = new Set(points.map(([x, y]) => key(x, y)));
  return board.map((column, x) => [...column].map((point, y) => (keys.has(key(x, y)) ? kind : point)).join(''));
};

// The board after `who` plays (x, y), with captured opposing chains removed.
export const place = (board, x, y, who) => {
  const other = who === ME ? FOE : ME;
  const placed = setPoints(board, [[x, y]], who);
  const dead = around(placed, x, y)
    .filter(([a, b]) => placed[a][b] === other)
    .map(([a, b]) => chainAt(placed, a, b))
    .filter((chain) => chain.liberties.length === 0)
    .flatMap((chain) => chain.stones);
  return setPoints(placed, dead, '.');
};

// Who surrounds the empty region at (x, y): 'X', 'O', 'both' or 'none'.
export const regionOwner = (board, x, y) => {
  const kinds = new Set(flood(board, x, y).border.map(([a, b]) => board[a][b]));
  if (kinds.has(ME) && kinds.has(FOE)) return 'both';
  return kinds.has(ME) ? ME : kinds.has(FOE) ? FOE : 'none';
};

const count = (board, kind) => board.reduce((sum, column) => sum + [...column].filter((point) => point === kind).length, 0);

// Value of playing (x, y), or null when the move is pointless or dangerous.
const rate = (board, x, y) => {
  const after = place(board, x, y, ME);
  const captured = count(board, FOE) - count(after, FOE);
  const owner = regionOwner(board, x, y);
  if (captured === 0 && owner !== 'both' && owner !== 'none') return null;
  const mine = chainAt(after, x, y);
  if (mine.liberties.length <= 1 && captured === 0) return null;
  const near = around(board, x, y);
  const rescued = near.filter(([a, b]) => board[a][b] === ME && chainAt(board, a, b).liberties.length === 1).length;
  const pressed = near.filter(([a, b]) => board[a][b] === FOE).length;
  const atari = near.filter(([a, b]) => after[a][b] === FOE && chainAt(after, a, b).liberties.length === 1).length;
  return 100 * captured + 50 * rescued + 10 * atari + 3 * pressed + mine.liberties.length;
};

// valid: valid[x][y] from the game (ko and suicide already excluded). Returns [x, y] or null to pass.
export const chooseMove = (board, valid) => {
  const moves = board
    .flatMap((column, x) => [...column].map((_, y) => [x, y]))
    .filter(([x, y]) => valid[x]?.[y] && board[x][y] === '.')
    .map(([x, y]) => ({ at: [x, y], value: rate(board, x, y) }))
    .filter((move) => move.value !== null);
  return moves.toSorted((a, b) => b.value - a.value)[0]?.at ?? null;
};

const RANKED = ['Illuminati', 'Daedalus', 'The Black Hand', 'Tetrads', 'Slum Snakes', 'Netburners']; // most valuable bonus first
const TRIAL_GAMES = 3;

// stats: { opponent: { wins, losses } }. The best opponent we have not yet shown to lose against.
export const pickOpponent = (stats) => {
  const promising = (name) => {
    const { wins = 0, losses = 0 } = stats[name] ?? {};
    return wins + losses < TRIAL_GAMES || wins >= losses;
  };
  return RANKED.find(promising) ?? RANKED.at(-1);
};
