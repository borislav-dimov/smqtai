import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { CalendarDays } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from '@/lib/i18n';
import { intlLocale } from '@/lib/money';
import { isIOS, space, useColors, useScheme } from '@/theme';
import { SpringPressable } from './SpringPressable';
import { Text } from './Text';

const FIRST = new Date(2000, 0, 1);

/** A past or present day; the time of day in `value` is kept. iOS shows its compact picker in the field, Android opens a dialog. */
export function DateField({ label, value, onChange }: { label: string; value: Date; onChange: (d: Date) => void }) {
  const c = useColors();
  const scheme = useScheme();
  const { lang } = useT();
  const [open, setOpen] = useState(false);
  const text = new Intl.DateTimeFormat(intlLocale(lang), { dateStyle: 'long' }).format(value);
  const picker = { value, mode: 'date', minimumDate: FIRST, maximumDate: new Date(), accentColor: c.accent, themeVariant: scheme } as const;

  return (
    <View style={styles.wrap}>
      <Text variant="footnote" color="textSecondary" style={styles.label}>
        {label}
      </Text>
      {isIOS ? (
        <View style={[styles.field, { backgroundColor: c.field }]}>
          <DateTimePicker {...picker} display="compact" locale={intlLocale(lang).replace('-', '_')} onValueChange={(_, d) => onChange(d)} />
        </View>
      ) : (
        <SpringPressable onPress={() => setOpen(true)} pressedScale={0.99} accessibilityRole="button" accessibilityLabel={`${label}, ${text}`} style={[styles.field, { backgroundColor: c.field }]}>
          <Text style={styles.text}>{text}</Text>
          <CalendarDays size={20} color={c.textSecondary} />
        </SpringPressable>
      )}
      {open && (
        <DateTimePicker
          {...picker}
          presentation="dialog"
          onValueChange={(_, d) => {
            setOpen(false);
            onChange(d);
          }}
          onDismiss={() => setOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { marginLeft: 2 },
  field: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, minHeight: 58, paddingHorizontal: space.lg + 2 },
  text: { flex: 1 },
});
