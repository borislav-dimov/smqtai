import { Stack } from 'expo-router';
import { Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { AmountSheet } from '@/components/ui/AmountSheet';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRow } from '@/components/ui/ListRow';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { CATEGORIES, type CategoryKey } from '@/config/categories';
import { useCategoryBudgets, useSetCategoryBudget } from '@/features/budget/api';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { space, useColors } from '@/theme';

const KEYS = Object.keys(CATEGORIES) as CategoryKey[];

/** A monthly budget for any category. */
export default function Budgets() {
  const { t, lang } = useT();
  const c = useColors();
  const { budgets, q, currency } = useCategoryBudgets();
  const set = useSetCategoryBudget();
  const [category, setCategory] = useState<CategoryKey>('other');
  const [open, setOpen] = useState(false);
  const current = budgets[category] ?? null;
  const save = (amount: number | null) => set.mutate({ category, amount, currency }, { onSuccess: () => setOpen(false), onError: (e) => Alert.alert(t(errorKey(e))) });

  return (
    <ScreenContainer>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header">
        {t('budgets.title')}
      </Text>
      <Text variant="callout" color="textSecondary" style={styles.body}>
        {t('budgets.body')}
      </Text>
      {q.isPending ? (
        <ActivityIndicator color={c.textSecondary} />
      ) : q.isError ? (
        <EmptyState icon={Wallet} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : (
        <View style={[styles.group, { backgroundColor: c.surface }]}>
          {KEYS.map((k, i) => {
            const b = budgets[k];
            return (
              <ListRow
                key={k}
                icon={CATEGORIES[k].icon}
                iconColor={CATEGORIES[k].color}
                label={t(`cat.${k}`)}
                value={b === undefined ? t('profile.budgetNone') : formatMoney(b, currency, lang)}
                onPress={() => (setCategory(k), setOpen(true))}
                last={i === KEYS.length - 1}
              />
            );
          })}
        </View>
      )}
      <AmountSheet
        visible={open}
        title={t(`cat.${category}`)}
        label={`${t('setup.budget')} (${currency})`}
        amount={current}
        saving={set.isPending}
        onSave={save}
        remove={current === null ? undefined : { title: t('budgets.remove'), onPress: () => save(null) }}
        onClose={() => setOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: space.xs, marginBottom: space.xl },
  group: { borderRadius: 22, overflow: 'hidden' },
});
