import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';

// All dark enough for a white letter.
const COLORS = ['#3E63DD', '#C2410C', '#15803D', '#9333EA', '#BE185D', '#0F766E', '#A16207', '#4F46E5', '#B91C1C', '#0369A1'];

/** A circle with the shop's first letter; the same shop always gets the same colour. */
export function ShopBadge({ name }: { name: string }) {
  let hash = 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  const letter = name.match(/[\p{L}\p{N}]/u)?.[0] ?? '?';
  return (
    <View style={[styles.badge, { backgroundColor: COLORS[hash % COLORS.length] }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text variant="headline" maxFontSizeMultiplier={1.1} style={styles.letter}>
        {letter.toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  letter: { color: '#FFFFFF' },
});
