import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import { useT } from '@/lib/i18n';
import { formatMoney, shortDate } from '@/lib/money';
import { space, useColors } from '@/theme';

const HEIGHT = 130;
const PAD = 8;

/** Prices over time, oldest first; needs two or more points in one currency. */
export function PriceChart({ points, currency }: { points: { at: string; price: number }[]; currency: string }) {
  const { t, lang } = useT();
  const c = useColors();
  const [width, setWidth] = useState(0);
  const prices = points.map((p) => p.price);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const start = points[0]!.at;
  const end = points.at(-1)!.at;
  const span = Date.parse(end) - Date.parse(start);
  const dots = points.map((p, i) => ({
    // Purchases at the same moment are spread evenly instead of stacked.
    x: PAD + (span ? (Date.parse(p.at) - Date.parse(start)) / span : i / (points.length - 1)) * (width - 2 * PAD),
    y: high === low ? HEIGHT / 2 : PAD + ((high - p.price) / (high - low)) * (HEIGHT - 2 * PAD),
  }));
  const highest = t('product.highest', { price: formatMoney(high, currency, lang) });
  const lowest = t('product.lowest', { price: formatMoney(low, currency, lang) });

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${highest}, ${lowest}`} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.wrap}>
      <Text variant="caption" color="textSecondary" numeric>
        {highest}
      </Text>
      {width > 0 && (
        <Svg width={width} height={HEIGHT}>
          <Polyline points={dots.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={c.accent} strokeWidth={2.5} strokeLinejoin="round" />
          {dots.map((p, i) => (
            <Circle key={i} cx={p.x} cy={p.y} r={4} fill={c.accent} />
          ))}
        </Svg>
      )}
      <Text variant="caption" color="textSecondary" numeric>
        {lowest}
      </Text>
      <View style={styles.dates}>
        <Text variant="caption" color="textSecondary">
          {shortDate(start, lang)}
        </Text>
        <Text variant="caption" color="textSecondary">
          {shortDate(end, lang)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs, marginTop: space.lg, marginBottom: space.sm },
  dates: { flexDirection: 'row', justifyContent: 'space-between' },
});
