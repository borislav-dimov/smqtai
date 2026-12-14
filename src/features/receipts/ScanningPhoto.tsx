import * as Haptics from 'expo-haptics';
import { Check, FileText } from 'lucide-react-native';
import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn } from 'react-native-reanimated';
import { space, useColors } from '@/theme';
import type { ReceiptPhoto } from './api';

const WIDTH = 232;
const HEIGHT = 310;
const CORNER = 34;

/** The receipt being read: a light sweeps over the photo, and a tick lands on it when `done`, followed by `onDone`. */
export function ScanningPhoto({ photo, done = false, onDone }: { photo?: ReceiptPhoto | null; done?: boolean; onDone?: () => void }) {
  const c = useColors();
  const sweep = useSharedValue(0);

  useEffect(() => {
    sweep.set(withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [sweep]);

  useEffect(() => {
    if (!done) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const timer = setTimeout(() => onDone?.(), 1100);
    return () => clearTimeout(timer);
  }, [done, onDone]);

  const beam = useAnimatedStyle(() => ({ transform: [{ translateY: 14 + sweep.get() * (HEIGHT - 32) }] }));

  return (
    <View style={styles.wrap} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.frame, { backgroundColor: c.surface }]}>
        {photo && !photo.pdf ? (
          <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" />
        ) : (
          // A PDF, or a photo that is still loading.
          <View style={styles.paper}>
            <FileText size={44} color={c.accent} strokeWidth={1.6} />
            {([0.8, 0.95, 0.6, 0.85, 0.4] as const).map((w) => (
              <View key={w} style={[styles.line, { width: `${w * 100}%`, backgroundColor: c.border }]} />
            ))}
          </View>
        )}
        {!done && <Animated.View style={[styles.beam, beam]} />}
        {done && (
          <View style={styles.shade}>
            <Animated.View entering={ZoomIn.duration(320)} style={[styles.tick, { backgroundColor: '#27865D' }]}>
              <Check size={46} color="#FFFFFF" strokeWidth={3} />
            </Animated.View>
          </View>
        )}
      </View>
      {CORNERS.map((corner, i) => (
        <View key={i} style={[styles.corner, corner, { borderColor: c.accent }]} />
      ))}
    </View>
  );
}

// The same corner brackets as in the logo.
const CORNERS = [
  { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 20 },
  { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 20 },
  { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 20 },
  { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 20 },
] as const;

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', padding: space.lg },
  frame: { width: WIDTH, height: HEIGHT, borderRadius: 18, overflow: 'hidden' },
  photo: { width: WIDTH, height: HEIGHT },
  paper: { flex: 1, padding: space.xl, gap: space.lg, justifyContent: 'center' },
  line: { height: 10, borderRadius: 5 },
  beam: { position: 'absolute', top: 0, left: 10, right: 10, height: 4, borderRadius: 2, backgroundColor: '#7CF0B4', boxShadow: '0px 0px 20px 6px rgba(124,240,180,0.8)' },
  shade: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,10,16,0.35)' },
  tick: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#FFFFFF' },
  corner: { position: 'absolute', width: CORNER, height: CORNER },
});
