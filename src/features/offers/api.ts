import { useQuery, useQueryClient } from '@tanstack/react-query';
import { approxLocation } from '@/features/permissions/PermissionPrimer';
import { convert } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import { pickBaskets, type Basket, type BasketItem } from './basket';
import { around, pickOffers, RADIUS_KM, type Match, type Offer, type Point, type PriceRow, type Reference, type Store } from './offers';

export type Offers = {
  offers: Offer[];
  reference: Reference | null;
  /** The user's rounded location, or null when location isn't allowed. */
  here: Point | null;
  /** Day the official prices are from (YYYY-MM-DD). */
  day: string | null;
};

/**
 * Cheaper places for a product the user buys regularly. The server says which official products match it
 * (cached for a month); today's prices in shops within RADIUS_KM are read here. Only the search square (from the
 * location rounded to about 1 km) goes to the database; it is never stored or sent to Gemini.
 */
export function useOffers(itemKey: string) {
  return useQuery({
    queryKey: ['offers', itemKey],
    staleTime: 3_600_000,
    // Gemini is sometimes busy for a moment; a product with no matches is no error.
    retry: 2,
    queryFn: async (): Promise<Offers> => {
      const { data, error } = await supabase.functions.invoke('find-offers', { body: { item_key: itemKey } });
      if (error) throw error;
      const { matches, reference } = data as { matches: Match[]; reference: Reference | null };
      const [here, latest] = await Promise.all([
        approxLocation().catch(() => null),
        supabase.from('price_updates').select('day').order('day', { ascending: false }).limit(1).maybeSingle(),
      ]);
      const day = (latest.data?.day as string | undefined) ?? null;
      // shortcut: the first 600 matching products only (they go in the URL); split the query if a product needs more.
      const ids = matches.flatMap((m) => m.ids).slice(0, 600);
      if (!ids.length) return { offers: [], reference, here, day };

      let q = supabase
        .from('store_prices')
        .select('product_id, price_minor, promo_minor, store:price_stores!inner(id, chain, name, lat, lng, precise)')
        .in('product_id', ids);
      if (here) {
        const box = around(here, RADIUS_KM);
        q = q.gte('store.lat', box.south).lte('store.lat', box.north).gte('store.lng', box.west).lte('store.lng', box.east);
      }
      const { data: rows, error: rowsErr } = await q.order('price_minor').limit(1000);
      if (rowsErr) throw rowsErr;
      // Official prices are in euro; BGN converts at the fixed rate, other currencies can't be compared.
      const paid = reference ? convert(reference.unit_price_minor, reference.currency, 'EUR') : null;
      return { offers: pickOffers(rows as unknown as PriceRow[], matches, reference, paid, here), reference, here, day };
    },
  });
}

export type Baskets = {
  baskets: Basket[];
  /** Products on the list that no shop's official prices seem to have. */
  unmatched: string[];
  here: Point | null;
  day: string | null;
};

/**
 * Which official products match each name on the list (from the server, cached there for a month). Kept apart from
 * the prices so the shopping list can ask for it ahead of time and the cheapest-shop screen opens fast.
 */
const basketMatches = (names: string[]) => {
  // shortcut: the first 30 products of the list (the server's limit); a longer list would be split in two calls.
  const list = names.slice(0, 30);
  return {
    queryKey: ['basket-matches', list],
    staleTime: 3_600_000,
    retry: 2,
    queryFn: async (): Promise<BasketItem[]> => {
      const { data, error } = await supabase.functions.invoke('find-basket', { body: { item_keys: list } });
      if (error) throw error;
      const found = (data as { items: { item_key: string; matches: Match[] | null; reference: Reference | null }[] }).items;
      return list.map((name) => {
        const f = found.find((x) => x.item_key === name.trim().toLowerCase());
        return { name, matches: f?.matches ?? [], size: f?.reference ? { amount: f.reference.amount, unit: f.reference.unit } : null };
      });
    },
  };
};

/** Matches the list's products in the background while the list is open; renders nothing and never re-renders. */
export function usePrepareBasket(names: string[]) {
  useQuery({ ...basketMatches(names), enabled: names.length > 0, notifyOnChangeProps: [] });
}

/**
 * The one shop near the user that sells the shopping list for least: the matches from basketMatches, and today's
 * prices in shops within RADIUS_KM read here, as in useOffers.
 */
export function useBasket(names: string[]) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['basket', names],
    enabled: names.length > 0,
    staleTime: 3_600_000,
    retry: 2,
    queryFn: async (): Promise<Baskets> => {
      const [here, latest, items] = await Promise.all([
        approxLocation().catch(() => null),
        supabase.from('price_updates').select('day').order('day', { ascending: false }).limit(1).maybeSingle(),
        client.fetchQuery(basketMatches(names)),
      ]);
      const day = (latest.data?.day as string | undefined) ?? null;
      if (!here) return { baskets: [], unmatched: [], here, day };

      const box = around(here, RADIUS_KM);
      const [stores, ...prices] = await Promise.all([storesNear(box), ...items.map((it) => pricesNear(it.matches.flatMap((m) => m.ids).slice(0, 600), box))]);
      // Prices come without their shop, which is read once above: far less to download than the shop with every price.
      const rows = prices.flat().flatMap((p) => {
        const store = stores.get(p.store_id);
        return store ? [{ ...p, store }] : [];
      });
      return { baskets: pickBaskets(items, rows, here), unmatched: items.filter((it) => !it.matches.length).map((it) => it.name), here, day };
    },
  });
}

type Box = ReturnType<typeof around>;

/** Pages through a query of up to 5000 rows. */
async function pages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  // shortcut: 5000 rows at most; a city would need far more shops than Sofia to pass it.
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return rows;
}

/** Shops inside `box` that are placed at their street address. */
async function storesNear(box: Box) {
  const stores = await pages<Store>((from, to) =>
    supabase
      .from('price_stores')
      .select('id, chain, name, lat, lng, precise')
      .eq('precise', true)
      .gte('lat', box.south)
      .lte('lat', box.north)
      .gte('lng', box.west)
      .lte('lng', box.east)
      .order('id')
      .range(from, to),
  );
  return new Map(stores.map((s) => [s.id, s]));
}

/** Today's prices of the products in the shops of storesNear. */
function pricesNear(ids: number[], box: Box) {
  if (!ids.length) return Promise.resolve([]);
  return pages<Omit<PriceRow, 'store'> & { store_id: number }>((from, to) =>
    supabase
      .from('store_prices')
      // An empty embed only filters by the shop; its columns aren't sent.
      .select('product_id, price_minor, promo_minor, store_id, price_stores!inner()')
      .in('product_id', ids)
      .eq('price_stores.precise', true)
      .gte('price_stores.lat', box.south)
      .lte('price_stores.lat', box.north)
      .gte('price_stores.lng', box.west)
      .lte('price_stores.lng', box.east)
      .order('product_id')
      .order('store_id')
      .range(from, to),
  );
}
