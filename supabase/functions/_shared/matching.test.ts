import assert from 'node:assert/strict';
import test from 'node:test';
import { matchPrompt, toCyrillic, toLatin, toMatches } from './matching.ts';

const list = [
  { name: 'МЛЯКО ПРЯСНО ВЕРЕЯ 3% 1 Л', ids: [1, 2] },
  { name: 'Прясно мляко Olympus 3% 500 мл', ids: [3] },
  { name: 'Кисело мляко 2% 400 г', ids: [4] },
];

test('matchPrompt numbers every candidate', () => {
  assert.match(matchPrompt('прясно мляко 1 л', list), /\n0\. МЛЯКО ПРЯСНО ВЕРЕЯ 3% 1 Л\n1\. Прясно мляко Olympus/);
});

test('toMatches keeps comparable picks once and works out the price per litre', () => {
  const picked = {
    reference: { amount: 1, unit: 'l' as const },
    matches: [
      { n: 0, same_product: true, amount: 1, unit: 'l' as const },
      { n: 1, same_product: false, amount: 500, unit: 'ml' as const },
      { n: 1, same_product: false, amount: 500, unit: 'ml' as const }, // picked twice
      { n: 2, same_product: false, amount: 400, unit: 'g' as const }, // per kg, can't compare with per litre
      { n: 9, same_product: true, amount: 1, unit: 'l' as const }, // not in the list
    ],
  };
  const { reference, matches } = toMatches(picked, list, 178, 'EUR');
  assert.deepEqual(reference, { amount: 1, unit: 'l', base: 'l', unit_price_minor: 178, currency: 'EUR' });
  assert.deepEqual(matches.map((m) => m.ids), [[1, 2], [3]]);
  assert.deepEqual(toMatches(null, list, 178, 'EUR'), { reference: null, matches: [] });
  // No size for the shopper's package: every pick is kept, none can be compared.
  assert.equal(toMatches({ ...picked, reference: null }, list, 178, 'EUR').matches.length, 3);
});

test('toMatches keeps the size without a price paid', () => {
  const picked = { reference: { amount: 1, unit: 'l' as const }, matches: [{ n: 0, same_product: true, amount: 1, unit: 'l' as const }] };
  assert.deepEqual(toMatches(picked, list, null, null).reference, { amount: 1, unit: 'l', base: 'l', unit_price_minor: null, currency: null });
});

test('toCyrillic spells Latin brand names the Bulgarian way', () => {
  assert.equal(toCyrillic('Coca-Cola 0.5L'), 'кока-кола 0.5л');
  assert.equal(toCyrillic('nescafe classic'), 'нескафе класик');
  assert.equal(toCyrillic('Schweppes'), 'швепес');
  assert.equal(toCyrillic('мляко Olympus'), 'мляко олимпус');
});

test('toLatin spells Bulgarian brand names in Latin letters', () => {
  assert.equal(toLatin('Доритос'), 'doritos');
  assert.equal(toLatin('Фанта портокал 2л'), 'fanta portokal 2l');
  assert.equal(toLatin('яйца'), 'yaytsa');
});
