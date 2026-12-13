import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from '@/lib/i18n';
import { minorToInput, parseAmount } from '@/lib/money';
import { space } from '@/theme';
import { BottomSheet } from './BottomSheet';
import { PrimaryButton } from './PrimaryButton';
import { TextField } from './TextField';

type Props = {
  visible: boolean;
  title: string;
  label: string;
  hint?: string;
  /** Amount shown when the sheet opens. */
  amount: number | null;
  saving: boolean;
  onSave: (minor: number) => void;
  remove?: { title: string; onPress: () => void };
  onClose: () => void;
};

/** Sheet for one amount above zero, with an optional red action. */
export function AmountSheet({ visible, title, label, hint, amount, saving, onSave, remove, onClose }: Props) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState(false);
  if (visible !== open) {
    setOpen(visible);
    if (visible) {
      setText(amount === null ? '' : minorToInput(amount));
      setBad(false);
    }
  }
  const save = () => {
    const minor = parseAmount(text);
    if (!minor) return setBad(true);
    onSave(minor);
  };
  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      <View style={styles.body}>
        <TextField label={label} hint={hint} value={text} onChangeText={(v) => (setText(v), setBad(false))} keyboardType="decimal-pad" error={bad ? t('validation.amount') : undefined} autoFocus />
        <PrimaryButton title={t('common.save')} onPress={save} loading={saving} />
        {remove && <PrimaryButton title={remove.title} variant="destructive" onPress={remove.onPress} disabled={saving} />}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ body: { paddingHorizontal: space.xl, gap: space.lg, paddingTop: space.sm } });
