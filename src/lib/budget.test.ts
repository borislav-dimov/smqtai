import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetLevel } from './budget.ts';
import { likePattern } from './search.ts';

test('budgetLevel reports 80% and 100%', () => {
  assert.deepEqual([7999, 8000, 9999, 10000, 15000].map((s) => budgetLevel(s, 10000)), [0, 80, 80, 100, 100]);
  assert.equal(budgetLevel(500, 0), 0);
});

test('likePattern neutralises wildcards and quotes', () => {
  assert.equal(likePattern(' мляко '), '%мляко%');
  assert.equal(likePattern('3% "a"\\*_'), '%3_ _a____%');
});
