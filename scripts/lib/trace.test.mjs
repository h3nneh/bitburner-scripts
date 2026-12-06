import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardsOf, chunkFile, nodeHours, sampleOf, sourcesOf } from './trace.js';

test('cards keep the rows of every readable status file under its name', () => {
  const files = { 'status/hack.txt': '{"at":5,"rows":[["rooted","88/88"]]}', 'status/bad.txt': 'x' };
  assert.deepEqual(cardsOf(files), { hack: [['rooted', '88/88']] });
});

test('money sources drop zero entries and round to whole dollars', () => {
  assert.deepEqual(sourcesOf({ hacking: 1234.6, stock: 0, gang: -5.2 }), { hacking: 1235, gang: -5 });
  assert.deepEqual(sourcesOf(undefined), {});
});

test('node hours come from the node clock file and are null without it', () => {
  assert.equal(nodeHours('{"reset":1,"at":2,"minutes":90}'), 1.5);
  assert.equal(nodeHours(''), null);
  assert.equal(nodeHours('broken'), null);
});

test('a sample holds the player facts, money sources and cards in a flat object', () => {
  const sample = sampleOf({
    now: 1000,
    clock: '{"minutes":120}',
    player: { skills: { hacking: 900, strength: 10, defense: 11, dexterity: 12, agility: 13, charisma: 2 }, exp: { hacking: 1e9 }, mults: { hacking: 3.5, hacking_exp: 2 }, money: 5e9, karma: -10, factions: ['CyberSec'] },
    reset: { lastAugReset: 400, lastNodeReset: 100, currentNode: 12, ownedAugs: new Map([['A', 1], ['B', 1]]) },
    sources: { sinceInstall: { hacking: 10, total: 10 } },
    income: 77.4,
    expGain: 12.3,
    files: { 'status/augs.txt': '{"at":1,"rows":[["queued","3"]]}' },
  });
  assert.deepEqual(sample, {
    t: 1000, node: 12, nodeH: 2, augReset: 400, nodeReset: 100,
    hack: 900, combat: [10, 11, 12, 13], cha: 2, hackExp: 1e9, hackMult: 3.5, hackExpMult: 2, money: 5e9, karma: -10, factions: 1,
    installed: 2, income: 77, expGain: 12.3, src: { hacking: 10, total: 10 },
    cards: { augs: [['queued', '3']] },
  });
});

test('chunk files are named after the start of the recording and a running number', () => {
  assert.equal(chunkFile(1796552163833, 3), 'data/trace/1796552163833-003.txt');
});
