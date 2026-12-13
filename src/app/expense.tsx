import * as Crypto from 'expo-crypto';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { ChipField } from '@/components/ui/Chip';
import { DateField } from '@/components/ui/DateField';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { CATEGORIES, type CategoryKey } from '@/config/categories';
import { useAddExpense } from '@/features/receipts/api';
import { useAccount } from '@/features/settings/api';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { CURRENCIES, parseAmount } from '@/lib/money';
import { space, useColors } from '@/theme';

/** Adds spending that has no receipt, like rent or a bus ticket. */
export default function Expense() {
  const { t } = useT();
  const c = useColors();
  const account = useAccount();
  const add = useAddExpense();
  // One id per form, so saving again after a lost connection can't create a second expense.
  const [id] = useState(() => Crypto.randomUUID());
  const [amount, setAmount] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CategoryKey>('other');
  const [currency, setCurrency] = useState<string>(account.data?.settings?.currency ?? 'EUR');
  const [repeat, setRepeat] = useState<'once' | 'monthly'>('once');
  const [date, setDate] = useState(() => new Date());
  const [bad, setBad] = useState<'amount' | 'name' | null>(null);

  const save = () => {
    const minor = parseAmount(amount);
    if (!minor) return setBad('amount');
    if (!name.trim()) return setBad('name');
    add.mutate(
      { id, name, amount: minor, currency, date, category, repeat: repeat === 'monthly' },
      { onSuccess: () => router.replace({ pathname: '/receipt/[id]', params: { id } }), onError: (e) => Alert.alert(t(errorKey(e))) },
    );
  };

  return (
    <ScreenContainer footer={<PrimaryButton title={t('common.save')} onPress={save} loading={add.isPending} />}>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {t('expense.title')}
      </Text>
      <View style={styles.form}>
        <TextField
          label={`${t('expense.amount')} (${currency})`}
          value={amount}
          onChangeText={(v) => (setAmount(v), setBad(null))}
          keyboardType="decimal-pad"
          error={bad === 'amount' ? t('validation.amount') : undefined}
          autoFocus
        />
        <TextField
          label={t('expense.name')}
          placeholder={t('expense.namePlaceholder')}
          value={name}
          onChangeText={(v) => (setName(v), setBad(null))}
          maxLength={120}
          error={bad === 'name' ? t('validation.required') : undefined}
        />
        <ChipField
          label={t('receipt.category')}
          value={category}
          onSelect={setCategory}
          options={(Object.keys(CATEGORIES) as CategoryKey[]).map((k) => ({ value: k, label: t(`cat.${k}`), color: CATEGORIES[k].color }))}
        />
        <DateField label={t('receipt.date')} value={date} onChange={setDate} />
        <ChipField
          label={t('repeating.label')}
          value={repeat}
          onSelect={setRepeat}
          options={[
            { value: 'once', label: t('repeating.once') },
            { value: 'monthly', label: t('repeating.monthly') },
          ]}
        />
        <ChipField label={t('setup.currency')} value={currency} onSelect={setCurrency} options={CURRENCIES.map((x) => ({ value: x as string, label: x }))} />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: space.xl },
  form: { gap: space.lg },
});
