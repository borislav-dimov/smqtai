import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanRow, parseCsv } from './clean.mjs';

test('parseCsv reads quotes, doubled quotes, spaces before quotes and CRLF', () => {
  assert.deepEqual(parseCsv('a,"b, c","say ""hi"""\r\n1, "2",3\n'), [
    ['a', 'b, c', 'say "hi"'],
    ['1', '2', '3'],
  ]);
});

test('cleanRow keeps real sale prices and drops unusable rows', () => {
  const row = (price, promo, cat = '6') => ['68134', 'Shop 1', 'Milk 1 l', '001', cat, price, promo];
  assert.deepEqual(cleanRow(row('1.78', '1.60')), ['68134', 'Shop 1', '001', 'Milk 1 l', 6, 178, 160]);
  assert.equal(cleanRow(row('1.940000', '0.000000'))[5], 194);
  for (const promo of ['', '0', '1.78', '2.00']) assert.equal(cleanRow(row('1.78', promo))[6], null);
  assert.equal(cleanRow(row('2', ''))[5], 200);
  assert.equal(cleanRow(row('1,5', ''))[5], 150);
  assert.deepEqual(cleanRow(row('3.', '2.'))?.slice(5), [300, 200]);
  assert.equal(cleanRow(row('1.5', '', ' "86"'))[4], 86);
  assert.equal(cleanRow(row('1.5', '', '1972047017'))[4], null);
  assert.equal(cleanRow(['068134', ...row('1', '').slice(1)])[0], '68134');
  assert.equal(cleanRow(['00151', ...row('1', '').slice(1)])[0], '00151');
  assert.equal(cleanRow(['151', ...row('1', '').slice(1)])[0], '00151');
  assert.equal(cleanRow(row('', '')), null);
  assert.equal(cleanRow(row('0', '')), null);
  assert.equal(cleanRow(row('abc', '')), null);
});
