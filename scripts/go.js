// Daemon: plays IPvGO games in a loop for the faction bonuses.
import { chooseMove, pickOpponent } from './lib/go.js';
import { statusFile, statusText } from './lib/status.js';
import { guarded } from './lib/guard.js';

const SIZE = 7;

const report = (ns, opponent, games) => {
  const stats = ns.go.analysis.getStats();
  const rows = [['playing', `${opponent}, ${SIZE}x${SIZE}`], ['games this run', games], ...Object.entries(stats).filter(([, s]) => s.wins + s.losses > 0).map(([name, s]) => [name, `${s.wins}:${s.losses} · +${s.bonusPercent.toFixed(1)} % ${s.bonusDescription}`])];
  ns.write(statusFile('go'), statusText(rows, Date.now()), 'w');
};

// Plays one game to the end against the opponent on the board.
const play = async (ns) => {
  let passed = false;
  if (ns.go.getCurrentPlayer() === 'White') await ns.go.opponentNextTurn(false); // e.g. after a page reload
  while (ns.go.getCurrentPlayer() !== 'None') {
    const move = chooseMove(ns.go.getBoardState(), ns.go.analysis.getValidMoves());
    const answer = move === null ? await ns.go.passTurn() : await ns.go.makeMove(move[0], move[1]);
    if (answer.type === 'gameOver' || (move === null && passed && answer.type === 'pass')) return;
    passed = move === null;
  }
};

/** @param {NS} ns */
export const main = guarded('go.js', async (ns) => {
  ns.disableLog('ALL');
  for (let games = 0; ; games += 1) {
    const opponent = games === 0 && ns.go.getCurrentPlayer() !== 'None' ? ns.go.getOpponent() : pickOpponent(ns.go.analysis.getStats());
    if (games > 0 || ns.go.getCurrentPlayer() === 'None') ns.go.resetBoardState(opponent, SIZE);
    report(ns, opponent, games);
    await play(ns);
    await ns.sleep(1000);
  }
});
