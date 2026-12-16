import { useQuery } from '@tanstack/react-query';
import { approxLocation } from '@/features/permissions/PermissionPrimer';
import { convert } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import { around, pickOffers, RADIUS_KM, type Match, type Offer, type Point, type PriceRow, type Reference } from './offers';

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
      // shortcut: the first 300 matching products only; a product rarely has more names across all chains.
      const ids = matches.flatMap((m) => m.ids).slice(0, 300);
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
