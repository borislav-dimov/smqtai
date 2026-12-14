import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, type ReactNode } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import { budgetLevel, perDay } from '@/lib/budget';
import { useT } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { useSplash } from '@/stores/splash';
import { space, useColors } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const SIZE = 232;
const STROKE = 15;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;
const WARNING = '#F08A00';

/** Share of the monthly budget spent, around `children`. Fills from empty every time Home is opened. */
export function BudgetRing({ spent, budget, currency, children }: { spent: number; budget: number; currency: string; children: ReactNode }) {
  const { t, lang } = useT();
  const c = useColors();
  const visible = useSplash((s) => s.phase === 'done');
  const level = budgetLevel(spent, budget);
  const ratio = budget > 0 ? Math.max(0, Math.min(1, spent / budget)) : 1;
  const color = level === 100 ? c.danger : level === 80 ? WARNING : c.accent;
  const target = useSharedValue(ratio);
  const fill = useSharedValue(0);

  // New spending moves the ring from where it is instead of refilling it.
  useEffect(() => {
    target.set(withTiming(ratio, { duration: 500 }));
  }, [ratio, target]);

  useFocusEffect(
    useCallback(() => {
      if (!visible) return;
      const play = () => {
        fill.set(0);
        fill.set(withDelay(150, withTiming(1, { duration: 1300, easing: Easing.out(Easing.cubic) })));
      };
      play();
      let away = false;
      const sub = AppState.addEventListener('change', (s) => {
        if (s === 'background') away = true;
        else if (s === 'active' && away) {
          away = false;
          play();
        }
      });
      return () => {
        sub.remove();
        // Empties once Home is out of sight, so a full ring doesn't flash on return.
        fill.set(withDelay(400, withTiming(0, { duration: 0 })));
      };
    }, [visible, fill]),
  );

  // At zero a rounded line end would still draw a dot.
  const arc = useAnimatedProps(() => {
    const p = target.get() * fill.get();
    return { strokeDashoffset: LENGTH * (1 - p), strokeOpacity: p > 0.002 ? 1 : 0 };
  });

  const money = (m: number) => formatMoney(m, currency, lang);
  const daily = perDay(budget - spent, new Date());
  const summary = spent > budget ? t('home.budgetOver', { amount: money(spent - budget) }) : t('home.budgetLeft', { amount: money(budget - spent), budget: money(budget) });

  return (
    <View style={styles.wrap}>
      <View style={styles.ring}>
        <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={c.lensRest} strokeWidth={STROKE} fill="none" />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={color}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={[LENGTH, LENGTH]}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            fill="none"
            animatedProps={arc}
          />
        </Svg>
        <View style={styles.inside}>{children}</View>
      </View>
      <View style={styles.notes} accessible accessibilityRole="progressbar" accessibilityLabel={summary} accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}>
        <Text variant="callout" color={spent > budget ? 'danger' : 'text'} numeric style={styles.center}>
          {summary}
        </Text>
        {daily > 0 && (
          <Text variant="footnote" color="textSecondary" numeric style={styles.center}>
            {t('home.perDay', { amount: money(daily) })}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.lg },
  ring: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  inside: { width: SIZE - STROKE * 2 - space.xl, alignItems: 'center', gap: space.xs },
  notes: { gap: 2 },
  center: { textAlign: 'center' },
});
