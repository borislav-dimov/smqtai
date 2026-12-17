import assert from 'node:assert/strict';
import test from 'node:test';
import { pickBaskets, type BasketItem } from './basket.ts';
import type { PriceRow } from './offers.ts';

const here = { lat: 42.6977, lng: 23.3217 };
const store = (id: number, lat: number, precise: boolean | null = true) => ({ id, chain: `Chain ${id} (Co ООД)`, name: `Shop ${id}`, lat, lng: 23.3217, precise });
const row = (product_id: number, s: ReturnType<typeof store>, price_minor: number, promo_minor: number | null = null): PriceRow => ({ product_id, price_minor, promo_minor, store: s });

const items: BasketItem[] = [
  { name: 'мляко', size: { amount: 1, unit: 'l' }, matches: [{ ids: [1], name: 'Мляко 1 л', same_product: true, amount: 1, unit: 'l' }, { ids: [2], name: 'Мляко 2 л', same_product: false, amount: 2, unit: 'l' }] },
  { name: 'хляб', size: null, matches: [{ ids: [3], name: 'Хляб 500 г', same_product: true, amount: 500, unit: 'g' }] },
  { name: 'coca-cola', size: null, matches: [] }, // in no shop's prices
];

test('pickBaskets prices each item at its size and ranks shops with the whole list first', () => {
  const a = store(10, 42.70), b = store(11, 42.71), c = store(12, 42.70);
  const baskets = pickBaskets(
    items,
    [
      row(1, a, 200), row(2, a, 300), row(3, a, 120), // milk 1.50/l from the 2 l pack
      row(1, b, 150, 140), row(3, b, 100), // milk on sale
      row(1, c, 100), // cheapest, but no bread
      row(3, store(13, 43.5), 50), // 89 km away
      row(3, store(14, 42.70, false), 50), // only the town is known
    ],
    here,
  );
  assert.deepEqual(baskets.map((s) => [s.store.id, s.total_minor]), [[11, 240], [10, 270], [12, 100]]);
  assert.equal(baskets[0].chain, 'Chain 11');
  assert.deepEqual(baskets[0].picks.map((p) => [p.item, p.price_minor, p.on_sale]), [['мляко', 140, true], ['хляб', 100, false]]);
  assert.equal(baskets[1].picks[0].product, 'Мляко 2 л');
  assert.equal(baskets[1].picks[0].price_minor, 300);
  assert.deepEqual(baskets[2].missing, ['хляб']);
});
