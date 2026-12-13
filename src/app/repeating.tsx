import { router, Stack } from 'expo-router';
import { Repeat } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { AmountSheet } from '@/components/ui/AmountSheet';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRow } from '@/components/ui/ListRow';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { CATEGORIES } from '@/config/categories';
import { useEditRepeating, useRepeating, type Repeating } from '@/features/repeating/api';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { formatMoney, shortDate } from '@/lib/money';
import { space, useColors } from '@/theme';

/** Expenses the app adds every month; tap one to change its amount or stop it. */
export default function RepeatingScreen() {
  const { t, lang } = useT();
  const c = useColors();
  const q = useRepeating();
  const edit = useEditRepeating();
  const [selected, setSelected] = useState<Repeating | null>(null);
  const [open, setOpen] = useState(false);
  const save = (amount: number | null) => selected && edit.mutate({ id: selected.id, amount }, { onSuccess: () => setOpen(false), onError: (e) => Alert.alert(t(errorKey(e))) });
  const confirmStop = () =>
    Alert.alert(t('repeating.stop'), t('repeating.stopBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('repeating.stop'), style: 'destructive', onPress: () => save(null) },
    ]);

  return (
    <ScreenContainer>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {t('repeating.title')}
      </Text>
      {q.isPending ? (
        <ActivityIndicator color={c.textSecondary} />
      ) : q.isError ? (
        <EmptyState icon={Repeat} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : q.data.length === 0 ? (
        <EmptyState icon={Repeat} title={t('repeating.empty')} body={t('repeating.emptyBody')} />
      ) : (
        <View style={[styles.group, { backgroundColor: c.surface }]}>
          {q.data.map((r, i) => (
            <ListRow
              key={r.id}
              icon={CATEGORIES[r.category].icon}
              iconColor={CATEGORIES[r.category].color}
              label={r.name}
              value={`${formatMoney(r.amount_minor, r.currency, lang)} · ${shortDate(`${r.next_on}T12:00:00`, lang)}`}
              onPress={() => (setSelected(r), setOpen(true))}
              last={i === q.data.length - 1}
            />
          ))}
        </View>
      )}
      <PrimaryButton title={t('expense.title')} variant="secondary" onPress={() => router.push('/expense')} style={styles.add} />
      <AmountSheet
        visible={open}
        title={selected?.name ?? ''}
        label={`${t('expense.amount')} (${selected?.currency ?? ''})`}
        hint={t('repeating.amountHint')}
        amount={selected?.amount_minor ?? null}
        saving={edit.isPending}
        onSave={save}
        remove={{ title: t('repeating.stop'), onPress: confirmStop }}
        onClose={() => setOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: space.xl },
  group: { borderRadius: 22, overflow: 'hidden' },
  add: { marginTop: space.xl },
});
