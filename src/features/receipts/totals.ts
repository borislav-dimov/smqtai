import { isCategory, type CategoryKey } from '@/config/categories';
import { useRates } from '@/features/rates/api';
import { useMonthCategoryTotals, useReceiptTotals } from '@/features/receipts/api';
import { useAccount } from '@/features/settings/api';
import { convert } from '@/lib/money';

/** Spending per month from `first`, converted to the user's currency; sums[i] is month first+i. */
export function useMonthSums(first: Date, count: number) {
  const account = useAccount();
  const rates = useRates();
  const currency = account.data?.settings?.currency ?? 'EUR';
  const q = useReceiptTotals(first, new Date(first.getFullYear(), first.getMonth() + count, 1));
  const sums = new Array<number>(count).fill(0);
  for (const r of q.data ?? []) {
    const d = new Date(r.purchased_at);
    const i = (d.getFullYear() - first.getFullYear()) * 12 + d.getMonth() - first.getMonth();
    const v = convert(r.total_minor, r.currency, currency, rates.data);
    if (i >= 0 && i < count && v !== null) sums[i] = (sums[i] ?? 0) + v;
  }
  return { sums, q, currency };
}

/** Spending per category for the month `ago` months back, converted to the user's currency, biggest first. */
export function useCategorySums(ago: number) {
  const account = useAccount();
  const rates = useRates();
  const currency = account.data?.settings?.currency ?? 'EUR';
  const q = useMonthCategoryTotals(ago);
  const totals = new Map<CategoryKey, number>();
  let excluded = false;
  for (const row of q.data ?? []) {
    const v = convert(row.total_price_minor, row.receipt.currency, currency, rates.data);
    if (v === null) excluded = true;
    else {
      const k = isCategory(row.category?.name) ? row.category.name : 'other';
      totals.set(k, (totals.get(k) ?? 0) + v);
    }
  }
  const sorted = [...totals].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return { sorted, excluded, q, currency };
}
