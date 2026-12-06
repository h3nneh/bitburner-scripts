import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MEGACORPS, REP_GOAL, openCompanies } from './company.js';

test('openCompanies lists megacorps whose faction is not joined yet, closest to the goal first', () => {
  const joined = ['ECorp', 'Fulcrum Secret Technologies'];
  const reps = { MegaCorp: 1000, NWO: 250000, 'Four Sigma': REP_GOAL + 1 };
  const open = openCompanies(joined, (company) => reps[company] ?? 0);
  assert.deepEqual(open.slice(0, 3), ['Four Sigma', 'NWO', 'MegaCorp']);
  assert.equal(open.includes('ECorp'), false);
  assert.equal(open.includes('Fulcrum Technologies'), false);
  assert.equal(open.length, MEGACORPS.length - 2);
});
