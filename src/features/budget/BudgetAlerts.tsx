import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import type { CategoryKey } from '@/config/categories';
import { useCategoryBudgets } from '@/features/budget/api';
import { useRates } from '@/features/rates/api';
import { useMonthReceiptTotals } from '@/features/receipts/api';
import { useCategorySums } from '@/features/receipts/totals';
import { useAccount } from '@/features/settings/api';
import { budgetAlerts, budgetLevel, type BudgetLevels } from '@/lib/budget';
import { translate, useT } from '@/lib/i18n';
import { sumInCurrency } from '@/lib/money';
import { usePrefs, type Language } from '@/stores/prefs';

export const CHANNEL = 'budget';

// Show the alert as a banner even while the app is open: that is when spending changes.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export const ensureChannel = (lang: Language) =>
  // eslint-disable-next-line import/namespace -- the enum is exported; the lint resolver misses it
  Notifications.setNotificationChannelAsync(CHANNEL, { name: translate(lang, 'budget.channel'), importance: Notifications.AndroidImportance.HIGH });

/** System prompt for notifications. Android 13+ only shows it once a channel exists. */
export async function requestBudgetNotifications(lang: Language) {
  await ensureChannel(lang);
  await Notifications.requestPermissionsAsync();
}

/**
 * Notifies once when this month's spending reaches 80% and again at 100% of the monthly budget or a category's budget.
 * Amounts stay out of the text because it can show on the lock screen.
 * shortcut: checked on this phone while the app is open, which is where spending is added; move to server push for shared accounts.
 */
export function BudgetAlerts() {
  const { t, lang } = useT();
  const account = useAccount();
  const month = useMonthReceiptTotals();
  const rates = useRates();
  const cats = useCategorySums(0);
  const { budgets, q: budgetsQuery } = useCategoryBudgets();
  const settings = account.data?.settings;
  const userId = settings?.user_id;
  const ready = !!month.data && !!cats.q.data && !!budgetsQuery.data && !!settings && !rates.isPending;

  const sum = ready ? sumInCurrency(month.data, settings.currency, rates.data) : null;
  const spent = new Map(cats.sorted);
  const levels: BudgetLevels = {};
  if (sum && settings?.monthly_budget_minor) levels.total = budgetLevel(sum.total, settings.monthly_budget_minor);
  for (const k of Object.keys(budgets) as CategoryKey[]) levels[k] = budgetLevel(spent.get(k) ?? 0, budgets[k]!);
  // Without every rate the totals are too low, so they may raise an alert but must not reset one.
  const complete = sum?.excluded === 0 && !cats.excluded;
  const snapshot = JSON.stringify(levels);

  useEffect(() => {
    if (!ready || !userId) return;
    const now = new Date();
    const key = `${userId}:${now.getFullYear()}-${now.getMonth() + 1}`;
    const compute = () => {
      const saved = usePrefs.getState().budgetAlerts;
      return budgetAlerts(saved?.key === key ? saved.levels : {}, JSON.parse(snapshot) as BudgetLevels, complete);
    };
    void (async () => {
      if (compute().fire.length && !(await Notifications.getPermissionsAsync()).granted) return;
      // Computed again after the wait, so two overlapping checks can't both alert.
      const { next, fire } = compute();
      usePrefs.getState().set({ budgetAlerts: { key, levels: next } });
      if (!fire.length) return;
      await ensureChannel(lang);
      for (const k of fire) {
        const level = next[k] === 100 ? 100 : 80;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: k === 'total' ? t(`budget.${level}.title`) : t(`budget.${level}.category`, { category: t(`cat.${k as CategoryKey}`) }),
            body: t(`budget.${level}.body`),
          },
          trigger: { channelId: CHANNEL },
        });
      }
    })().catch((e) => __DEV__ && console.warn('Budget alert failed:', (e as Error).message));
    // Runs on every refresh too, so an alert held back by a missing permission comes once it is granted.
  }, [ready, snapshot, complete, userId, lang, t, month.dataUpdatedAt]);

  return null;
}
