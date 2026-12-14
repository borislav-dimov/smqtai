import { ScrollView, StyleSheet, View } from 'react-native';
import { radius, space, useColors } from '@/theme';
import { SpringPressable } from './SpringPressable';
import { Text } from './Text';

type ChipProps = { label: string; color?: string; selected: boolean; onPress: () => void; role?: 'tab' | 'radio' | 'button' };

export function Chip({ label, color, selected, onPress, role = 'tab' }: ChipProps) {
  const c = useColors();
  return (
    <SpringPressable
      onPress={onPress}
      pressedScale={0.95}
      accessibilityRole={role}
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={[styles.chip, { backgroundColor: selected ? c.text : c.field }]}
    >
      {color && <View style={[styles.dot, { backgroundColor: color }]} />}
      <Text variant="callout" style={{ color: selected ? c.background : c.text }}>
        {label}
      </Text>
    </SpringPressable>
  );
}

type FieldProps<V extends string> = { label: string; options: { value: V; label: string; color?: string }[]; value: V; onSelect: (v: V) => void };

/** Labelled form field with one choice from a scrolling row of chips. Bleeds over the parent's `space.xl` padding. */
export function ChipField<V extends string>({ label, options, value, onSelect }: FieldProps<V>) {
  return (
    <View style={styles.field}>
      <Text variant="footnote" color="textSecondary" style={styles.label}>
        {label}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.bleed} contentContainerStyle={styles.row} accessibilityRole="radiogroup">
        {options.map((o) => (
          <Chip key={o.value} label={o.label} color={o.color} selected={o.value === value} onPress={() => onSelect(o.value)} role="radio" />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 40, paddingHorizontal: space.lg, borderRadius: radius.pill },
  dot: { width: 8, height: 8, borderRadius: 4 },
  field: { gap: 6 },
  label: { marginLeft: 2 },
  bleed: { marginHorizontal: -space.xl },
  row: { paddingHorizontal: space.xl, gap: space.sm },
});
