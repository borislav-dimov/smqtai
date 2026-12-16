// Finds which official products (daily shop prices from kolkostruva.bg, loaded by scripts/prices) are the
// shopper's product or one they could buy instead, with each one's package size. The database lists names that
// look alike and Gemini picks the real matches; nothing is searched on the web. Matches are cached for 30 days per
// product. The app then reads today's prices of the matches in nearby shops itself, so Gemini never gets the
// user's location or what they paid.
import { z } from 'npm:zod@4';
import { authed, gemini, HttpError, json, serve } from '../_shared/common.ts';
import { MATCH_SCHEMA, matchPrompt, toMatches, type Candidate } from '../_shared/matching.ts';
import { UNITS } from '../_shared/units.ts';

const MONTH = 30 * 86_400_000;
const Body = z.object({ item_key: z.string().min(1).max(300) });
const Size = { amount: z.number().positive().max(1e6), unit: z.enum(UNITS) };
const Match = z.object({ n: z.number().int().min(0), same_product: z.boolean(), ...Size });
// One odd pick (a size of 0, say) drops that pick, not the whole answer.
const keep = (m: unknown) => {
  const r = Match.safeParse(m);
  return r.success ? [r.data] : [];
};
const Picked = z.object({
  reference: z.object(Size).nullable().catch(null),
  matches: z.array(z.unknown()).transform((all) => all.flatMap(keep).slice(0, 60)),
});

serve('find-offers', async (req) => {
  const { db, userId } = await authed(req);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, 'bad_request');
  const key = body.data.item_key;

  const { data: cached } = await db.from('product_matches').select('matches, reference, checked_at').eq('item_key', key).maybeSingle();
  if (cached && Date.now() - Date.parse(cached.checked_at) < MONTH) return json(cached);

  // Only products bought on 3+ receipts in 90 days, which bounds the Gemini cost per user.
  const { data: item } = await db.from('recurring_items').select('item_key, last_unit_price_minor, currency').eq('item_key', key).maybeSingle();
  if (!item) throw new HttpError(404, 'not_recurring');
  const { data: candidates, error } = await db.rpc('price_candidates', { p_query: key });
  if (error) throw error;
  const list = (candidates ?? []) as Candidate[];
  // Nothing alike in the shops: not cached, so the next day's prices are searched again.
  if (!list.length) return json({ matches: [], reference: null, checked_at: new Date().toISOString() });

  // The lite model steps in when the main one is busy or down.
  const { data } = await gemini([{ text: matchPrompt(item.item_key, list) }], MATCH_SCHEMA, { models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'] });
  const parsed = Picked.safeParse(data);
  if (!parsed.success) throw new Error('find-offers: unexpected model output');
  const { matches, reference } = toMatches(parsed.data, list, item.last_unit_price_minor, item.currency);

  const row = { owner_id: userId, item_key: key, matches, reference, checked_at: new Date().toISOString() };
  const { error: saveErr } = await db.from('product_matches').upsert(row, { onConflict: 'owner_id,item_key' });
  if (saveErr) throw saveErr;
  return json({ matches, reference, checked_at: row.checked_at });
});
