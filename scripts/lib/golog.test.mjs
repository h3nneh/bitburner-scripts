import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addGame, readLog, summarize } from './golog.js';

const game = (opponent, win, realMs, moves = 10) => ({ opponent, size: 7, win, realMs, gameMs: realMs * 100, thinkMs: 1, moves, score: win ? 20 : 10, cheats: 2 });

test('addGame keeps the newest games and leaves the list alone', () => {
  const log = [game('A', true, 5), game('A', false, 6)];
  const next = addGame(log, game('B', true, 7), 2);
  assert.deepEqual(next.map((g) => g.opponent), ['A', 'B']);
  assert.equal(log.length, 2);
});

test('summarize groups games by opponent and board size', () => {
  const rows = summarize([game('A', true, 100), game('A', false, 300), game('B', true, 50)]);
  const a = rows.find((row) => row.opponent === 'A');
  assert.equal(a.games, 2);
  assert.equal(a.wins, 1);
  assert.equal(a.realMs, 200);
  assert.equal(a.gameMs, 20000);
  assert.equal(a.moves, 10);
  assert.equal(a.cheats, 2);
  assert.equal(rows.length, 2);
});

test('summarize of nothing is empty', () => {
  assert.deepEqual(summarize([]), []);
});

test('readLog survives a missing or broken file', () => {
  assert.deepEqual(readLog(''), []);
  assert.deepEqual(readLog('{oops'), []);
  assert.deepEqual(readLog('{"a":1}'), []);
  assert.deepEqual(readLog('[1]'), [1]);
});
