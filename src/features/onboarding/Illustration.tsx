import { ReceiptText } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/ui/Text';
import { brand } from '@/config/brand';
import { Cheaper, Line, Pop, Sort, STAGE, type Clock } from '@/features/splash/scenes';
import { space, useColors } from '@/theme';

const PLAY_MS = 3200;

/** A drawn scene for each onboarding slide. It plays when its slide is shown, then floats gently. */
export function Illustration({ index, active = true }: { index: number; active?: boolean }) {
  const c = useColors();
  const clock = useSharedValue(0);

  useEffect(() => {
    // Rewinds only after the slide has moved out of sight, so it can play again next time.
    clock.set(active ? withTiming(1, { duration: PLAY_MS, easing: Easing.linear }) : withDelay(500, withTiming(0, { duration: 0 })));
  }, [active, clock]);

  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Float>
        <View style={[STAGE, styles.center]}>
          {index === 0 ? (
            <Stack clock={clock} at={0} />
          ) : index === 1 ? (
            <Sort clock={clock} at={0} surface={c.surface} />
          ) : index === 2 ? (
            <Cheaper clock={clock} at={0} surface={c.surface} />
          ) : (
            <Mark clock={clock} at={0} />
          )}
        </View>
      </Float>
    </View>
  );
}

function Float({ children }: { children: ReactNode }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: 4 - y.get() * 8 }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Receipts drop in one after another and pile up neatly. */
function Stack({ clock, at }: Clock) {
  return [2, 1, 0].map((depth) => <Dropped key={depth} clock={clock} at={at + (2 - depth) * 0.18} depth={depth} />);
}

function Dropped({ clock, at, depth }: Clock & { depth: number }) {
  const c = useColors();
  const drop = useAnimatedStyle(() => {
    const p = Easing.out(Easing.cubic)(interpolate(clock.get(), [at, at + 0.24], [0, 1], Extrapolation.CLAMP));
    return {
      opacity: Math.min(1, p * 2) * (1 - depth * 0.28),
      transform: [{ translateY: -depth * 16 - (1 - p) * 150 }, { rotate: `${(1 - p) * (depth % 2 ? 16 : -16)}deg` }, { scale: 1 - depth * 0.06 }],
    };
  });
  return (
    <Animated.View style={[styles.receipt, { backgroundColor: c.surface, borderColor: c.border }, drop]}>
      <ReceiptText size={24} color={c.accent} strokeWidth={1.8} />
      <Line clock={clock} at={at + 0.2} width={118} color={c.text} />
      <Line clock={clock} at={at + 0.25} width={154} color={c.border} />
      <Line clock={clock} at={at + 0.3} width={96} color={c.border} />
      <View style={[styles.divider, { backgroundColor: c.border }]} />
      <Line clock={clock} at={at + 0.36} width={74} color={c.text} />
    </Animated.View>
  );
}

/** The app icon lands, a light reads its receipt, and the name appears. */
function Mark({ clock, at }: Clock) {
  const beam = useAnimatedStyle(() => ({
    opacity: interpolate(clock.get() - at, [0.22, 0.28, 0.6, 0.66], [0, 1, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(clock.get() - at, [0.25, 0.63], [24, 112], Extrapolation.CLAMP) }],
  }));
  return (
    <>
      <Pop clock={clock} at={at} style={styles.mark}>
        <Image source={require('../../../assets/icon.png')} style={styles.icon} fadeDuration={0} />
        <Animated.View style={[styles.beam, beam]} />
      </Pop>
      <Pop clock={clock} at={at + 0.12} style={styles.name}>
        <Text variant="title">{brand.name}</Text>
      </Pop>
    </>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  receipt: {
    position: 'absolute',
    width: 200,
    padding: space.xl - 2,
    gap: space.md,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0px 8px 24px rgba(17,19,24,0.10)',
  },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
  mark: { width: 136, height: 136, borderRadius: 32, overflow: 'hidden' },
  icon: { width: 136, height: 136 },
  beam: { position: 'absolute', top: 0, left: 18, right: 18, height: 4, borderRadius: 2, backgroundColor: '#7CF0B4', boxShadow: '0px 0px 14px 3px rgba(124,240,180,0.75)' },
  name: { marginTop: space.lg },
});
