import assert from 'node:assert/strict';
import { test } from 'node:test';
import { samePurchase } from './duplicates.ts';

const p = (purchased_at: string, merchant_id: string | null = 'm1') => ({ purchased_at, merchant_id });

test('samePurchase matches the same minute, or the same shop on the same local day', () => {
  assert.equal(samePurchase(p('2026-12-08T15:24:00Z'), p('2026-12-08T15:24:30+00:00', 'm2'), -120), true);
  assert.equal(samePurchase(p('2026-12-08T15:24:00Z'), p('2026-12-08T10:00:00Z'), -120), true);
  assert.equal(samePurchase(p('2026-12-08T15:24:00Z'), p('2026-12-08T10:00:00Z', 'm2'), -120), false);
  assert.equal(samePurchase(p('2026-12-08T15:24:00Z', null), p('2026-12-08T10:00:00Z', null), -120), false);
  // 22:30 UTC is already the next day in Sofia.
  assert.equal(samePurchase(p('2026-12-08T22:30:00Z'), p('2026-12-08T10:00:00Z'), -120), false);
});
