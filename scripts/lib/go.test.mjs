import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MATCH, cheatRoll, cheatWorks, coords, decide, pickMatch, secondMove, shouldCheat } from './go.js';

const flat = (...rows) => Array.from({ length: rows.length }, (_, x) => rows.map((row) => row[x]).join('')).join('');

test('decide ends a won game when the opponent has passed', () => {
  const cells = flat('.X.O.', '.X.O.', '.X.O.', '.X.O.', '.X.O.');
  const ranking = [{ at: 0, value: 0.9 }];
  assert.deepEqual(decide({ cells, komi: -1, opponentPassed: true, ranking }), { type: 'pass' });
  assert.deepEqual(decide({ cells, komi: -1, opponentPassed: false, ranking }), { type: 'move', at: 0 });
});

test('decide keeps playing a lost game unless it is hopeless', () => {
  const cells = flat('.X.O.', '.X.O.', '.X.O.', '.X.O.', '.X.O.');
  assert.deepEqual(decide({ cells, komi: 7.5, opponentPassed: true, ranking: [{ at: 3, value: 0.4 }] }), { type: 'move', at: 3 });
  assert.deepEqual(decide({ cells, komi: 7.5, opponentPassed: true, ranking: [{ at: 3, value: 0.01 }] }), { type: 'pass' });
  assert.deepEqual(decide({ cells, komi: 7.5, opponentPassed: false, ranking: [] }), { type: 'pass' });
});

test('shouldCheat wants a fair first chance and a good later one', () => {
  assert.equal(shouldCheat(0.65, 0), true);
  assert.equal(shouldCheat(0.5, 0), false);
  assert.equal(shouldCheat(0.7, 1), false);
  assert.equal(shouldCheat(0.85, 3), true);
});

test('coords turns a point index into x and y', () => {
  assert.deepEqual(coords(7, 5), [1, 2]);
});

test('pickMatch takes a valid override, else the 5x5 Illuminati board', () => {
  assert.deepEqual(pickMatch(null), MATCH);
  assert.deepEqual(pickMatch({ opponent: 'Daedalus', size: 7 }), { opponent: 'Daedalus', size: 7, cheats: true });
  assert.deepEqual(pickMatch({ opponent: 'Daedalus', size: 6 }), MATCH);
  assert.deepEqual(pickMatch({ cheats: false }), { ...MATCH, cheats: false });
});

test('secondMove skips points that only the first move emptied', () => {
  const cells = 'XO.......';
  assert.deepEqual(secondMove(cells, [{ at: 1 }, { at: 4 }]), { at: 4 });
  assert.equal(secondMove(cells, [{ at: 0 }]), undefined);
});

test('pickMatch plays Daedalus while the run earns its reputation', () => {
  // Every second win in a row against a faction we are a member of adds favor (worth 2000
  // reputation), and its bonus raises the reputation of faction work.
  assert.deepEqual(pickMatch(null, 'hold'), { ...MATCH, opponent: 'Daedalus' });
  assert.deepEqual(pickMatch(null, 'pending'), MATCH);
  assert.deepEqual(pickMatch(null, ''), MATCH);
  assert.deepEqual(pickMatch({ opponent: 'Tetrads', size: 7 }, 'hold'), { opponent: 'Tetrads', size: 7, cheats: true });
});

test('pickMatch plays the hidden opponent once the red pill is installed: its bonus is the hacking level the BitNode ends on', () => {
  assert.deepEqual(pickMatch(null, '', true), { opponent: '????????????', size: 19, cheats: true });
  assert.deepEqual(pickMatch(null, 'hold', true), { opponent: '????????????', size: 19, cheats: true });
  assert.equal(pickMatch(null, '', false).opponent, 'Illuminati');
  // The dev override still wins.
  assert.equal(pickMatch({ opponent: 'Netburners', size: 7 }, '', true).opponent, 'Netburners');
});

test('cheatRoll is the first number of the game\'s Wichmann-Hill generator seeded with the play time', () => {
  // Reference values from Casino/RNG.ts WHRNG(seed).random().
  assert.equal(cheatRoll(0), 0);
  assert.equal(cheatRoll(1234567.891), 0.9023531596291616);
  assert.equal(cheatRoll(98765432.1), 0.40670868456084497);
  assert.equal(cheatRoll(3600000000.5), 0.00000846545448742431);
});

test('cheatWorks: a cheat succeeds exactly when the roll is at most the chance', () => {
  assert.equal(cheatWorks(98765432.1, 0.5), true);
  assert.equal(cheatWorks(98765432.1, 0.4), false);
  assert.equal(cheatWorks(1234567.891, 1), true);
  assert.equal(cheatWorks(undefined, 1), false); // no play time known: never
});
