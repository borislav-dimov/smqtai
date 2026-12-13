import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { isCategory, type CategoryKey } from '@/config/categories';
import { useAuth } from '@/features/auth/AuthProvider';
import { localDay } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

export type Repeating = { id: string; name: string; amount_minor: number; currency: string; next_on: string; category: CategoryKey };

/** Adds repeating expenses that became due, when the app opens or returns to the front. Render once, while signed in. */
export function DueExpenses() {
  const qc = useQueryClient();
  useEffect(() => {
    const run = async () => {
      const { data, error } = await supabase.rpc('add_due_expenses', { p_today: localDay(new Date()) });
      if (__DEV__ && error) console.warn('Repeating expenses failed:', error.code, error.message);
      if (data) await qc.invalidateQueries({ queryKey: ['receipts'] });
    };
    void run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void run());
    return () => sub.remove();
  }, [qc]);
  return null;
}

export function useRepeating() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'repeating'],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from('repeating_expenses').select('id, name, amount_minor, currency, next_on, category:categories(name)').order('next_on');
      if (error) throw error;
      return (data as unknown as (Omit<Repeating, 'category'> & { category: { name: string } | null })[]).map(
        (r): Repeating => ({ ...r, category: isCategory(r.category?.name) ? r.category.name : 'other' }),
      );
    },
  });
}

/** Changes the amount from the next time on, or stops repeating when `amount` is null. Expenses already added stay. */
export function useEditRepeating() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, amount }: { id: string; amount: number | null }) => {
      const table = supabase.from('repeating_expenses');
      const { error } = await (amount === null ? table.delete() : table.update({ amount_minor: amount })).eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}
