import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthOutlook, spendingFacts, type Purchase } from './assistant.ts';

const item = (name: string, unit: number, quantity = 1, category: string | null = 'dairy_eggs') => ({
  name_original: name.toUpperCase(),
  name_normalized: name,
  quantity,
  unit_price_minor: unit,
  total_price_minor: unit * quantity,
  category: category ? { name: category } : null,
});
const buy = (purchased_at: string, shop: string, currency: string, items: Purchase['items']): Purchase => ({
  purchased_at,
  currency,
  total_minor: items.reduce((s, i) => s + i.total_price_minor, 0),
  merchant: { name: shop },
  items,
});

test('spendingFacts adds up months, shops, categories and products in the main currency', () => {
  const f = spendingFacts(
    [
      // 1 December 00:30 in Sofia, still November in UTC.
      buy('2026-11-30T22:30:00Z', 'Lidl', 'EUR', [item('milk', 150, 2), item('rope', 500, 1, null)]),
      buy('2026-11-10T10:00:00Z', 'Billa', 'EUR', [item('milk', 140)]),
      buy('2025-12-20T10:00:00Z', 'Billa', 'BGN', [item('milk', 196)]),
      buy('2025-12-19T10:00:00Z', 'Migros', 'TRY', [item('milk', 5000)]),
    ],
    'EUR',
    'Europe/Sofia',
    { USD: 1.1 },
  );
  assert.deepEqual(f.months['2026-12'], { total: '8.00', receipts: 1, by_category: { other: '5.00', dairy_eggs: '3.00' }, by_shop: { Lidl: '8.00' } });
  assert.equal(f.months['2026-11']!.total, '1.40');
  assert.equal(f.months['2025-12']!.total, '1.00');
  assert.equal(f.not_converted, 1);
  assert.deepEqual(f.products[0], {
    name: 'milk',
    times: 3,
    spent: '5.40',
    latest_unit_prices: ['1.50 at Lidl on 2026-12-01', '1.40 at Billa on 2026-11-10', '1.00 at Billa on 2025-12-20'],
    cheapest_unit_price: '1.00 at Billa on 2025-12-20',
  });
  assert.deepEqual(f.recent_purchases[0]!.items, ['MILK | x2 | 3.00', 'ROPE | x1 | 5.00']);
});

test('monthOutlook counts repeating expenses that are still to come', () => {
  assert.deepEqual(monthOutlook(6584, 35000, 40000, 'EUR'), {
    spent_so_far: '65.84',
    repeating_still_to_come: '350.00',
    at_least_by_month_end: '415.84',
    budget: '400.00',
    left_now: '334.16',
    left_after_repeating: '-15.84',
  });
  assert.equal('budget' in monthOutlook(100, 0, null, 'EUR'), false);
});
