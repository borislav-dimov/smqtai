import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ChipField } from '@/components/ui/Chip';
import { DateField } from '@/components/ui/DateField';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { CATEGORIES, isCategory, type CategoryKey } from '@/config/categories';
import { useEditDetails, useEditItem, useEditTotal } from '@/features/receipts/api';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { CURRENCIES, minorToInput, parseAmount } from '@/lib/money';
import { space } from '@/theme';
import type { ReceiptDetail, ReceiptItem } from '@/types/db';

// shortcut: amounts are entered with 2 decimals, fine for EUR/BGN/USD; add per-currency digits for JPY-like currencies.

/** Fix a misread line: name, quantity, line total and category, or remove it. */
export function ItemSheet({ receipt, item, onClose }: { receipt: ReceiptDetail; item: ReceiptItem | null; onClose: () => void }) {
  const { t } = useT();
  const edit = useEditItem(receipt);
  const [shown, setShown] = useState<ReceiptItem | null>(null);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<CategoryKey>('other');
  const [bad, setBad] = useState<'name' | 'qty' | 'price' | null>(null);
  // Load the tapped line into the form when the sheet opens.
  if (item && item !== shown) {
    setShown(item);
    setName(item.name_original);
    setQty(String(Number(item.quantity)));
    setPrice(minorToInput(item.total_price_minor));
    setCategory(isCategory(item.category?.name) ? item.category.name : 'other');
    setBad(null);
  }
  const fail = (e: unknown) => Alert.alert(t(errorKey(e)));

  const save = () => {
    if (!item) return;
    const quantity = Number(qty.replace(',', '.'));
    const total = parseAmount(price);
    if (!name.trim()) return setBad('name');
    if (!(quantity > 0 && quantity < 1e6)) return setBad('qty');
    if (total === null) return setBad('price');
    edit.mutate(
      { item, patch: { name_original: name.trim().slice(0, 300), quantity, total_price_minor: total }, category: category === item.category?.name ? undefined : category },
      { onSuccess: onClose, onError: fail },
    );
  };
  const history = () => {
    if (!shown?.name_normalized) return;
    onClose();
    router.push({ pathname: '/product', params: { name: shown.name_normalized } });
  };
  const remove = () =>
    item &&
    Alert.alert(t('receipt.removeItem'), item.name_original, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('receipt.removeItem'), style: 'destructive', onPress: () => edit.mutate({ item, patch: null }, { onSuccess: onClose, onError: fail }) },
    ]);

  return (
    <BottomSheet visible={!!item} title={t('receipt.editItem')} onClose={onClose}>
      <View style={styles.body}>
        <TextField label={t('receipt.itemName')} value={name} onChangeText={(v) => (setName(v), setBad(null))} error={bad === 'name' ? t('validation.required') : undefined} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField label={t('receipt.quantity')} value={qty} onChangeText={(v) => (setQty(v), setBad(null))} keyboardType="decimal-pad" error={bad === 'qty' ? t('validation.quantity') : undefined} />
          </View>
          <View style={styles.flex}>
            <TextField label={`${t('receipt.lineTotal')} (${receipt.currency})`} value={price} onChangeText={(v) => (setPrice(v), setBad(null))} keyboardType="decimal-pad" error={bad === 'price' ? t('validation.amount') : undefined} />
          </View>
        </View>
        <ChipField
          label={t('receipt.category')}
          value={category}
          onSelect={setCategory}
          options={(Object.keys(CATEGORIES) as CategoryKey[]).map((k) => ({ value: k, label: t(`cat.${k}`), color: CATEGORIES[k].color }))}
        />
        <PrimaryButton title={t('common.save')} onPress={save} loading={edit.isPending} />
        {shown?.name_normalized && <PrimaryButton title={t('product.history')} variant="secondary" onPress={history} disabled={edit.isPending} />}
        <PrimaryButton title={t('receipt.removeItem')} variant="destructive" onPress={remove} disabled={edit.isPending} />
      </View>
    </BottomSheet>
  );
}

/** Fix a misread shop, date or currency. */
export function DetailsSheet({ receipt, visible, onClose }: { receipt: ReceiptDetail; visible: boolean; onClose: () => void }) {
  const { t } = useT();
  const edit = useEditDetails();
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState(() => new Date(receipt.purchased_at));
  const [currency, setCurrency] = useState(receipt.currency);
  const [open, setOpen] = useState(false);
  if (visible !== open) {
    setOpen(visible);
    if (visible) {
      setMerchant(receipt.merchant?.name ?? '');
      setDate(new Date(receipt.purchased_at));
      setCurrency(receipt.currency);
    }
  }
  const save = () => edit.mutate({ id: receipt.id, merchant, purchasedAt: date, currency }, { onSuccess: onClose, onError: (e) => Alert.alert(t(errorKey(e))) });
  const currencies = [...new Set([receipt.currency, ...CURRENCIES])];
  return (
    <BottomSheet visible={visible} title={t('receipt.editDetails')} onClose={onClose}>
      <View style={styles.body}>
        <TextField label={t('receipt.shop')} value={merchant} onChangeText={setMerchant} maxLength={120} />
        <DateField label={t('receipt.date')} value={date} onChange={setDate} />
        <ChipField label={t('setup.currency')} value={currency} onSelect={setCurrency} options={currencies.map((x) => ({ value: x, label: x }))} />
        {currency !== receipt.currency && (
          <Text variant="footnote" color="textSecondary">
            {t('receipt.currencyHint')}
          </Text>
        )}
        <PrimaryButton title={t('common.save')} onPress={save} loading={edit.isPending} />
      </View>
    </BottomSheet>
  );
}

/** Fix the receipt total. */
export function TotalSheet({ receipt, visible, onClose }: { receipt: ReceiptDetail; visible: boolean; onClose: () => void }) {
  const { t } = useT();
  const edit = useEditTotal();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState(false);
  if (visible !== open) {
    setOpen(visible);
    if (visible) {
      setText(minorToInput(receipt.total_minor));
      setBad(false);
    }
  }
  const save = () => {
    const total = parseAmount(text);
    if (total === null) return setBad(true);
    edit.mutate({ id: receipt.id, total }, { onSuccess: onClose, onError: (e) => Alert.alert(t(errorKey(e))) });
  };
  return (
    <BottomSheet visible={visible} title={t('receipt.editTotal')} onClose={onClose}>
      <View style={styles.body}>
        <TextField label={`${t('receipt.total')} (${receipt.currency})`} value={text} onChangeText={(v) => (setText(v), setBad(false))} keyboardType="decimal-pad" error={bad ? t('validation.amount') : undefined} autoFocus />
        <PrimaryButton title={t('common.save')} onPress={save} loading={edit.isPending} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.xl, gap: space.lg, paddingTop: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
});
