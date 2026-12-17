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
      description: 'the package the shopper buys, read from the product name; 1 kg if it is sold by weight; with no size in the name, the usual package of this kind among the shop products',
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

// Bulgarian letters for Latin ones, longest first, so "coca-cola" also finds "Кока-Кола" in the official list.
const LATIN: [RegExp, string][] = [
  [/sht/g, 'щ'], [/sch/g, 'ш'], [/sh/g, 'ш'], [/ch/g, 'ч'], [/zh/g, 'ж'], [/ts/g, 'ц'], [/yu/g, 'ю'], [/ya/g, 'я'], [/ph/g, 'ф'], [/th/g, 'т'],
  [/ck/g, 'к'], [/oo/g, 'у'], [/ee/g, 'и'], [/c(?=[eiy])/g, 'с'], [/x/g, 'кс'], [/j/g, 'дж'], [/([a-z])\1/g, '$1'],
];
const LETTER: Record<string, string> = {
  a: 'а', b: 'б', c: 'к', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'к', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', y: 'и', z: 'з',
};
export const toCyrillic = (name: string) => LATIN.reduce((s, [from, to]) => s.replace(from, to), name.toLowerCase()).replace(/[a-z]/g, (l) => LETTER[l]);

// And the other way, so "доритос" also finds "Doritos".
const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's',
  т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya',
};
export const toLatin = (name: string) => name.toLowerCase().replace(/[а-я]/g, (l) => CYR[l] ?? l);

/** The picks as stored matches, plus the shopper's price per kg / l / piece; picks that can't be compared are dropped. */
export function toMatches(picked: Picked | null, list: Candidate[], paidMinor: number | null, currency: string | null) {
  const ref = picked?.reference && perUnit(paidMinor ?? 0, picked.reference.amount, picked.reference.unit);
  // Without a price paid (a product only on the shopping list) the size is still kept, for the basket.
  const reference = picked?.reference && ref ? { ...picked.reference, base: ref.base, unit_price_minor: paidMinor === null ? null : ref.minor, currency } : null;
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
