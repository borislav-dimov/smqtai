import { BadgePercent, Check, MapPin, Store } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { CATEGORIES, type CategoryKey } from '@/config/categories';
import { palettes, radius, space } from '@/theme';

// The artwork's own ink colours, so the drawn cards match the receipt in the logo.
export const INK = '#586B80';
export const PALE = '#AFC3CF';
const { savings } = palettes.light;

/** Size of the box the scenes are drawn in, and of the logo inside it. */
export const STAGE = { width: 300, height: 260 };
export const LOGO = 210;

/** One clock drives everything: the scene at `at` plays while the clock goes from `at` to `at` + 1. */
export type Clock = { clock: SharedValue<number>; at: number };

/** Rises and settles into place when the clock reaches `at`. */
export function Pop({ clock, at, style, children }: Clock & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const anim = useAnimatedStyle(() => {
    const p = Easing.out(Easing.cubic)(interpolate(clock.get(), [at, at + 0.2], [0, 1], Extrapolation.CLAMP));
    return { opacity: p, transform: [{ translateY: (1 - p) * 18 }, { scale: 0.92 + p * 0.08 }] };
  });
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** A line that draws itself from the left. */
export function Line({ clock, at, width, color, height = 10 }: Clock & { width: number; color: string; height?: number }) {
  const anim = useAnimatedStyle(() => ({
    width: width * Easing.out(Easing.cubic)(interpolate(clock.get(), [at, at + 0.28], [0, 1], Extrapolation.CLAMP)),
  }));
  return <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color }, anim]} />;
}

/** A light sweeps down the receipt in the logo, then a tick confirms it was read. */
export function Scan({ clock, at }: Clock) {
  const beam = useAnimatedStyle(() => {
    const now = clock.get() - at;
    return {
      opacity: interpolate(now, [0.15, 0.22, 0.6, 0.66], [0, 1, 1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(now, [0.2, 0.62], [-LOGO * 0.36, LOGO * 0.36], Extrapolation.CLAMP) }],
    };
  });
  return (
    <>
      <Animated.View style={[styles.beam, beam]} />
      <Pop clock={clock} at={at + 0.62} style={styles.tick}>
        <Check size={30} color="#FFFFFF" strokeWidth={3} />
      </Pop>
    </>
  );
}

const BARS: [CategoryKey, number][] = [
  ['produce', 150],
  ['eating_out', 112],
  ['fuel', 82],
  ['health', 48],
];

/** Purchases sort themselves into categories. */
export function Sort({ clock, at, surface = '#FFFFFF' }: Clock & { surface?: string }) {
  return (
    <Pop clock={clock} at={at} style={[styles.card, { backgroundColor: surface }]}>
      {BARS.map(([key, width], i) => {
        const { icon: Icon, color } = CATEGORIES[key];
        return (
          <View key={key} style={styles.row}>
            <Pop clock={clock} at={at + 0.1 + i * 0.09} style={[styles.tile, { backgroundColor: color }]}>
              <Icon size={18} color="#FFFFFF" strokeWidth={2.1} />
            </Pop>
            <Line clock={clock} at={at + 0.2 + i * 0.09} width={width} color={color} />
          </View>
        );
      })}
    </Pop>
  );
}

/** The usual shop steps back, and a cheaper one nearby takes its place. */
export function Cheaper({ clock, at, surface = '#FFFFFF' }: Clock & { surface?: string }) {
  const usual = useAnimatedStyle(() => {
    const p = interpolate(clock.get() - at, [0.3, 0.5], [0, 1], Extrapolation.CLAMP);
    return { opacity: 1 - p * 0.5, transform: [{ translateY: -p * 44 }, { scale: 1 - p * 0.1 }] };
  });
  const pin = useAnimatedStyle(() => {
    const p = Easing.bounce(interpolate(clock.get() - at, [0.45, 0.72], [0, 1], Extrapolation.CLAMP));
    return { opacity: interpolate(clock.get() - at, [0.45, 0.5], [0, 1], Extrapolation.CLAMP), transform: [{ translateY: (p - 1) * 60 }] };
  });
  return (
    <>
      <Animated.View style={[styles.layer, usual]}>
        <View style={[styles.card, styles.row, { backgroundColor: surface }]}>
          <Store size={28} color={INK} strokeWidth={1.9} />
          <View style={styles.lines}>
            <Line clock={clock} at={at + 0.05} width={110} color={INK} />
            <Line clock={clock} at={at + 0.1} width={76} color={PALE} />
          </View>
        </View>
      </Animated.View>
      <Pop clock={clock} at={at + 0.36} style={[styles.card, styles.row, styles.better, { backgroundColor: surface }]}>
        <Store size={28} color={savings} strokeWidth={1.9} />
        <View style={styles.lines}>
          <Line clock={clock} at={at + 0.45} width={110} color={savings} />
          <Line clock={clock} at={at + 0.5} width={60} color={PALE} />
        </View>
        <Pop clock={clock} at={at + 0.56}>
          <BadgePercent size={32} color={savings} strokeWidth={2} />
        </Pop>
      </Pop>
      <Animated.View style={[styles.pin, pin]}>
        <MapPin size={46} color="#FFFFFF" fill="#E5484D" strokeWidth={1.6} />
      </Animated.View>
    </>
  );
}

/** A question, the assistant thinking, and its answer. */
export function Ask({ clock, at }: Clock) {
  return (
    <View style={styles.chat}>
      <Pop clock={clock} at={at + 0.02} style={[styles.bubble, styles.question]}>
        <Line clock={clock} at={at + 0.08} width={120} color="#FFFFFF" />
      </Pop>
      <Pop clock={clock} at={at + 0.24} style={[styles.bubble, styles.answer]}>
        <Dots clock={clock} at={at} />
        <Line clock={clock} at={at + 0.54} width={170} color={INK} />
        <Line clock={clock} at={at + 0.6} width={140} color={PALE} />
        <Line clock={clock} at={at + 0.66} width={92} color={INK} />
      </Pop>
    </View>
  );
}

function Dots({ clock, at }: Clock) {
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(clock.get() - at, [0.5, 0.55], [1, 0], Extrapolation.CLAMP) }));
  return (
    <Animated.View style={[styles.dots, fade]}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} clock={clock} at={i} />
      ))}
    </Animated.View>
  );
}

function Dot({ clock, at }: Clock) {
  const hop = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * Math.max(0, Math.sin(clock.get() * 28 - at)) }] }));
  return <Animated.View style={[styles.dot, hop]} />;
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  beam: { width: LOGO * 0.94, height: 5, borderRadius: 3, backgroundColor: '#7CF0B4', boxShadow: '0px 0px 18px 4px rgba(124,240,180,0.75)' },
  tick: { position: 'absolute', right: 62, bottom: 36, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: savings, borderWidth: 3, borderColor: '#FFFFFF' },
  card: { width: 252, padding: space.xl - 2, gap: space.lg, borderRadius: 26, boxShadow: '0px 10px 30px rgba(17,19,60,0.18)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tile: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  lines: { flex: 1, gap: space.sm },
  better: { position: 'absolute', top: 112, left: 24, borderWidth: 2.5, borderColor: savings },
  pin: { position: 'absolute', top: 74, right: 10 },
  chat: { width: 272, gap: space.md },
  bubble: { padding: space.lg, borderRadius: radius.lg },
  question: { alignSelf: 'flex-end', width: 152, backgroundColor: '#111318', borderBottomRightRadius: 6 },
  answer: { width: 210, gap: space.md, backgroundColor: '#FFFFFF', borderBottomLeftRadius: 6 },
  dots: { position: 'absolute', top: space.xl + 4, left: space.lg, flexDirection: 'row', gap: space.sm },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: PALE },
});
