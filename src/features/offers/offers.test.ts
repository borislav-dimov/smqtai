import assert from 'node:assert/strict';
import test from 'node:test';
import { around, chainName, fewPerChain, km, pickOffers, type Match, type PriceRow, type Reference } from './offers.ts';

const sofia = { lat: 42.6977, lng: 23.3217 };
const store = (id: number, chain: string, lat: number | null, precise = true) => ({ id, chain, name: `Shop ${id}`, lat, lng: lat === null ? null : 23.3217, precise });
const milk: Match = { ids: [1, 2], name: 'Мляко 1 л', same_product: true, amount: 1, unit: 'l' };
const half: Match = { ids: [3], name: 'Мляко 500 мл', same_product: false, amount: 500, unit: 'ml' };
const ref: Reference = { amount: 1, unit: 'l', base: 'l', unit_price_minor: 178, currency: 'EUR' };

test('km and around agree on distances', () => {
  assert.ok(Math.abs(km(sofia, { lat: 42.7877, lng: 23.3217 }) - 10) < 0.1);
  const box = around(sofia, 15);
  assert.ok(Math.abs(km(sofia, { lat: box.north, lng: sofia.lng }) - 15) < 0.1);
  assert.ok(Math.abs(km(sofia, { lat: sofia.lat, lng: box.east }) - 15) < 0.2);
});

test('chainName drops the company in brackets', () => {
  assert.equal(chainName('ФАНТАСТИКО (ФАНТАСТИКО ГРУП ООД)'), 'ФАНТАСТИКО');
  assert.equal(chainName('Лидл България'), 'Лидл България');
});

test('pickOffers keeps cheaper shops per unit, uses sale prices and sorts by price then distance', () => {
  const rows: PriceRow[] = [
    { product_id: 1, price_minor: 178, promo_minor: null, store: store(10, 'A (A ООД)', 42.70) }, // same price: not cheaper
    { product_id: 2, price_minor: 170, promo_minor: 149, store: store(11, 'B', 42.71) }, // on sale
    { product_id: 3, price_minor: 80, promo_minor: null, store: store(12, 'C', 42.72) }, // 1.60 per litre
    { product_id: 2, price_minor: 149, promo_minor: null, store: store(13, 'B', 42.70) }, // same price, nearer
    { product_id: 1, price_minor: 100, promo_minor: null, store: store(14, 'D', 43.5) }, // 89 km away
    { product_id: 1, price_minor: 120, promo_minor: null, store: store(15, 'E', 42.70, false) }, // only the town is known
    { product_id: 99, price_minor: 1, promo_minor: null, store: store(16, 'F', 42.70) }, // not a match
    { product_id: 1, price_minor: 125, promo_minor: null, store: store(17, 'E', 42.69, false) }, // same chain, town only: folded into 15
  ];
  const offers = pickOffers(rows, [milk, half], ref, 178, sofia);
  assert.deepEqual(offers.map((o) => o.store.id), [15, 13, 11, 12]);
  const [town, near, sale, small] = offers;
  assert.equal(town.km, null);
  assert.ok(near.km! < sale.km!);
  assert.equal(sale.on_sale, true);
  assert.equal(sale.price_minor, 149);
  assert.equal(sale.regular_minor, 170);
  assert.equal(sale.save_minor, 29);
  assert.equal(small.unit_price_minor, 160);
  assert.equal(small.same_product, false);
  assert.equal(offers[0].chain, 'E');
});

test('pickOffers without a location keeps the cheapest shop of each chain', () => {
  const rows: PriceRow[] = [
    { product_id: 1, price_minor: 150, promo_minor: null, store: store(1, 'B', 42.7) },
    { product_id: 1, price_minor: 140, promo_minor: null, store: store(2, 'B', 43.2) },
    { product_id: 1, price_minor: 160, promo_minor: null, store: store(3, 'C', null) },
  ];
  const offers = pickOffers(rows, [milk], ref, 178, null);
  assert.deepEqual(offers.map((o) => [o.store.id, o.km]), [[2, null], [3, null]]);
});

test('pickOffers without a comparable price lists every match', () => {
  const rows: PriceRow[] = [{ product_id: 1, price_minor: 300, promo_minor: null, store: store(1, 'B', 42.7) }];
  assert.equal(pickOffers(rows, [milk], ref, null, sofia)[0].save_minor, null);
  assert.equal(pickOffers(rows, [milk], ref, 178, sofia).length, 0);
});

test('fewPerChain keeps the first shops of each chain so one chain cannot fill the list', () => {
  const shops = ['Lidl', 'Lidl', 'Billa', 'Lidl', 'Lidl', 'Kaufland', 'Billa'].map((chain, id) => ({ id, chain }));
  assert.deepEqual(fewPerChain(shops).map((s) => s.id), [0, 1, 2, 3, 5, 6]);
  assert.deepEqual(fewPerChain(shops, 1).map((s) => s.id), [0, 2, 5]);
});
