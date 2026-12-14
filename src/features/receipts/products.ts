/** One bought line, with the receipt it came from. */
export type Bought = {
  name_normalized: string;
  unit_price_minor: number;
  receipt: { id: string; purchased_at: string; currency: string; merchant: { name: string } | null };
};
/** A product with its newest purchase and the number of receipts it is on. */
export type Product = { key: string; times: number; last: Bought };

const newer = (a: Bought, b: Bought) => Date.parse(a.receipt.purchased_at) > Date.parse(b.receipt.purchased_at);

/** Products from bought lines in any order, most often bought first. */
export function productsOf(items: Bought[]): Product[] {
  const map = new Map<string, { last: Bought; receipts: Set<string> }>();
  for (const i of items) {
    const p = map.get(i.name_normalized);
    if (!p) map.set(i.name_normalized, { last: i, receipts: new Set([i.receipt.id]) });
    else {
      p.receipts.add(i.receipt.id);
      if (newer(i, p.last)) p.last = i;
    }
  }
  return [...map].map(([key, p]) => ({ key, times: p.receipts.size, last: p.last })).sort((a, b) => b.times - a.times);
}

/** The newest purchase in each shop; lines without a shop are left out. */
export function latestByShop(items: Bought[]): Bought[] {
  const map = new Map<string, Bought>();
  for (const i of items) {
    const shop = i.receipt.merchant?.name;
    if (!shop) continue;
    const seen = map.get(shop);
    if (!seen || newer(i, seen)) map.set(shop, i);
  }
  return [...map.values()];
}

/** Product names are stored in lower case. */
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
