import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetAlerts, budgetLevel } from './budget.ts';
import { likePattern } from './search.ts';

test('budgetLevel reports 80% and 100%', () => {
  assert.deepEqual([7999, 8000, 9999, 10000, 15000].map((s) => budgetLevel(s, 10000)), [0, 80, 80, 100, 100]);
  assert.equal(budgetLevel(500, 0), 0);
});

test('budgetAlerts fires once per level and forgets only with complete totals', () => {
  assert.deepEqual(budgetAlerts({}, { total: 80, drinks: 0 }, true), { next: { total: 80, drinks: 0 }, fire: ['total'] });
  assert.deepEqual(budgetAlerts({ total: 80, drinks: 100 }, { total: 100, drinks: 100 }, true).fire, ['total']);
  assert.deepEqual(budgetAlerts({ total: 100 }, { total: 0 }, true).next, { total: 0 });
  assert.deepEqual(budgetAlerts({ total: 100 }, { total: 0 }, false), { next: { total: 100 }, fire: [] });
  // A removed budget is forgotten, so setting it again can alert again.
  assert.deepEqual(budgetAlerts({ drinks: 100 }, {}, true).next, {});
});

test('likePattern neutralises wildcards and quotes', () => {
  assert.equal(likePattern(' мляко '), '%мляко%');
  assert.equal(likePattern('3% "a"\\*_'), '%3_ _a____%');
});
