import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playGame } from './goplay.js';
import { play } from './goboard.js';

// A stand-in for ns.go: white always passes, so our first pass ends the game. playtime: the
// player's total play time (0 gives a cheat roll of 0: every cheat works). cheatOk: whether the
// game really applies cheats.
const fakeNs = ({ n = 19, playtime = 0, cheatOk = true } = {}) => {
  let cells = '.'.repeat(n * n);
  const history = [];
  const calls = { two: 0, remove: 0, moves: 0, passes: 0 };
  let over = false;
  const columns = () => Array.from({ length: n }, (_, x) => cells.slice(x * n, x * n + n));
  const put = (x, y) => {
    history.unshift(columns());
    cells = play(cells, x * n + y, 'X') ?? cells;
  };
  const answer = () => Promise.resolve(over ? { type: 'gameOver' } : { type: 'pass' });
  const go = {
    getBoardState: columns,
    getMoveHistory: () => history,
    getCurrentPlayer: () => (over ? 'None' : 'Black'),
    getGameState: () => ({ komi: 9.5 }),
    opponentNextTurn: answer,
    makeMove: (x, y) => { calls.moves += 1; put(x, y); return answer(); },
    passTurn: () => { calls.passes += 1; over = true; return answer(); },
    cheat: {
      getCheatSuccessChance: () => 0.3,
      playTwoMoves: (x1, y1, x2, y2) => { calls.two += 1; if (cheatOk) { put(x1, y1); put(x2, y2); } return answer(); },
      removeRouter: () => { calls.remove += 1; return answer(); },
    },
  };
  return { ns: { go, getPlayer: () => ({ totalPlaytime: playtime }) }, calls };
};

test('playGame on the big board plays moves until nothing gains, then passes', async () => {
  const { ns, calls } = fakeNs();
  const game = await playGame(ns, false);
  assert.ok(game.moves > 1);
  assert.equal(calls.passes, 1);
  assert.equal(game.cheats, 0);
});

test('playGame cheats whenever the known roll succeeds', async () => {
  const { ns, calls } = fakeNs({ playtime: 0 });
  const game = await playGame(ns, true);
  assert.ok(calls.two > 0);
  assert.equal(game.cheats, calls.two + calls.remove);
  assert.equal(game.missed, 0);
});

test('playGame never cheats on a known failing roll', async () => {
  const { ns, calls } = fakeNs({ playtime: 1234567.891 }); // roll 0.90 against a chance of 0.3
  await playGame(ns, true);
  assert.equal(calls.two + calls.remove, 0);
});

test('playGame stops trusting the roll once a sure cheat failed', async () => {
  const { ns } = fakeNs({ playtime: 0, cheatOk: false });
  const game = await playGame(ns, true);
  assert.equal(game.missed, 1);
  // Afterwards only the chance counts, and 0.3 is too low for a risky cheat.
  assert.equal(game.cheats, 1);
});
