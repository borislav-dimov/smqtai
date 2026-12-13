import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useRates } from '@/features/rates/api';
import { useRecurringItems } from '@/features/receipts/api';
import { useCategorySums } from '@/features/receipts/totals';
import { useAccount } from '@/features/settings/api';
import { useT, type TKey } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export type Message = { role: 'user' | 'assistant'; text: string; sources?: { uri: string; title: string }[] };

/** Sends the conversation and returns the assistant's answer. The server reads the spending itself; nothing is stored. */
export function useAsk() {
  const { lang } = useT();
  const rates = useRates();
  return useMutation({
    mutationFn: async (messages: Message[]): Promise<Message> => {
      const { data, error } = await supabase.functions.invoke('assistant', {
        body: {
          language: lang,
          time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          rates: rates.data ?? {},
          // The server takes up to 12 messages of up to 4000 characters.
          messages: messages.slice(-11).map(({ role, text }) => ({ role, text: text.slice(0, 4000) })),
        },
      });
      if (error) throw error;
      const { answer, sources } = data as { answer: string; sources: { uri: string; title: string }[] };
      return { role: 'assistant', text: answer, sources };
    },
  });
}

const OWN = ['compare', 'topShop', 'frequent', 'biggest', 'save', 'cook', 'budget', 'category', 'price', 'cheapest'] as const;
const REGION = ['season', 'bills', 'list', 'fuel', 'shops', 'foodBudget', 'market'] as const;
const shuffle = <T,>(a: readonly T[]) => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map(([, v]) => v);

/** Four questions to start with, different each time the chat opens: from the user's own purchases, and about where they live. */
export function useSampleQuestions(): string[] {
  const { t } = useT();
  const account = useAccount();
  const { sorted } = useCategorySums(0);
  const recurring = useRecurringItems();
  const [order] = useState(() => ({ own: shuffle(OWN), region: shuffle(REGION), category: Math.random(), product: Math.random() }));

  const pick = <T,>(list: T[], at: number) => list[Math.floor(at * list.length)];
  const category = pick(sorted, order.category)?.[0];
  const product = pick(recurring.data ?? [], order.product)?.item_key;
  const city = account.data?.profile?.city;
  // A question is offered only when there is something to answer it with.
  const needs: Partial<Record<(typeof OWN)[number] | (typeof REGION)[number], unknown>> = {
    budget: account.data?.settings?.monthly_budget_minor,
    category,
    price: product,
    cheapest: product,
    shops: city,
    foodBudget: city,
    market: city,
  };
  const vars = { category: category ? t(`cat.${category}`) : '', product: product ?? '', city: city ?? '' };
  const ask = (keys: (typeof OWN)[number][] | (typeof REGION)[number][]) =>
    keys.filter((k) => !(k in needs) || needs[k]).map((k) => t(`ask.q.${k}` satisfies TKey, vars));

  const own = sorted.length > 0 ? ask(order.own).slice(0, 3) : [];
  return [...own, ...ask(order.region).slice(0, 4 - own.length)];
}
