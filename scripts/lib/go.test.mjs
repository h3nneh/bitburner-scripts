import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chainAt, chooseMove, pickOpponent, place, regionOwner } from './go.js';

// Boards are written as rows for readability and turned into the game's column strings.
const board = (...rows) => Array.from({ length: rows[0].length }, (_, x) => rows.map((row) => row[x]).join(''));
const all = (b) => b.map((column) => [...column].map((point) => point === '.'));

test('chainAt collects a chain and its liberties', () => {
  const b = board('XX.', 'O..', '...');
  const chain = chainAt(b, 0, 0);
  assert.equal(chain.stones.length, 2);
  assert.equal(chain.liberties.length, 2);
  assert.equal(chainAt(b, 0, 1).liberties.length, 2);
});

test('place removes captured chains', () => {
  const b = board('XO.', '...', '...');
  const after = place(b, 0, 1, 'O');
  assert.equal(after[0][0], '.');
  assert.equal(after[0][1], 'O');
});

test('regionOwner tells own territory from contested points', () => {
  const b = board('.X.', 'XX.', '..O');
  assert.equal(regionOwner(b, 0, 0), 'X');
  assert.equal(regionOwner(b, 2, 0), 'both');
  assert.equal(regionOwner(board('...', '...', '...'), 1, 1), 'none');
});

test('chooseMove captures a chain in atari', () => {
  const b = board('XO.', 'XX.', '...');
  assert.deepEqual(chooseMove(b, all(b)), [2, 0]);
});

test('chooseMove saves an own chain in atari', () => {
  const b = board('OX..', 'OO..', '....', '....');
  const move = chooseMove(b, all(b));
  assert.deepEqual(move, [2, 0]);
});

test('chooseMove does not fill its own eye and passes when nothing is contested', () => {
  const b = board('.XO', 'XXO', 'OOO');
  assert.equal(chooseMove(b, all(b)), null);
});

test('chooseMove avoids self-atari and respects the valid moves', () => {
  const b = board('.O.', 'O..', '...');
  const move = chooseMove(b, all(b));
  assert.notDeepEqual(move, [0, 0]);
  const none = b.map((column) => [...column].map(() => false));
  assert.equal(chooseMove(b, none), null);
});

test('pickOpponent takes the most valuable opponent that is still being beaten', () => {
  assert.equal(pickOpponent({}), 'Illuminati');
  const stats = { Illuminati: { wins: 0, losses: 4 }, Daedalus: { wins: 1, losses: 5 }, 'The Black Hand': { wins: 3, losses: 2 } };
  assert.equal(pickOpponent(stats), 'The Black Hand');
  const lost = Object.fromEntries(['Illuminati', 'Daedalus', 'The Black Hand', 'Tetrads', 'Slum Snakes', 'Netburners'].map((name) => [name, { wins: 0, losses: 9 }]));
  assert.equal(pickOpponent(lost), 'Netburners');
});
