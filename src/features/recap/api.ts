import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRates } from '@/features/rates/api';
import { useCategorySums, useMonthSums } from '@/features/receipts/totals';
import { useT } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

const monthStart = (ago: number) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() - ago, 1);
};
/** "2026-11" for the month `ago` months back: the recap screen's route param. */
export const monthKey = (ago: number) => {
  const d = monthStart(ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const agoOf = (key: string) => {
  const now = new Date();
  return (now.getFullYear() - Number(key.slice(0, 4))) * 12 + now.getMonth() + 1 - Number(key.slice(5));
};
const change = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

/** Products that got more expensive in [start, end): latest unit price against the last one paid before `start`. */
function usePriceRises(start: Date, end: Date) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'rises', start.toISOString()],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('price_rises', { p_from: start.toISOString(), p_to: end.toISOString() });
      if (error) throw error;
      return (data as { item_key: string; currency: string; old_minor: number; new_minor: number }[]).map((r) => ({ ...r, percent: change(r.new_minor, r.old_minor) ?? 0 }));
    },
  });
}

/** Figures of one month, and a short text about them. Only percentages and names are sent for the text, never amounts. */
export function useRecap(month: string) {
  const { lang } = useT();
  const { session } = useAuth();
  const ago = agoOf(month);
  const start = monthStart(ago);
  const before = monthStart(ago + 1);
  const rates = useRates();
  const { sums, q: totals, currency } = useMonthSums(before, 2);
  const cats = useCategorySums(ago);
  const prevCats = useCategorySums(ago + 1);
  const rises = usePriceRises(start, monthStart(ago - 1));

  const prev = sums[0] ?? 0;
  const spent = sums[1] ?? 0;
  const inItems = cats.sorted.reduce((s, [, v]) => s + v, 0);
  const prevOf = new Map(prevCats.sorted);
  const top = cats.sorted.slice(0, 3).map(([category, amount]) => ({
    category,
    amount,
    share: Math.round((amount / inItems) * 100),
    change: change(amount, prevOf.get(category) ?? 0),
  }));
  const queries = [totals, cats.q, prevCats.q, rises];
  const isPending = rates.isPending || queries.some((q) => q.isPending);
  const isError = queries.some((q) => q.isError);

  const body = {
    month,
    language: lang,
    change: change(spent, prev),
    top: top.map(({ category, share, change }) => ({ category, share, change })),
    rises: (rises.data ?? []).map((r) => ({ name: r.item_key, percent: r.percent })),
  };
  const text = useQuery({
    queryKey: ['recap', session?.user.id, body],
    enabled: !!session && !isPending && !isError && spent > 0 && top.length > 0,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('monthly-recap', { body });
      if (error) throw error;
      return (data as { summary: string }).summary;
    },
  });

  const refetch = () => queries.forEach((q) => q.isError && void q.refetch());
  return { start, before, currency, spent, prev, top, rises: rises.data ?? [], excluded: cats.excluded, text, isPending, isError, refetch };
}
