import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { CHANNEL, ensureChannel } from '@/features/budget/BudgetAlerts';
import { useMonthReceiptTotals } from '@/features/receipts/api';
import { translate, useT } from '@/lib/i18n';
import { intlLocale } from '@/lib/money';

const ID = 'monthly-recap';

/** Schedules "your recap is ready" for 10:00 on the 1st, if this month has spending and notifications are allowed. */
export function RecapReminder() {
  const { lang } = useT();
  const hasSpending = !!useMonthReceiptTotals().data?.length;

  useEffect(() => {
    if (!hasSpending) return;
    void (async () => {
      if (!(await Notifications.getPermissionsAsync()).granted) return;
      await ensureChannel(lang);
      const now = new Date();
      // The same identifier replaces the earlier reminder, so there is only ever one.
      await Notifications.scheduleNotificationAsync({
        identifier: ID,
        content: {
          title: translate(lang, 'recap.notify.title', { month: new Intl.DateTimeFormat(intlLocale(lang), { month: 'long' }).format(now) }),
          body: translate(lang, 'recap.notify.body'),
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(now.getFullYear(), now.getMonth() + 1, 1, 10), channelId: CHANNEL },
      });
    })().catch((e) => __DEV__ && console.warn('Recap reminder failed:', (e as Error).message));
  }, [hasSpending, lang]);

  // Signing out unmounts this, so the next account on this phone doesn't get the reminder.
  useEffect(() => () => void Notifications.cancelScheduledNotificationAsync(ID).catch(() => {}), []);
  return null;
}
