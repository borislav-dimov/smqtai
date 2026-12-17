// Finds the official products that match each product on the user's shopping list (see _shared/match-item.ts),
// so the app can work out which one shop near the user sells the whole list for least. Only the product names go
// to Gemini; the app reads the prices near the user itself.
import { z } from 'npm:zod@4';
import { authed, HttpError, json, logError, serve } from '../_shared/common.ts';
import { matchItem } from '../_shared/match-item.ts';

// shortcut: any name on the list may cost one Gemini call a month; add a daily cap per user if lists get abused.
const Body = z.object({ item_keys: z.array(z.string().trim().toLowerCase().min(1).max(300)).min(1).max(30) });

serve('find-basket', async (req) => {
  const { db, userId } = await authed(req);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, 'bad_request');
  const keys = [...new Set(body.data.item_keys)];

  // Products the user buys regularly also get their price paid saved, as find-offers needs it.
  const { data: paid, error } = await db.from('recurring_items').select('item_key, last_unit_price_minor, currency').in('item_key', keys);
  if (error) throw error;
  const items = await Promise.all(
    keys.map(async (key) => {
      const p = paid?.find((r) => r.item_key === key);
      // One product failing (Gemini busy) leaves it out of the basket instead of failing the whole list.
      const found = await matchItem(db, userId, key, p ?? null).catch((e) => {
        logError('find-basket', e);
        return null;
      });
      return { item_key: key, matches: found?.matches ?? null, reference: found?.reference ?? null };
    }),
  );
  return json({ items });
});
