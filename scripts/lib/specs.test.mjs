import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ramText, specRows } from './specs.js';

test('ramText shows used and maximum RAM in the unit that fits the maximum', () => {
  assert.equal(ramText(12, 64), '12/64 GB');
  assert.equal(ramText(1536, 32768), '1.5/32 TB');
  assert.equal(ramText(1024 * 1024, 3 * 1024 * 1024), '1/3 PB');
  assert.equal(ramText(0, 0), '0/0 GB');
});

test('specRows sums the RAM of home, the cloud servers and the rest of the network', () => {
  const server = (host, maxRam, usedRam, root = true) => ({ host, maxRam, usedRam, root });
  const servers = [server('home', 1024, 512), server('c-0', 2048, 2048), server('c-1', 2048, 1024), server('n00dles', 4, 4), server('locked', 64, 0, false)];
  const rows = specRows({ servers, home: { cores: 6 }, training: 1200, capacity: 2900, busy: 2000 });
  assert.deepEqual(rows, [
    ['RAM in use', '3.5/5 TB'],
    ['home', '0.5/1 TB'],
    ['home cores', 6],
    ['cloud', '3/4 TB'],
    ['cloud servers', '2 × 2 TB'],
    ['network', '4/4 GB'],
    ['threads', '2000/2900 busy'],
    ['training', '1200 threads'],
  ]);
});

test('specRows copes with a network without cloud servers and unknown cores', () => {
  const rows = specRows({ servers: [{ host: 'home', maxRam: 8, usedRam: 4, root: true }], home: null, training: 0, capacity: 2, busy: 1 });
  assert.deepEqual(rows, [['RAM in use', '4/8 GB'], ['home', '4/8 GB'], ['cloud servers', 'none'], ['threads', '1/2 busy'], ['training', '0 threads']]);
});
