// Pure bookkeeping of finished IPvGO games: a short log and averages per opponent and board size.
// game: { opponent, size, win, realMs, gameMs, thinkMs, moves, score, cheats }

export const GO_LOG_FILE = 'data/go-log.txt';
const KEEP = 200;

export const addGame = (log, game, keep = KEEP) => [...log, game].slice(-keep);

const mean = (games, field) => games.reduce((sum, g) => sum + (g[field] ?? 0), 0) / games.length;

// [{ opponent, size, games, wins, realMs, gameMs, thinkMs, moves, score, cheats }], averages per game.
export const summarize = (log) => {
  const groups = Map.groupBy(log, (g) => `${g.opponent}|${g.size}`);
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
