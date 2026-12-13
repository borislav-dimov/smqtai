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

/** Integer minor units -> "12.34" for the currency. */
export const fromMinor = (minor: number, currency: string) => (minor / 10 ** FRACTION(currency)).toFixed(FRACTION(currency));

/** Same rule as `convert` in src/lib/money.ts: fixed rate for BGN, otherwise `rates` per 1 EUR. Null when a rate is missing. */
export function convertMinor(minor: number, from: string, to: string, rates: Record<string, number>): number | null {
  if (from === to) return minor;
  const perEur = (c: string) => (c === 'EUR' ? 1 : c === 'BGN' ? 1.95583 : rates[c]);
  const a = perEur(from);
  const b = perEur(to);
  if (!a || !b) return null;
  return Math.round(((minor / 10 ** FRACTION(from)) * b * 10 ** FRACTION(to)) / a);
}
