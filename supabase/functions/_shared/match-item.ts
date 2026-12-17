// Which official products (daily shop prices from kolkostruva.bg) are one of the user's products or one they could
// buy instead, with package sizes; shared by find-offers and find-basket. The database lists names that look alike
// and Gemini picks the real matches. Matches are cached for 30 days per product.
import { z } from 'npm:zod@4';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { gemini } from './common.ts';
import { MATCH_SCHEMA, matchPrompt, toCyrillic, toLatin, toMatches, type Candidate } from './matching.ts';
import { UNITS } from './units.ts';

const MONTH = 30 * 86_400_000;
/** As many names as price_candidates gives. */
const MAX = 150;
const Size = { amount: z.number().positive().max(1e6), unit: z.enum(UNITS) };
const Match = z.object({ n: z.number().int().min(0), same_product: z.boolean(), ...Size });
// One odd pick (a size of 0, say) drops that pick, not the whole answer.
const keep = (m: unknown) => {
  const r = Match.safeParse(m);
  return r.success ? [r.data] : [];
};
const Picked = z.object({
  reference: z.object(Size).nullable().catch(null),
  matches: z.array(z.unknown()).transform((all) => all.flatMap(keep).slice(0, MAX)),
});

/** The latest price the user paid for the product, when they buy it regularly. */
export type Paid = { last_unit_price_minor: number; currency: string } | null;

export async function matchItem(db: SupabaseClient, userId: string, key: string, paid: Paid) {
  const { data: cached } = await db.from('product_matches').select('matches, reference, checked_at').eq('item_key', key).maybeSingle();
  // A row saved from the shopping list has no price paid; once the product is bought regularly it is worked out again.
  const priced = !paid || cached?.reference?.unit_price_minor !== null;
  if (cached && priced && Date.now() - Date.parse(cached.checked_at) < MONTH) return cached;

  const list = await candidates(db, key);
  // Nothing alike in the shops: not cached, so the next day's prices are searched again.
  if (!list.length) return { matches: [], reference: null, checked_at: new Date().toISOString() };

  // The lite model steps in when the main one is busy or down.
  const { data } = await gemini([{ text: matchPrompt(key, list) }], MATCH_SCHEMA, { models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'] });
  const parsed = Picked.safeParse(data);
  if (!parsed.success) throw new Error('match-item: unexpected model output');
  const { matches, reference } = toMatches(parsed.data, list, paid?.last_unit_price_minor ?? null, paid?.currency ?? null);

  const row = { owner_id: userId, item_key: key, matches, reference, checked_at: new Date().toISOString() };
  const { error } = await db.from('product_matches').upsert(row, { onConflict: 'owner_id,item_key' });
  if (error) throw error;
  return { matches, reference, checked_at: row.checked_at };
}

/** Official names that look like the product's, searched in both Latin and Cyrillic letters. */
async function candidates(db: SupabaseClient, key: string): Promise<Candidate[]> {
  const queries = [...new Set([key, toCyrillic(key), toLatin(key)])];
  const found = await Promise.all(queries.map((q) => db.rpc('price_candidates', { p_query: q })));
  const lists = found.map(({ data, error }) => {
    if (error) throw error;
    return (data ?? []) as Candidate[];
  });
  // Taken in turns from each search, so one can't crowd the other out of the list.
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (let i = 0; i < MAX; i++)
    for (const c of lists.map((l) => l[i]))
      if (c && !seen.has(c.name.toLowerCase())) {
        seen.add(c.name.toLowerCase());
        out.push(c);
      }
  return out.slice(0, MAX);
}
