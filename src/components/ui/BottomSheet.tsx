import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useKeyboardLift } from '@/hooks/useKeyboardLift';
import { useT } from '@/lib/i18n';
import { motion, space, useColors } from '@/theme';
import { GlassSurface } from './GlassSurface';
import { Text } from './Text';

type Props = { visible: boolean; onClose: () => void; title?: string; children: ReactNode };

export function BottomSheet({ visible, onClose, title, children }: Props) {
  const c = useColors();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const y = useSharedValue(height);
  const dragY = useSharedValue(0);
  const keyboard = useKeyboardLift();
  const sheetHeight = useSharedValue(0);

  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      dragY.set(0);
      y.set(reduced ? withTiming(0, { duration: 150 }) : withSpring(0, motion.sheet));
    } else {
      y.set(
        withTiming(height, { duration: reduced ? 120 : 220 }, (done) => {
          if (done) scheduleOnRN(setMounted, false);
        }),
      );
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const pan = usePanGesture({
    activeOffsetY: 8,
    onUpdate: (e) => {
      dragY.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      if (e.translationY > 120 || e.velocityY > 900) scheduleOnRN(onClose);
      else dragY.set(withSpring(0, motion.sheet));
    },
  });

  // The sheet rises out of the bottom edge and grows into place, like Glisse's Sheet.
  const sheetStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, y.get() / height));
    return { transform: [{ translateY: y.get() + dragY.get() }, { scale: 1 - p * 0.04 }] };
  });
  // Above the keyboard by layout, not by transform: Android sends no touches to a sheet moved up out of its gesture view,
  // so Save would press the backdrop. A tall sheet rises only until its top reaches the status bar.
  const areaStyle = useAnimatedStyle(() => {
    const room = Math.max(0, height - sheetHeight.get() - insets.top - space.lg);
    return { bottom: Math.min(keyboard.get(), room) };
  });
  const backdropStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, (y.get() + dragY.get()) / height) }));

  return (
    <Modal visible={mounted} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      {/* React events pass through a Modal to its parents; the screen behind must not scroll to a field in here. */}
      <GestureHandlerRootView style={styles.fill} onFocus={(e) => e.stopPropagation()}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} />
        </Animated.View>
        <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, areaStyle]}>
          <GestureDetector gesture={pan}>
            <Animated.View onLayout={(e) => sheetHeight.set(e.nativeEvent.layout.height)} style={[styles.sheetWrap, { maxHeight: height * 0.85, bottom: space.sm }, sheetStyle]} accessibilityViewIsModal>
              <GlassSurface radius={36} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom - space.sm, 0) + space.lg }]}>
                <View style={[styles.grabber, { backgroundColor: c.border }]} />
                {title && (
                  <Text variant="headline" accessibilityRole="header" style={styles.title}>
                    {title}
                  </Text>
                )}
                {children}
              </GlassSurface>
            </Animated.View>
          </GestureDetector>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(8,10,16,0.28)' },
  sheetWrap: { position: 'absolute', left: space.sm, right: space.sm },
  sheet: { paddingTop: space.sm },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, marginBottom: space.md },
  title: { paddingHorizontal: space.xl, paddingBottom: space.sm },
});
