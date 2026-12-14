import { SplashScreen } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, FadeOut, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Text } from '@/components/ui/Text';
import { brand } from '@/config/brand';
import { useT, type TKey } from '@/lib/i18n';
import { usePrefs } from '@/stores/prefs';
import { space } from '@/theme';
import { Ask, Cheaper, LOGO, Pop, Scan, Sort, STAGE, type Clock } from './scenes';

/** The native splash shows the logo this wide (see app.config.ts); starting at the same size hides the handover. */
const NATIVE_LOGO = 130;
/** The native splash fades out this long; moving sooner would show two logos. */
const NATIVE_FADE_MS = 400;
const SCENE_MS = 2800;
/** Building the first screen makes animations stutter, so the scene waits for it, but not longer than this. */
const WAIT_MS = 1500;
/** How long the logo and name stay at the end, in scenes. */
const END = 1.45;

const SCENES: { caption: TKey; Art: (p: Clock) => ReactNode }[] = [
  { caption: 'splash.scan', Art: Scan },
  { caption: 'splash.sort', Art: Sort },
  { caption: 'splash.cheaper', Art: Cheaper },
  { caption: 'splash.ask', Art: Ask },
];

/**
 * Takes over from the native splash and acts out one thing the app does, a different one each launch, while the
 * app loads underneath. A tap skips it. Holds on the logo until `ready`. With "reduce motion" on, it goes
 * straight to the logo.
 */
export function FeatureSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const { t } = useT();
  const [run] = useState(() => usePrefs.getState().splashRuns);
  const { caption, Art } = SCENES[run % SCENES.length]!;
  // The scan happens on the logo itself, so there it never leaves.
  const onLogo = Art === Scan;
  const clock = useSharedValue(0);
  const [drawn, setDrawn] = useState(false);
  const [waited, setWaited] = useState(false);
  const [played, setPlayed] = useState(false);

  useEffect(() => {
    usePrefs.getState().set({ splashRuns: run + 1 });
  }, [run]);

  useEffect(() => {
    if (played && ready) onDone();
  }, [played, ready, onDone]);

  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const go = drawn && (ready || waited);
  useEffect(() => {
    if (!go) return;
    SplashScreen.hideAsync();
    clock.set(withDelay(NATIVE_FADE_MS, withTiming(END, { duration: END * SCENE_MS, easing: Easing.linear }, () => scheduleOnRN(setPlayed, true))));
  }, [go, clock]);

  const skip = () => {
    clock.set(END);
    setPlayed(true);
  };

  const logo = useAnimatedStyle(() => ({
    opacity: onLogo ? 1 : interpolate(clock.get(), [0, 0.12, 0.95, 1.1], [1, 0, 0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(clock.get(), [0, 0.2], [NATIVE_LOGO / LOGO, 1], Extrapolation.CLAMP) }],
  }));
  const scene = useAnimatedStyle(() => ({ opacity: interpolate(clock.get(), [0, 0.1, 0.92, 1.02], [0, 1, 1, 0], Extrapolation.CLAMP) }));

  return (
    <Animated.View exiting={FadeOut.duration(350)} style={[StyleSheet.absoluteFill, styles.screen]} accessibilityViewIsModal>
      <Pressable style={styles.center} onPress={skip} accessibilityRole="button" accessibilityLabel={brand.name} accessibilityHint={t('splash.skip')}>
        <View style={STAGE} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Animated.View style={[styles.layer, logo]}>
            <Image source={require('../../../assets/splash-icon.png')} style={styles.logo} onLoadEnd={() => setDrawn(true)} fadeDuration={0} />
          </Animated.View>
          <Animated.View style={[styles.layer, scene]}>
            <Art clock={clock} at={0} />
            <Pop clock={clock} at={0.05} style={styles.caption}>
              <Text variant="headline" style={styles.white}>
                {t(caption)}
              </Text>
            </Pop>
          </Animated.View>
          <Pop clock={clock} at={1.05} style={styles.caption}>
            <Text variant="title" style={styles.white}>
              {brand.name}
            </Text>
          </Pop>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: brand.iconBackground },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  logo: { width: LOGO, height: LOGO },
  caption: { position: 'absolute', top: 290, left: -space.xl, right: -space.xl, alignItems: 'center' },
  white: { color: '#FFFFFF', textAlign: 'center' },
});
