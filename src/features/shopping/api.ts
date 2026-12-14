import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { supabase } from '@/lib/supabase';
import { applyChange, type Change, type ShoppingItem } from './list';

export function useShoppingList() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['shopping', session?.user.id],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from('shopping_items').select('id, name, done').order('created_at');
      if (error) throw error;
      return data as ShoppingItem[];
    },
  });
}

/** Changes the list on screen right away; if saving fails, the saved list comes back. */
export function useChangeShopping() {
  const qc = useQueryClient();
  const { session } = useAuth();
  const queryKey = ['shopping', session?.user.id];
  return useMutation({
    mutationKey: ['shopping'],
    // One at a time, so quick taps are saved in the order they were made.
    scope: { id: 'shopping' },
    mutationFn: async (change: Change) => {
      const table = supabase.from('shopping_items');
      const { error } = await (change.type === 'add'
        ? table.insert(change.item)
        : change.type === 'clear'
          ? table.delete().eq('done', true)
          : table.update({ done: change.done }).eq('id', change.id));
      if (error) throw error;
    },
    onMutate: async (change) => {
      await qc.cancelQueries({ queryKey });
      const before = qc.getQueryData<ShoppingItem[]>(queryKey);
      qc.setQueryData<ShoppingItem[]>(queryKey, (list = []) => applyChange(list, change));
      return before;
    },
    onError: (_e, _change, before) => qc.setQueryData(queryKey, before),
    // Refetching between quick taps would briefly undo the ones still being saved.
    onSettled: () => (qc.isMutating({ mutationKey: ['shopping'] }) === 1 ? qc.invalidateQueries({ queryKey }) : undefined),
  });
}
