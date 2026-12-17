import type { PackUnit } from '@/types/db';
import { chainName, fewPerChain, km, RADIUS_KM, type Match, type Point, type PriceRow, type Store } from './offers.ts';

/** A product on the shopping list with the official products that match it and the package size to price it at. */
export type BasketItem = { name: string; matches: Match[]; size: { amount: number; unit: PackUnit } | null };
/** What one product on the list costs in a shop: its cheapest match there, priced for the item's size. */
export type BasketPick = { item: string; product: string; amount: number; unit: PackUnit; price_minor: number; cost_minor: number; on_sale: boolean };
export type Basket = { store: Store; chain: string; km: number; total_minor: number; picks: BasketPick[]; missing: string[] };

const FACTOR: Record<PackUnit, number> = { g: 0.001, kg: 1, ml: 0.001, l: 1, pc: 1 };
const BASE: Record<PackUnit, string> = { g: 'kg', kg: 'kg', ml: 'l', l: 'l', pc: 'pc' };

/**
 * The shops within RADIUS_KM that sell most of the list, cheapest first. A product counts at its price per kg / l /
 * piece times the item's size, so a cheap small pack doesn't beat a better-value big one; without a size, at its
 * package price. Shops placed only at their town's centre are left out: their distance isn't known.
 */
export function pickBaskets(items: BasketItem[], rows: PriceRow[], here: Point): Basket[] {
  const byId = new Map<number, { i: number; it: BasketItem; m: Match }[]>();
  items.forEach((it, i) => it.matches.forEach((m) => m.ids.forEach((id) => byId.set(id, [...(byId.get(id) ?? []), { i, it, m }]))));
  const shops = new Map<number, { store: Store; km: number; best: Map<number, BasketPick> }>();
  for (const r of rows) {
    const { lat, lng, precise } = r.store;
    if (!precise || lat === null || lng === null) continue;
    const away = km(here, { lat, lng });
    if (away > RADIUS_KM) continue;
    for (const { i, it, m } of byId.get(r.product_id) ?? []) {
      const size = it.size;
      if (size && BASE[size.unit] !== BASE[m.unit]) continue;
      const price = r.promo_minor ?? r.price_minor;
      const cost = size ? Math.round((price / (m.amount * FACTOR[m.unit])) * size.amount * FACTOR[size.unit]) : price;
      const shop = shops.get(r.store.id) ?? { store: r.store, km: away, best: new Map() };
      shops.set(r.store.id, shop);
      const seen = shop.best.get(i);
      if (!seen || cost < seen.cost_minor)
        shop.best.set(i, { item: it.name, product: m.name, amount: m.amount, unit: m.unit, price_minor: price, cost_minor: cost, on_sale: r.promo_minor !== null });
    }
  }
  const sorted = [...shops.values()]
    .map((s) => ({
      store: s.store,
      chain: chainName(s.store.chain),
      km: s.km,
      total_minor: [...s.best.values()].reduce((sum, p) => sum + p.cost_minor, 0),
      picks: items.flatMap((_, i) => s.best.get(i) ?? []),
      // Products no shop's official prices have are said once on the screen, not under every shop.
      missing: items.flatMap((it, i) => (s.best.has(i) || !it.matches.length ? [] : it.name)),
    }))
    .sort((a, b) => b.picks.length - a.picks.length || a.total_minor - b.total_minor || a.km - b.km);
  return fewPerChain(sorted).slice(0, 10);
}
