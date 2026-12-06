// Pure bookkeeping of finished IPvGO games: a short log and averages per opponent and board size.
// game: { opponent, size, win, realMs, gameMs, thinkMs, moves, score, cheats }

export const GO_LOG_FILE = 'data/go-log.txt';
const KEEP = 60; // games per opponent and board size: the rare 19x19 games stay among the quick 5x5 ones

const groupOf = (g) => `${g.opponent}|${g.size}`;

// The log with `game` added, keeping the newest `keep` games of each opponent and board size.
export const addGame = (log, game, keep = KEEP) => {
  const all = [...log, game];
  const counts = new Map();
  const kept = all.toReversed().filter((g) => {
    const seen = (counts.get(groupOf(g)) ?? 0) + 1;
    counts.set(groupOf(g), seen);
    return seen <= keep;
  });
  return kept.toReversed();
};

const mean = (games, field) => games.reduce((sum, g) => sum + (g[field] ?? 0), 0) / games.length;

// [{ opponent, size, games, wins, realMs, gameMs, thinkMs, moves, score, cheats }], averages per game.
export const summarize = (log) => {
  const groups = Map.groupBy(log, groupOf);
  return [...groups.values()].map((games) => ({
    opponent: games[0].opponent,
    size: games[0].size,
    games: games.length,
    wins: games.filter((g) => g.win).length,
    realMs: mean(games, 'realMs'),
    gameMs: mean(games, 'gameMs'),
    thinkMs: mean(games, 'thinkMs'),
    moves: mean(games, 'moves'),
    score: mean(games, 'score'),
    cheats: mean(games, 'cheats'),
  }));
};

// The log as a list, also when the file is missing or broken.
export const readLog = (text) => {
  try {
    const list = JSON.parse(text || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
