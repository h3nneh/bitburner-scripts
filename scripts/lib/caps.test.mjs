import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capabilities, lacking, byHand, played } from './caps.js';

const reset = (currentNode, owned = {}, bitNodeOptions = {}) => ({ currentNode, ownedSF: new Map(Object.entries(owned).map(([n, level]) => [Number(n), level])), bitNodeOptions });

test('a fresh save offers none of the systems that Source-Files unlock', () => {
  const caps = capabilities(reset(1));
  assert.deepEqual(Object.entries(caps).filter(([, ok]) => ok), []);
});

test('a Source-File or the BitNode itself unlocks its system', () => {
  assert.equal(capabilities(reset(1, { 4: 1 })).singularity, true);
  assert.equal(capabilities(reset(4)).singularity, true);
  assert.equal(capabilities(reset(2)).gang, true);
  assert.equal(capabilities(reset(1, { 10: 1 })).sleeves, true);
  assert.equal(capabilities(reset(1, { 10: 1 })).grafting, true);
  assert.equal(capabilities(reset(6)).bladeburner, true);
  assert.equal(capabilities(reset(1, { 7: 1 })).bladeburner, true);
  assert.equal(capabilities(reset(1, { 13: 2 })).stanek, true);
  assert.equal(capabilities(reset(1, { 5: 1 })).multipliers, true);
});

test('some systems need a higher Source-File level outside their BitNode', () => {
  assert.equal(capabilities(reset(1, { 8: 1 })).shorts, false);
  assert.equal(capabilities(reset(1, { 8: 2 })).shorts, true);
  assert.equal(capabilities(reset(8)).shorts, true);
  assert.equal(capabilities(reset(1, { 14: 1 })).goCheats, false);
  assert.equal(capabilities(reset(14)).goCheats, true);
});

test('BitNode options switch systems off again', () => {
  const all = { 2: 3, 3: 3, 6: 3, 9: 3 };
  const caps = capabilities(reset(12, all, { disableGang: true, disableCorporation: true, disableBladeburner: true, disableHacknetServer: true }));
  assert.deepEqual([caps.gang, caps.corporation, caps.bladeburner, caps.hacknetServers], [false, false, false, false]);
  assert.equal(capabilities(reset(12, all)).hacknetServers, true);
});

test('lacking names the Source-Files a script still needs', () => {
  const caps = capabilities(reset(1, { 4: 1 }));
  assert.deepEqual(lacking(['singularity'], caps), []);
  assert.deepEqual(lacking(['singularity', 'grafting', 'gang'], caps), ['SF10', 'SF2']);
  assert.deepEqual(lacking([], caps), []);
});

test('byHand: without the Singularity API, or in a rehearsal, the suite plays through the game\'s page', () => {
  assert.equal(byHand({ singularity: true }, ''), false);
  assert.equal(byHand({ singularity: false }, ''), true);
  assert.equal(byHand({ singularity: true }, '1'), true); // data/hands.txt set: a rehearsal
  assert.equal(byHand({}, ''), false); // nothing known yet
  assert.deepEqual(played({ singularity: true, gang: true }, '1'), { singularity: false, gang: true, hands: true, handEnd: true });
  assert.deepEqual(played({ singularity: true, gang: true }, ''), { singularity: true, gang: true, hands: false, handEnd: false });
  assert.deepEqual(played({ singularity: false, gang: false }, ''), { singularity: false, gang: false, hands: true, handEnd: true });
  assert.deepEqual(played({ singularity: true }, 'end'), { singularity: true, hands: false, handEnd: true }); // only the BitNode's end is rehearsed
});
