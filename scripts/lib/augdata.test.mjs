import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUG_NAMES, augsOf, multsOf, needsOf } from './augdata.js';

test('the table knows the multipliers and prerequisites the planner needs', () => {
  assert.ok(AUG_NAMES.length > 120);
  assert.deepEqual(multsOf('Hydroflame Left Arm'), { strength: 2.8 });
  assert.ok(multsOf('BitRunners Neurolink').hacking > 1);
  assert.deepEqual(needsOf('Cranial Signal Processors - Gen II'), ['Cranial Signal Processors - Gen I']);
  assert.deepEqual(needsOf('BitWire'), []);
  assert.deepEqual(multsOf('no such augmentation'), {});
  assert.deepEqual(needsOf('no such augmentation'), []);
  assert.ok(AUG_NAMES.every((name) => Object.values(multsOf(name)).every((value) => typeof value === 'number' && value > 0)));
  assert.ok(augsOf('CyberSec').includes('BitWire'));
  assert.ok(augsOf('Tian Di Hui').length >= 5);
  assert.deepEqual(augsOf('no such faction'), []);
});
