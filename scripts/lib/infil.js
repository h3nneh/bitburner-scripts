// Pure: infiltration. Solving the minigames from their state, choosing the location and the pace.
// No ns calls in here.

// [name, city, clearance levels, starting security]
export const LOCATIONS = [
  ['AeroCorp', 'Aevum', 12, 8.18],
  ['Bachman & Associates', 'Aevum', 15, 8.19],
  ['Clarke Incorporated', 'Aevum', 18, 9.55],
  ['ECorp', 'Aevum', 37, 17.02],
  ['Fulcrum Technologies', 'Aevum', 25, 15.54],
  ['Galactic Cybersystems', 'Aevum', 12, 7.89],
  ['NetLink Technologies', 'Aevum', 6, 3.29],
  ['Aevum Police Headquarters', 'Aevum', 6, 5.35],
  ['Rho Construction', 'Aevum', 5, 5.02],
  ['Watchdog Security', 'Aevum', 7, 5.85],
  ['KuaiGong International', 'Chongqing', 25, 16.25],
  ['Solaris Space Systems', 'Chongqing', 18, 12.59],
  ['Nova Medical', 'Ishima', 12, 5.02],
  ['Omega Software', 'Ishima', 10, 3.2],
  ['Storm Technologies', 'Ishima', 25, 5.38],
  ['DefComm', 'New Tokyo', 17, 7.18],
  ['Global Pharmaceuticals', 'New Tokyo', 20, 5.9],
  ['Noodle Bar', 'New Tokyo', 5, 2.5],
  ['VitaLife', 'New Tokyo', 25, 5.52],
  ['Alpha Enterprises', 'Sector-12', 10, 3.62],
  ['Blade Industries', 'Sector-12', 25, 10.59],
  ['Carmichael Security', 'Sector-12', 15, 4.66],
  ['DeltaOne', 'Sector-12', 12, 5.9],
  ['Four Sigma', 'Sector-12', 25, 8.18],
  ['Icarus Microsystems', 'Sector-12', 17, 6.02],
  ["Joe's Guns", 'Sector-12', 5, 3.13],
  ['MegaCorp', 'Sector-12', 31, 16.36],
  ['Universal Energy', 'Sector-12', 12, 5.9],
  ['CompuTek', 'Volhaven', 15, 3.59],
  ['Helios Labs', 'Volhaven', 18, 7.28],
  ['LexoCorp', 'Volhaven', 15, 4.35],
  ['NWO', 'Volhaven', 50, 8.53],
  ['OmniTek Incorporated', 'Volhaven', 25, 7.74],
  ['Omnia Cybersystems', 'Volhaven', 22, 6.0],
  ['SysCore Securities', 'Volhaven', 18, 4.77],
];

const TOO_SECURE = 3.5; // difficulty from which the game kills the player at the door
const REFERENCE_STATS = 465; // stats the game assumes for the reward
const DECAY = 0.02; // per second: the market forgets the floors of earlier infiltrations (half-life 35 s)
const DEMAND_FACTOR = 1e-3;
const FLOOR_SECONDS = 1.6; // countdown plus the waiting some games force, measured at time compression x100
export const OVERHEAD = 3; // seconds besides the floors (entering, trading), measured at time compression x100
const OVERHEAD_WEIGHT = 0.2; // of the newest run in the estimate
const LONGEST_PAUSE = 300;
const STEPS = { '↑': 'w', '↓': 's', '←': 'a', '→': 'd' };
const CLOSING = { '[': ']', '<': '>', '(': ')', '{': '}' };
const PICK = ' ';

const rawDifficulty = (security, stats, intelligence) => Math.max(0, security - stats ** 0.9 / 250 - intelligence / 1600);

// stats: strength + defense + dexterity + agility + charisma of the player.
export const difficulty = ({ security, stats, intelligence }) => rawDifficulty(security, stats, intelligence);

const balance = (security) => [[4, 0.45], [5, 0.4], [7, 0.35], [12, 0.3], [14, 0.26], [15, 0.25]].find(([below]) => security < below)?.[1] ?? 0.2;

// Reputation one infiltration is traded for on a rested market, before the BitNode's multiplier.
export const repOf = ({ levels, security }, intelligence) => {
  const reward = Math.min(3, rawDifficulty(security, REFERENCE_STATS, intelligence));
  return (reward + 1) ** 1.1 * security ** 1.1 * balance(security) * 30 * levels * 1.005 ** levels;
};

// Share of the reward the market pays while it remembers `floors` floors.
export const demand = (floors) => Math.min(1, Math.max(0, 1 - DEMAND_FACTOR * floors * floors));

// Floors the market still remembers at a start, when every `seconds` an infiltration of `levels` floors starts.
const remembered = (levels, seconds) => {
  const kept = Math.exp(-DECAY * seconds);
  return (levels * kept) / (1 - kept);
};

// The time between two starts that pays most per second; busy: seconds one infiltration takes at least.
// Returns { seconds, part (of the full reward), floors (paid floors per second) }.
export const pace = ({ levels, busy }) => {
  const first = Math.max(1, Math.ceil(busy));
  const options = Array.from({ length: Math.max(1, LONGEST_PAUSE - first + 1) }, (_, i) => first + i);
  const paid = (seconds) => (levels * demand(remembered(levels, seconds))) / seconds;
  const seconds = options.reduce((best, option) => (paid(option) > paid(best) ? option : best));
  return { seconds, part: demand(remembered(levels, seconds)), floors: paid(seconds) };
};

// The location that brings most reputation per second, or null: { name, city, levels, period, rate }.
// overhead: seconds an infiltration takes besides its floors (entering, drawing, trading).
// period: the wanted time between two starts. A run that takes longer is followed by the next at once,
// so the rate counts the time the runs take, while the pause follows the market alone.
export const chooseTarget = ({ stats, intelligence, city, canTravel, overhead = OVERHEAD }) => {
  const rated = LOCATIONS.filter(([, where, , security]) => (canTravel || where === city) && rawDifficulty(security, stats, intelligence) < TOO_SECURE).map(([name, where, levels, security]) => {
    const plan = pace({ levels, busy: levels * FLOOR_SECONDS + overhead });
    return { name, city: where, levels, period: pace({ levels, busy: 0 }).seconds, rate: (repOf({ levels, security }, intelligence) * plan.part) / plan.seconds };
  });
  return rated.reduce((best, option) => (best === null || option.rate > best.rate ? option : best), null);
};

// The stat sum from which a company of this security lets the player in.
const statsFor = (security, intelligence) => Math.ceil(Math.max(0, (security - TOO_SECURE - intelligence / 1600) * 250) ** (1 / 0.9)) + 1;
const TIER_GAIN = 1.2;

// The nearest stat sum above `stats` at which the best target pays at least a fifth more than now:
// { name, stats, rate } or null. What training the player's stats would buy.
export const nextTier = ({ stats, intelligence }) => {
  const best = (sum) => chooseTarget({ stats: sum, intelligence, city: '', canTravel: true });
  const now = best(stats)?.rate ?? 0;
  const steps = [...new Set(LOCATIONS.map(([, , , security]) => statsFor(security, intelligence)))].filter((sum) => sum > stats).toSorted((a, b) => a - b);
  const reached = steps.map((sum) => ({ sum, target: best(sum) })).find(({ target }) => target !== null && target.rate >= now * TIER_GAIN && target.rate > 0);
  return reached === undefined ? null : { name: reached.target.name, stats: reached.sum, rate: reached.target.rate };
};

// The overhead after a run of `levels` floors that took `seconds`: follows the measurements slowly,
// because a single run is short or long by the luck of its minigames.
export const overheadAfter = ({ overhead, seconds, levels }) => Math.max(0, overhead + (seconds - levels * FLOOR_SECONDS - overhead) * OVERHEAD_WEIGHT);

// Keys that move a cursor on a grid that wraps around by (dx, dy), the short way.
const strides = (delta, size, forward, back) => {
  const ahead = ((delta % size) + size) % size;
  return ahead <= size - ahead ? Array(ahead).fill(forward) : Array(size - ahead).fill(back);
};
const route = (from, to, width, height) => [...strides(to.x - from.x, width, 'd', 'a'), ...strides(to.y - from.y, height, 's', 'w')];

// Visits the cells in the given order (or the nearest first) and picks each; returns the keys.
const visit = ({ from, cells, width, height, nearest }) => {
  if (cells.length === 0) return [];
  const cost = (cell) => route(from, cell, width, height).length;
  const next = nearest ? cells.reduce((best, cell) => (cost(cell) < cost(best) ? cell : best)) : cells[0];
  return [...route(from, next, width, height), PICK, ...visit({ from: next, cells: cells.filter((cell) => cell !== next), width, height, nearest })];
};

const cellsWhere = (grid, wanted) => grid.flatMap((row, y) => row.map((value, x) => ({ x, y, value }))).filter(wanted);

const cyberpunk = (stage) => {
  const width = stage.grid[0].length;
  const height = stage.grid.length;
  const start = { x: stage.x, y: stage.y };
  const steps = stage.answers.slice(stage.currentAnswerIndex).reduce(
    (done, answer) => {
      const cost = (cell) => route(done.at, cell, width, height).length;
      const cell = cellsWhere(stage.grid, (c) => c.value === answer).reduce((best, c) => (cost(c) < cost(best) ? c : best));
      return { at: cell, keys: [...done.keys, ...route(done.at, cell, width, height), PICK] };
    },
    { at: start, keys: [] },
  );
  return steps.keys;
};

const mines = (stage) => {
  if (stage.memoryPhase) return [];
  const cells = cellsWhere(stage.minefield, (c) => c.value && !stage.answer[c.y][c.x]);
  return visit({ from: { x: stage.x, y: stage.y }, cells, width: stage.minefield[0].length, height: stage.minefield.length, nearest: true });
};

const persuade = (stage) => [...strides(stage.correctIndex - stage.index, stage.choices.length, 'w', 's'), PICK];

// The minigames, told apart by the fields of their state: [kind, is it this game, keys to press now].
const GAMES = [
  ['countdown', (s) => 'count' in s, () => []],
  ['slash', (s) => 'guardingTime' in s, (s) => (s.phase === 1 ? [PICK] : [])],
  ['bracket', (s) => 'left' in s, (s) => [...s.left.slice(0, s.left.length - s.right.length)].toReversed().map((open) => CLOSING[open])],
  ['cheat', (s) => 'code' in s, (s) => s.code.slice(s.index).map((arrow) => STEPS[arrow])],
  ['bribe', (s) => 'choices' in s, persuade],
  ['backward', (s) => 'guess' in s, (s) => [...s.answer.slice(s.guess.length)]],
  ['wires', (s) => 'wiresToCut' in s, (s) => [...s.wiresToCut].toSorted((a, b) => a - b).map((index) => String(index + 1))],
  ['cyberpunk', (s) => 'grid' in s, cyberpunk],
  ['mines', (s) => 'minefield' in s, mines],
];

// What to press on the given stage of an infiltration: { kind, keys }. No keys means waiting.
export const solve = (stage) => {
  const game = GAMES.find(([, matches]) => matches(stage));
  return game === undefined ? { kind: 'idle', keys: [] } : { kind: game[0], keys: game[2](stage) };
};

// 'running', 'won' or 'lost', from the state object of the game's infiltration.
export const standing = (model) => {
  if (model.clearSubscription !== null) return 'running';
  return solve(model.stage).kind === 'idle' && model.gameStartTimestamp > 0 ? 'won' : 'lost';
};
