import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCRIPTS } from './darknetboard.js';

// A worker whose module fails to load raises the game's error dialog before any guard can catch it.
test('every darknet worker and the daemon load and export a main function', async () => {
  for (const file of [...Object.values(SCRIPTS), 'darknet.js']) {
    const module = await import(`../${file}`);
    assert.equal(typeof module.main, 'function', file);
  }
});
