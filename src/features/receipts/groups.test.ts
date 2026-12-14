import assert from 'node:assert/strict';
import { test } from 'node:test';
import { perDay } from '../../lib/budget.ts';
import { groupByDate } from './groups.ts';

const at = (y: number, m: number, d: number, h = 12) => ({ purchased_at: new Date(y, m - 1, d, h).toISOString() });

test('receipts are grouped into today, yesterday and months', () => {
  const now = new Date(2027, 0, 1, 9);
  const rows = [at(2027, 1, 1, 0), at(2026, 12, 31, 23), at(2026, 12, 30), at(2026, 12, 2), at(2025, 12, 2)];
  assert.deepEqual(groupByDate(rows, now).map((g) => [g.id, g.rows.length]), [['today', 1], ['yesterday', 1], ['2026-12', 2], ['2025-12', 1]]);
  assert.deepEqual(groupByDate([], now), []);
});

test('perDay splits what is left over the remaining days', () => {
  assert.equal(perDay(1000, new Date(2026, 11, 31)), 1000);
  assert.equal(perDay(1000, new Date(2026, 1, 1)), 35); // 28 days, rounded down
  assert.equal(perDay(0, new Date(2026, 1, 1)), 0);
  assert.equal(perDay(-500, new Date(2026, 1, 1)), 0);
});
