// Daemon: plays IPvGO games in a loop for the faction bonuses (Monte Carlo search, safe cheats).
import { candidates, play } from './lib/goboard.js';
import { growTree, ranking, startSearch } from './lib/gotree.js';
import { coords, decide, pickMatch, secondMove, shouldCheat } from './lib/go.js';
import { GO_LOG_FILE, addGame, readLog, summarize } from './lib/golog.js';
import { statusFile, statusText } from './lib/status.js';
import { guarded } from './lib/guard.js';

const RED_PILL = 'The Red Pill';
const INSTALL_FILE = 'data/install.txt'; // 'hold' while the run earns Daedalus reputation, from act/augs.js
const FORCE_FILE = 'data/go-force.txt'; // dev: { opponent, size, cheats } instead of the default
const SEARCH_MS = 6; // real ms of search per move (blocks the page; 12 ms won no more games)
const RECENT = 50; // games of the log behind the pace and win rate rows

const report = (ns, match, games, log) => {
  const stats = ns.go.analysis.getStats();
  const recent = summarize(log.filter((g) => g.opponent === match.opponent && g.size === match.size).slice(-RECENT))[0];
  const pace = recent === undefined ? [] : [
    ['last games', `${recent.wins}/${recent.games} won · ${Math.round(recent.score)} points`],
    ['pace', `${(recent.realMs / 1000).toFixed(2)} s real · ${Math.round(recent.gameMs / 1000)} s game · ${Math.round(recent.moves)} moves · ${Math.round(recent.thinkMs)} ms search · ${recent.cheats.toFixed(1)} cheats`],
  ];
  const bonuses = Object.entries(stats).filter(([, s]) => s.wins + s.losses > 0).map(([name, s]) => [name, `${s.wins}:${s.losses} · +${s.bonusPercent.toFixed(1)} % ${s.bonusDescription}`]);
  const rows = [['playing', `${match.opponent}, ${match.size}x${match.size}`], ['games this run', games], ...bonuses, ...pace];
  ns.write(statusFile('go'), statusText(rows, Date.now()), 'w');
};

// Ranked root moves for black on `cells` after a short search: { list, ms } (ms: real search time).
const think = (cells, seen, komi) => {
  const start = performance.now();
  const moves = candidates(cells, 'X', seen).map((m) => m.at);
  if (moves.length <= 1) return { list: moves.map((at) => ({ at, value: 0.5 })), ms: performance.now() - start };
  const search = growTree(startSearch(cells, komi, moves), SEARCH_MS);
  return { list: ranking(search), ms: performance.now() - start };
};

// Chance of the next cheat, or 0 without the cheat API (Source-File 14.2).
const cheatChance = (ns) => {
  try {
    return ns.go.cheat.getCheatSuccessChance();
  } catch {
    return 0;
  }
};

// One turn of ours: { answer, cheated, ms } with the game's answer and our search time.
const turn = async (ns, komi, cheats, opponentPassed) => { // cheats: tried so far, or null when not allowed
  const board = ns.go.getBoardState();
  const cells = board.join('');
  const n = board.length;
  const seen = new Set(ns.go.getMoveHistory().map((b) => b.join('')));
  const first = think(cells, seen, komi);
  const choice = decide({ cells, komi, opponentPassed, ranking: first.list });
  if (choice.type === 'pass') return { answer: await ns.go.passTurn(), cheated: false, ms: first.ms };
  if (cheats !== null && shouldCheat(cheatChance(ns), cheats)) {
    const second = think(play(cells, choice.at, 'X'), new Set([...seen, cells]), komi);
    const next = secondMove(cells, second.list);
    if (next !== undefined) return { answer: await ns.go.cheat.playTwoMoves(...coords(choice.at, n), ...coords(next.at, n)), cheated: true, ms: first.ms + second.ms };
  }
  return { answer: await ns.go.makeMove(...coords(choice.at, n)), cheated: false, ms: first.ms };
};

// Plays the game on the board to its end; returns { cheats, moves, thinkMs } for the log.
const playGame = async (ns, allowCheats) => {
  if (ns.go.getCurrentPlayer() === 'White') await ns.go.opponentNextTurn(false); // e.g. after a restart
  const komi = ns.go.getGameState().komi;
  let game = { cheats: 0, moves: 0, thinkMs: 0 };
  let opponentPassed = false;
  while (ns.go.getCurrentPlayer() === 'Black') {
    const { answer, cheated, ms } = await turn(ns, komi, allowCheats ? game.cheats : null, opponentPassed);
    game = { cheats: game.cheats + (cheated ? 1 : 0), moves: game.moves + 1, thinkMs: game.thinkMs + ms };
    if (answer.type === 'gameOver') break;
    opponentPassed = answer.type === 'pass';
  }
  return game;
};

const record = (ns, match, started, game) => {
  const realMs = Date.now() - started;
  const state = ns.go.getGameState();
  const entry = {
    opponent: match.opponent, size: match.size, ...(match.cheats ? {} : { noCheats: true }),
    win: state.blackScore > state.whiteScore, score: state.blackScore, white: state.whiteScore,
    realMs, gameMs: realMs * Number(ns.read('speed.txt') || 1), thinkMs: game.thinkMs, moves: game.moves, cheats: game.cheats,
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
  for (let games = 0; ; games += 1) {
    const match = pickMatch(readForce(ns), ns.read(INSTALL_FILE), ns.getResetInfo().ownedAugs.has(RED_PILL));
    const fresh = ns.go.getCurrentPlayer() === 'None';
    if (fresh) ns.go.resetBoardState(match.opponent, match.size);
    report(ns, match, games, log);
    const started = Date.now();
    const game = await playGame(ns, match.cheats);
    if (fresh) log = record(ns, match, started, game);
  }
});
