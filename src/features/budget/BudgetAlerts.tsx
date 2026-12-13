import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { useRates } from '@/features/rates/api';
import { useMonthReceiptTotals } from '@/features/receipts/api';
import { useAccount } from '@/features/settings/api';
import { budgetLevel } from '@/lib/budget';
import { translate, useT } from '@/lib/i18n';
import { sumInCurrency } from '@/lib/money';
import { usePrefs, type Language } from '@/stores/prefs';

const CHANNEL = 'budget';

// Show the alert as a banner even while the app is open: that is when spending changes.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const ensureChannel = (lang: Language) =>
  // eslint-disable-next-line import/namespace -- the enum is exported; the lint resolver misses it
  Notifications.setNotificationChannelAsync(CHANNEL, { name: translate(lang, 'budget.channel'), importance: Notifications.AndroidImportance.HIGH });

/** System prompt for notifications. Android 13+ only shows it once a channel exists. */
export async function requestBudgetNotifications(lang: Language) {
  await ensureChannel(lang);
  await Notifications.requestPermissionsAsync();
}

/**
 * Notifies once when this month's spending reaches 80% and again at 100% of the budget.
 * Amounts stay out of the text because it can show on the lock screen.
 * shortcut: checked on this phone while the app is open, which is where spending is added; move to server push for shared accounts.
 */
export function BudgetAlerts() {
  const { lang } = useT();
  const account = useAccount();
  const month = useMonthReceiptTotals();
  const rates = useRates();
  const settings = account.data?.settings;
  const budget = settings?.monthly_budget_minor ?? null;
  const sum = month.data && settings && !rates.isPending ? sumInCurrency(month.data, settings.currency, rates.data) : null;
  const level = sum && budget !== null ? budgetLevel(sum.total, budget) : null;
  // Without every rate the total is too low, so it may raise an alert but must not reset one.
  const complete = sum?.excluded === 0;
  const userId = settings?.user_id;

  useEffect(() => {
    if (level === null || !userId) return;
    const now = new Date();
    const key = `${userId}:${now.getFullYear()}-${now.getMonth() + 1}`;
    const seen = () => {
      const a = usePrefs.getState().budgetAlert;
      return a?.key === key ? a.level : 0;
    };
    // A raised budget or a deleted receipt lowers the level, so the alert can fire again later.
    if (level < seen() && complete) usePrefs.getState().set({ budgetAlert: { key, level } });
    if (level === 0 || level <= seen()) return;
    void (async () => {
      if (!(await Notifications.getPermissionsAsync()).granted || level <= seen()) return;
      usePrefs.getState().set({ budgetAlert: { key, level } });
      await ensureChannel(lang);
      await Notifications.scheduleNotificationAsync({
        content: { title: translate(lang, `budget.${level}.title`), body: translate(lang, `budget.${level}.body`) },
        trigger: { channelId: CHANNEL },
      });
    })().catch((e) => __DEV__ && console.warn('Budget alert failed:', (e as Error).message));
  }, [level, complete, userId, lang, month.dataUpdatedAt]);

  return null;
}
