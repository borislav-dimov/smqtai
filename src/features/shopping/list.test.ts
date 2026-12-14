import assert from 'node:assert/strict';
import { test } from 'node:test';
import { latestByShop, productsOf } from '../receipts/products.ts';
import { additionOf, applyChange } from './list.ts';

const milk = { id: '1', name: 'Milk', done: true };
const bread = { id: '2', name: 'Bread', done: false };

test('adding never puts a product on the list twice', () => {
  assert.deepEqual(additionOf([milk, bread], ' milk ', 'x'), { type: 'tick', id: '1', done: false });
  assert.equal(additionOf([milk, bread], 'BREAD', 'x'), null);
  assert.equal(additionOf([], '  ', 'x'), null);
  assert.deepEqual(additionOf([], ' Eggs ', 'x'), { type: 'add', item: { id: 'x', name: 'Eggs', done: false } });
});

test('clearing removes only ticked items', () => {
  assert.deepEqual(applyChange([milk, bread], { type: 'clear' }), [bread]);
  assert.deepEqual(applyChange([bread], { type: 'tick', id: '2', done: true }), [{ ...bread, done: true }]);
});

const buy = (key: string, id: string, day: number, price: number, shop: string | null) => ({
  name_normalized: key,
  unit_price_minor: price,
  receipt: { id, purchased_at: new Date(2026, 0, day).toISOString(), currency: 'EUR', merchant: shop ? { name: shop } : null },
});

test('products count receipts, not lines, and keep the newest price', () => {
  const items = [buy('milk', 'a', 1, 100, 'Lidl'), buy('milk', 'b', 9, 120, 'Billa'), buy('milk', 'b', 9, 120, 'Billa'), buy('milk', 'c', 5, 90, 'Lidl'), buy('bread', 'a', 1, 80, null)];
  assert.deepEqual(productsOf(items).map((p) => [p.key, p.times, p.last.unit_price_minor]), [['milk', 3, 120], ['bread', 1, 80]]);
  assert.deepEqual(latestByShop(items).map((i) => [i.receipt.merchant?.name, i.unit_price_minor]), [['Lidl', 90], ['Billa', 120]]);
});
