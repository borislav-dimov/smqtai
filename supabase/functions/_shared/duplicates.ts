type Purchase = { purchased_at: string; merchant_id: string | null };

/**
 * Whether two receipts with the same total and currency look like one purchase scanned twice:
 * same minute (the shop name may have been read differently), or same shop on the same local day.
 */
export function samePurchase(a: Purchase, b: Purchase, tzOffsetMinutes: number): boolean {
  const ta = Date.parse(a.purchased_at);
  const tb = Date.parse(b.purchased_at);
  if (Math.floor(ta / 60_000) === Math.floor(tb / 60_000)) return true;
  const day = (t: number) => Math.floor((t - tzOffsetMinutes * 60_000) / 86_400_000);
  return a.merchant_id !== null && a.merchant_id === b.merchant_id && day(ta) === day(tb);
}
