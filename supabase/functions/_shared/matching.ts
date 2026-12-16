// Which official shop products are the shopper's product or one they could buy instead (used by find-offers).
import { perUnit, UNITS, type Unit } from './units.ts';

export type Candidate = { name: string; ids: number[] };
export type Picked = { reference: { amount: number; unit: Unit } | null; matches: { n: number; same_product: boolean; amount: number; unit: Unit }[] };

const size = (what: string) => ({
  amount: { type: 'number', description: `size of ${what}, e.g. 500 for 500 ml` },
  unit: { type: 'string', enum: UNITS, description: 'g, kg, ml, l, or pc for items sold by count' },
});

export const MATCH_SCHEMA = {
  type: 'object',
  properties: {
    reference: {
      type: 'object',
      description: "the package the shopper bought, read from the product name; 1 kg if it is sold by weight, 1 pc if no size is given",
      properties: size('that package'),
      required: ['amount', 'unit'],
    },
    matches: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'integer', description: 'number of the shop product in the list' },
          same_product: { type: 'boolean', description: 'true only for the same brand and kind; false for another brand of the same kind' },
          ...size('this shop product, read from its name; 1 kg if it is sold by weight'),
        },
        required: ['n', 'same_product', 'amount', 'unit'],
      },
    },
  },
  required: ['reference', 'matches'],
};

export const matchPrompt = (product: string, list: Candidate[]) =>
  [
    `A shopper in Bulgaria regularly buys "${product}".`,
    'These products are sold in Bulgarian shops:',
    ...list.map((c, n) => `${n}. ${c.name}`),
    'Work out the package size the shopper bought.',
    'Then pick the shop products that are the same product, or that the shopper could buy instead because they are the same kind',
    '(e.g. another brand of 3% fresh cow milk, but not goat milk, flavoured milk, yogurt or a multipack). Skip everything else.',
    'Give each pick its package size, read from its name.',
  ].join('\n');

/** The picks as stored matches, plus the shopper's price per kg / l / piece; picks that can't be compared are dropped. */
export function toMatches(picked: Picked | null, list: Candidate[], paidMinor: number, currency: string) {
  const ref = picked?.reference && perUnit(paidMinor, picked.reference.amount, picked.reference.unit);
  const reference = picked?.reference && ref ? { ...picked.reference, base: ref.base, unit_price_minor: ref.minor, currency } : null;
  const seen = new Set<number>();
  const matches = (picked?.matches ?? []).flatMap((m) => {
    const c = list[m.n];
    const unit = c && perUnit(1, m.amount, m.unit);
    if (!c || !unit || seen.has(m.n) || (reference && unit.base !== reference.base)) return [];
    seen.add(m.n);
    return [{ ids: c.ids, name: c.name, same_product: m.same_product, amount: m.amount, unit: m.unit }];
  });
  return { reference, matches };
}
