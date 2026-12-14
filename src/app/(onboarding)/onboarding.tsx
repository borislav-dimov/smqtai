import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { brand } from '@/config/brand';
import { Illustration } from '@/features/onboarding/Illustration';
import { useT, type TKey } from '@/lib/i18n';
import { usePrefs } from '@/stores/prefs';
import { motion, space, useColors } from '@/theme';

const SLIDES = [1, 2, 3, 4] as const;

export default function Onboarding() {
  const c = useColors();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const progress = useSharedValue(0); // fractional slide position
  const startProgress = useSharedValue(0);
  const last = SLIDES.length - 1;

  const goTo = (i: number) => {
    const next = Math.max(0, Math.min(last, i));
    if (next !== index) Haptics.selectionAsync();
    setIndex(next);
    progress.set(reduced ? withTiming(next, { duration: 0 }) : withSpring(next, motion.move));
  };

  const pan = usePanGesture({
    activeOffsetX: [-12, 12],
    onBegin: () => {
      startProgress.set(progress.value);
    },
    onUpdate: (e) => {
      const p = startProgress.value - e.translationX / width;
      progress.set(Math.max(-0.15, Math.min(last + 0.15, p)));
    },
    onDeactivate: (e) => {
      const projected = progress.value - (e.velocityX / width) * 0.2;
      scheduleOnRN(goTo, Math.round(Math.max(startProgress.value - 1, Math.min(startProgress.value + 1, projected))));
    },
  });

  const finish = (route: '/sign-up' | '/sign-in') => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    usePrefs.getState().set({ onboardingDone: true });
    router.replace(route);
  };

  const trackStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -progress.value * width }] }));
  const isLast = index === last;

  return (
    <View style={[styles.fill, { backgroundColor: c.background, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text variant="headline" accessibilityRole="header">
          {brand.name}
        </Text>
        {!isLast && (
          <SpringPressable onPress={() => goTo(last)} accessibilityLabel={t('common.skip')} style={styles.skip}>
            <Text variant="callout" color="textSecondary">
              {t('common.skip')}
            </Text>
          </SpringPressable>
        )}
      </View>

      <GestureDetector gesture={pan}>
        <Animated.View style={styles.fill}>
          <Animated.View style={[styles.track, { width: width * SLIDES.length }, trackStyle]}>
            {SLIDES.map((n, i) => (
              <Slide key={n} n={n} i={i} width={width} progress={progress} hidden={i !== index} />
            ))}
          </Animated.View>
        </Animated.View>
      </GestureDetector>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
        <View
          style={styles.dots}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t('onboarding.page', { n: index + 1, total: SLIDES.length })}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => goTo(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        >
          {SLIDES.map((n, i) => (
            <Dot key={n} i={i} progress={progress} />
          ))}
        </View>
        {isLast ? (
          <>
            <PrimaryButton title={t('onboarding.createAccount')} onPress={() => finish('/sign-up')} />
            <PrimaryButton title={t('onboarding.haveAccount')} variant="plain" onPress={() => finish('/sign-in')} />
          </>
        ) : (
          <PrimaryButton title={t('common.continue')} onPress={() => goTo(index + 1)} />
        )}
      </View>
    </View>
  );
}

function Slide({ n, i, width, progress, hidden }: { n: 1 | 2 | 3 | 4; i: number; width: number; progress: SharedValue<number>; hidden: boolean }) {
  const { t } = useT();
  const art = useAnimatedStyle(() => {
    const d = progress.value - i;
    return {
      opacity: interpolate(Math.abs(d), [0, 0.8], [1, 0], 'clamp'),
      transform: [{ translateX: d * width * 0.35 }, { scale: interpolate(Math.abs(d), [0, 1], [1, 0.92], 'clamp') }],
    };
  });
  return (
    <View
      style={[styles.slide, { width }]}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      <Animated.View style={[styles.art, art]}>
        <Illustration index={i} active={!hidden} />
      </Animated.View>
      <Text variant="display" accessibilityRole="header" adjustsFontSizeToFit numberOfLines={3} style={styles.title}>
        {t(`onboarding.${n}.title` as TKey)}
      </Text>
      <Text color="textSecondary" style={styles.body}>
        {t(`onboarding.${n}.body` as TKey)}
      </Text>
    </View>
  );
}

function Dot({ i, progress }: { i: number; progress: SharedValue<number> }) {
  const c = useColors();
  const style = useAnimatedStyle(() => {
    const a = interpolate(Math.abs(progress.value - i), [0, 1], [1, 0], 'clamp');
    return { width: 8 + 16 * a, opacity: 0.3 + 0.7 * a };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: c.text }, style]} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl },
  skip: { minHeight: 44, paddingLeft: space.lg, justifyContent: 'center' },
  track: { flex: 1, flexDirection: 'row' },
  slide: { flex: 1, paddingHorizontal: space.xl, justifyContent: 'flex-end', paddingBottom: space.xl },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { marginBottom: space.md },
  body: { maxWidth: 360 },
  footer: { paddingHorizontal: space.xl, gap: space.sm },
  dots: { flexDirection: 'row', gap: 6, height: 24, alignItems: 'center', marginBottom: space.md },
  dot: { height: 8, borderRadius: 4 },
});
