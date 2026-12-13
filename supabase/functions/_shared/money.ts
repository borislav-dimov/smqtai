const FRACTION = (currency: string) => new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;

/** "12,34" / "12.34" / "-1.5" -> integer minor units for the currency, or null. */
export function toMinor(amount: string, currency: string): number | null {
  const s = amount.replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const digits = FRACTION(currency);
  const [whole, frac = ''] = s.replace('-', '').split('.');
  const minor = Number(whole) * 10 ** digits + Math.round(Number(`0.${frac || '0'}`) * 10 ** digits);
  return Number.isSafeInteger(minor) ? (s.startsWith('-') ? -minor : minor) : null;
}

/**
 * Currency of a scanned receipt: the one printed on it, or `fallback` (the user's main currency) if none is.
 * Bulgarian receipts are issued in euro since 1 January 2026, so "BGN" read from a later one is a guess by the model.
 */
export function receiptCurrency(read: string | null, fallback: string, purchasedAt: string): string {
  const currency = read ?? fallback;
  return currency === 'BGN' && Date.parse(purchasedAt) >= Date.parse('2026-01-01T00:00:00+02:00') ? 'EUR' : currency;
}
