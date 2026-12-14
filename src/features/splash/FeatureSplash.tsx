import { SplashScreen } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { BadgePercent, Check, MapPin, Store } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, Extrapolation, FadeOut, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Text } from '@/components/ui/Text';
import { brand } from '@/config/brand';
import { CATEGORIES, type CategoryKey } from '@/config/categories';
import { useT, type TKey } from '@/lib/i18n';
import { usePrefs } from '@/stores/prefs';
import { palettes, radius, space } from '@/theme';

// The artwork's own ink colours, so the drawn cards match the receipt.
const INK = '#586B80';
const PALE = '#AFC3CF';
const { savings } = palettes.light;

/** The native splash shows the logo this wide (see app.config.ts); starting at the same size hides the handover. */
const NATIVE_LOGO = 130;
const LOGO = 210;
/** The native splash fades out this long; moving sooner would show two logos. */
const NATIVE_FADE_MS = 400;
const SCENE_MS = 1500;
/** How long the logo and name stay at the end, in scenes. */
const OUTRO = 0.7;

/** One clock drives everything: scene n plays while the clock goes from n to n + 1. */
type Clock = { clock: SharedValue<number>; at: number };

const SCENES: { caption: TKey; Art: (p: Clock) => ReactNode }[] = [
  { caption: 'splash.scan', Art: Scan },
  { caption: 'splash.sort', Art: Sort },
  { caption: 'splash.cheaper', Art: Cheaper },
  { caption: 'splash.ask', Art: Ask },
];

/**
 * Takes over from the native splash and acts out what the app does. The first launch plays every scene; later
 * ones play a single scene, a different one each time, so opening the app stays quick. A tap skips it.
 * Holds on the logo until `ready`. With "reduce motion" on, it goes straight to the logo.
 */
export function FeatureSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const { t } = useT();
  const [run] = useState(() => usePrefs.getState().splashRuns);
  const scenes = run === 0 ? SCENES : SCENES.filter((_, i) => i === run % SCENES.length);
  const count = scenes.length;
  const scanFirst = scenes[0]?.Art === Scan;
  const clock = useSharedValue(0);
  const [played, setPlayed] = useState(false);

  useEffect(() => {
    usePrefs.getState().set({ splashRuns: run + 1 });
  }, [run]);

  useEffect(() => {
    if (played && ready) onDone();
  }, [played, ready, onDone]);

  const start = () => {
    SplashScreen.hideAsync();
    const end = count + OUTRO;
    clock.set(withDelay(NATIVE_FADE_MS, withTiming(end, { duration: end * SCENE_MS, easing: Easing.linear }, () => scheduleOnRN(setPlayed, true))));
  };
  const skip = () => {
    clock.set(count + OUTRO);
    setPlayed(true);
  };

  const logo = useAnimatedStyle(() => {
    const now = clock.get();
    const leave = scanFirst ? interpolate(now, [0.88, 1], [1, 0], Extrapolation.CLAMP) : interpolate(now, [0, 0.12], [1, 0], Extrapolation.CLAMP);
    const back = interpolate(now, [count - 0.05, count + 0.15], [0, 1], Extrapolation.CLAMP);
    return {
      // Scanning as the only scene keeps the logo on screen throughout.
      opacity: scanFirst && count === 1 ? 1 : Math.max(leave, back),
      transform: [{ scale: interpolate(now, [0, 0.2], [NATIVE_LOGO / LOGO, 1], { extrapolateRight: Extrapolation.CLAMP, extrapolateLeft: Extrapolation.CLAMP }) }],
    };
  });

  return (
    <Animated.View exiting={FadeOut.duration(260)} style={[StyleSheet.absoluteFill, styles.screen]}>
      <StatusBar style="light" />
      <Pressable style={styles.center} onPress={skip} accessibilityRole="button" accessibilityLabel={brand.name} accessibilityHint={t('splash.skip')}>
        <View style={styles.stage} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Animated.View style={[styles.layer, logo]}>
            <Image source={require('../../../assets/splash-icon.png')} style={styles.logo} onLoadEnd={start} fadeDuration={0} />
          </Animated.View>
          {scenes.map(({ caption, Art }, i) => (
            <Scene key={caption} clock={clock} at={i} caption={t(caption)}>
              <Art clock={clock} at={i} />
            </Scene>
          ))}
          <Pop clock={clock} at={count + 0.1} style={styles.caption}>
            <Text variant="title" style={styles.white}>
              {brand.name}
            </Text>
          </Pop>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function Scene({ clock, at, caption, children }: Clock & { caption: string; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(clock.get(), [at, at + 0.1, at + 0.92, at + 1.02], [0, 1, 1, 0], Extrapolation.CLAMP),
  }));
  return (
    <Animated.View style={[styles.layer, style]}>
      {children}
      <Pop clock={clock} at={at + 0.05} style={styles.caption}>
        <Text variant="headline" style={styles.white}>
          {caption}
        </Text>
      </Pop>
    </Animated.View>
  );
}

/** Rises and settles into place when the clock reaches `at`. */
function Pop({ clock, at, style, children }: Clock & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const anim = useAnimatedStyle(() => {
    const p = Easing.out(Easing.cubic)(interpolate(clock.get(), [at, at + 0.2], [0, 1], Extrapolation.CLAMP));
    return { opacity: p, transform: [{ translateY: (1 - p) * 18 }, { scale: 0.92 + p * 0.08 }] };
  });
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** A line that draws itself from the left. */
function Line({ clock, at, width, color, height = 10 }: Clock & { width: number; color: string; height?: number }) {
  const anim = useAnimatedStyle(() => ({
    width: width * Easing.out(Easing.cubic)(interpolate(clock.get(), [at, at + 0.28], [0, 1], Extrapolation.CLAMP)),
  }));
  return <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color }, anim]} />;
}

/** A light sweeps down the receipt in the logo, then a tick confirms it was read. */
function Scan({ clock, at }: Clock) {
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
function Sort({ clock, at }: Clock) {
  return (
    <Pop clock={clock} at={at} style={styles.card}>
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
function Cheaper({ clock, at }: Clock) {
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
        <View style={[styles.card, styles.row]}>
          <Store size={28} color={INK} strokeWidth={1.9} />
          <View style={styles.lines}>
            <Line clock={clock} at={at + 0.05} width={110} color={INK} />
            <Line clock={clock} at={at + 0.1} width={76} color={PALE} />
          </View>
        </View>
      </Animated.View>
      <Pop clock={clock} at={at + 0.36} style={[styles.card, styles.row, styles.better]}>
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
function Ask({ clock, at }: Clock) {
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
  screen: { backgroundColor: brand.iconBackground },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stage: { width: 300, height: 260 },
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  logo: { width: LOGO, height: LOGO },
  caption: { position: 'absolute', top: 290, left: -space.xl, right: -space.xl, alignItems: 'center' },
  white: { color: '#FFFFFF', textAlign: 'center' },
  beam: { width: LOGO * 0.94, height: 5, borderRadius: 3, backgroundColor: '#7CF0B4', boxShadow: '0px 0px 18px 4px rgba(124,240,180,0.75)' },
  tick: { position: 'absolute', right: 62, bottom: 36, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: savings, borderWidth: 3, borderColor: '#FFFFFF' },
  card: { width: 252, padding: space.xl - 2, gap: space.lg, borderRadius: 26, backgroundColor: '#FFFFFF', boxShadow: '0px 10px 30px rgba(17,19,60,0.22)' },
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
