// Finds which official products are the shopper's product or one they could buy instead (see _shared/match-item.ts).
// The app then reads today's prices of the matches in nearby shops itself, so Gemini never gets the user's location
// or what they paid.
import { z } from 'npm:zod@4';
import { authed, HttpError, json, serve } from '../_shared/common.ts';
import { matchItem } from '../_shared/match-item.ts';

const Body = z.object({ item_key: z.string().min(1).max(300) });

serve('find-offers', async (req) => {
  const { db, userId } = await authed(req);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, 'bad_request');

  // Only products bought on 3+ receipts in 90 days, which bounds the Gemini cost per user.
  const { data: item } = await db.from('recurring_items').select('last_unit_price_minor, currency').eq('item_key', body.data.item_key).maybeSingle();
  if (!item) throw new HttpError(404, 'not_recurring');
  return json(await matchItem(db, userId, body.data.item_key, item));
});
