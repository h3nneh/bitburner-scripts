import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseFaction, missingRep } from './work.js';

const faction = (name, rep, goals) => ({ name, rep, goals });

test('missingRep is the distance to the highest goal', () => {
  assert.equal(missingRep(faction('a', 100, [50, 400])), 300);
  assert.equal(missingRep(faction('a', 500, [50, 400])), 0);
  assert.equal(missingRep(faction('a', 0, [])), 0);
});

test('chooseFaction works for the faction that is closest to having everything', () => {
  const factions = [faction('far', 0, [1e6]), faction('near', 9000, [10000]), faction('done', 500, [100])];
  assert.equal(chooseFaction(factions).name, 'near');
  assert.equal(chooseFaction([faction('done', 500, [100])]), null);
  assert.equal(chooseFaction([]), null);
});

test('chooseFaction skips factions that cannot be worked for', () => {
  const factions = [faction('Bladeburners', 0, [10]), faction('Slum Snakes', 0, [10]), faction('ok', 0, [1000])];
  assert.equal(chooseFaction(factions, ['Slum Snakes']).name, 'ok');
});

test('chooseFaction works for Daedalus first: its red pill ends the BitNode', () => {
  const factions = [faction('near', 9000, [10000]), faction('Daedalus', 0, [2.5e6])];
  assert.equal(chooseFaction(factions).name, 'Daedalus');
  assert.equal(chooseFaction([faction('near', 9000, [10000]), faction('Daedalus', 3e6, [2.5e6])]).name, 'near');
});
