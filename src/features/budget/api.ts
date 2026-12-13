import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isCategory, type CategoryKey } from '@/config/categories';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRates } from '@/features/rates/api';
import { useAccount } from '@/features/settings/api';
import { convert } from '@/lib/money';
import { supabase } from '@/lib/supabase';

/** Monthly budgets per category, converted to the user's currency. One whose rate is unavailable is left out. */
export function useCategoryBudgets() {
  const { session } = useAuth();
  const account = useAccount();
  const rates = useRates();
  const currency = account.data?.settings?.currency ?? 'EUR';
  const q = useQuery({
    queryKey: ['receipts', session?.user.id, 'budgets'],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('name, monthly_budget_minor, budget_currency').not('monthly_budget_minor', 'is', null);
      if (error) throw error;
      return data as { name: string; monthly_budget_minor: number; budget_currency: string }[];
    },
  });
  const budgets: Partial<Record<CategoryKey, number>> = {};
  for (const r of q.data ?? []) {
    const v = convert(r.monthly_budget_minor, r.budget_currency, currency, rates.data);
    if (v !== null && isCategory(r.name)) budgets[r.name] = v;
  }
  return { budgets, q, currency };
}

/** Sets a category's monthly budget, or removes it when `amount` is null. */
export function useSetCategoryBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ category, amount, currency }: { category: CategoryKey; amount: number | null; currency: string }) => {
      const { error } = await supabase
        .from('categories')
        .upsert({ name: category, monthly_budget_minor: amount, budget_currency: amount === null ? null : currency }, { onConflict: 'owner_id,name' });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}
