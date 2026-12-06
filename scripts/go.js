// Daemon: plays IPvGO games in a loop for the faction bonuses (lib/goplay.js: Monte Carlo search on
// small boards, a static score estimate on the 19x19 board, cheats when the game's roll is known).
import { pickMatch } from './lib/go.js';
import { playGame } from './lib/goplay.js';
import { GO_LOG_FILE, addGame, readLog, summarize } from './lib/golog.js';
import { statusFile, statusText } from './lib/status.js';
import { guarded } from './lib/guard.js';

const RED_PILL = 'The Red Pill';
const INSTALL_FILE = 'data/install.txt'; // 'hold' while the run earns Daedalus reputation, from act/augs.js
const FORCE_FILE = 'data/go-force.txt'; // dev: { opponent, size, cheats } instead of the default
const RECENT = 50; // games of the log behind the pace and win rate rows

const report = (ns, match, games, log, predict) => {
  const stats = ns.go.analysis.getStats();
  const recent = summarize(log.filter((g) => g.opponent === match.opponent && g.size === match.size).slice(-RECENT))[0];
  const pace = recent === undefined ? [] : [
    ['last games', `${recent.wins}/${recent.games} won · ${Math.round(recent.score)} points`],
    ['pace', `${(recent.realMs / 1000).toFixed(2)} s real · ${Math.round(recent.gameMs / 1000)} s game · ${Math.round(recent.moves)} moves · ${Math.round(recent.thinkMs)} ms search · ${recent.cheats.toFixed(1)} cheats`],
  ];
  const bonuses = Object.entries(stats).filter(([, s]) => s.wins + s.losses > 0).map(([name, s]) => [name, `${s.wins}:${s.losses} · +${s.bonusPercent.toFixed(1)} % ${s.bonusDescription}`]);
  const rows = [['playing', `${match.opponent}, ${match.size}x${match.size}`], ['games this run', games], ...bonuses, ...pace, ...(predict ? [] : [['cheats', 'roll not predictable: chance only']])];
  ns.write(statusFile('go'), statusText(rows, Date.now()), 'w');
};

const record = (ns, match, started, game) => {
  const realMs = Date.now() - started;
  const state = ns.go.getGameState();
  const entry = {
    opponent: match.opponent, size: match.size, ...(match.cheats ? {} : { noCheats: true }),
    win: state.blackScore > state.whiteScore, score: state.blackScore, white: state.whiteScore,
    realMs, gameMs: realMs * Number(ns.read('speed.txt') || 1), thinkMs: game.thinkMs, moves: game.moves, cheats: game.cheats, ...(game.missed > 0 ? { missed: game.missed } : {}),
    bonus: ns.go.analysis.getStats()[match.opponent]?.bonusPercent ?? 0, at: Date.now(),
  };
  const log = addGame(readLog(ns.read(GO_LOG_FILE)), entry);
  ns.write(GO_LOG_FILE, JSON.stringify(log), 'w');
  return log;
};

const readForce = (ns) => {
  try {
    return JSON.parse(ns.read(FORCE_FILE) || 'null');
  } catch {
    return null;
  }
};

/** @param {NS} ns */
export const main = guarded('go.js', async (ns) => {
  ns.disableLog('ALL');
  let log = readLog(ns.read(GO_LOG_FILE));
  let predict = true; // cheat on a known roll; off for good once such a cheat failed (see lib/goplay.js)
  for (let games = 0; ; games += 1) {
    const match = pickMatch(readForce(ns), ns.read(INSTALL_FILE), ns.getResetInfo().ownedAugs.has(RED_PILL));
    const fresh = ns.go.getCurrentPlayer() === 'None';
    if (fresh) ns.go.resetBoardState(match.opponent, match.size);
    report(ns, match, games, log, predict);
    const started = Date.now();
    const game = await playGame(ns, match.cheats, { predict });
    predict = predict && game.missed === 0;
    if (fresh) log = record(ns, match, started, game);
  }
});
