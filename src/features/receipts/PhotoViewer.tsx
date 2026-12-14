import { X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Image, Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { useT } from '@/lib/i18n';
import { space } from '@/theme';

const MAX = 6;

/** The receipt photo full screen: pinch or double-tap to zoom, drag to look around. */
export function PhotoViewer({ uri, visible, onClose }: { uri: string; visible: boolean; onClose: () => void }) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
        {/* Mounted only while open, so it always starts zoomed out. */}
        {visible && <Zoomable uri={uri} />}
        <SpringPressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} style={[styles.close, { top: insets.top + space.md }]}>
          <X size={24} color="#FFFFFF" />
        </SpringPressable>
      </GestureHandlerRootView>
    </Modal>
  );
}

function Zoomable({ uri }: { uri: string }) {
  const { t } = useT();
  const { width, height } = useWindowDimensions();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  // Values when the current gesture began; the focal point is measured from the screen's centre.
  const from = useSharedValue({ scale: 1, x: 0, y: 0, fx: 0, fy: 0 });

  const clamp = (v: number, size: number, s: number) => {
    'worklet';
    const room = ((s - 1) * size) / 2;
    return Math.max(-room, Math.min(room, v));
  };

  const pinch = usePinchGesture({
    onActivate: (e) => {
      from.set({ scale: scale.get(), x: x.get(), y: y.get(), fx: e.focalX - width / 2, fy: e.focalY - height / 2 });
    },
    onUpdate: (e) => {
      const f = from.get();
      const s = Math.max(1, Math.min(MAX, f.scale * e.scale));
      // Keeps the spot between the fingers in place while it grows.
      scale.set(s);
      x.set(clamp(f.fx - ((f.fx - f.x) * s) / f.scale, width, s));
      y.set(clamp(f.fy - ((f.fy - f.y) * s) / f.scale, height, s));
    },
  });
  const pan = usePanGesture({
    maxPointers: 1,
    onActivate: () => {
      from.set({ scale: scale.get(), x: x.get(), y: y.get(), fx: 0, fy: 0 });
    },
    onUpdate: (e) => {
      const f = from.get();
      x.set(clamp(f.x + e.translationX, width, scale.get()));
      y.set(clamp(f.y + e.translationY, height, scale.get()));
    },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: (e) => {
      const s = scale.get() > 1.05 ? 1 : 2.5;
      scale.set(withTiming(s));
      x.set(withTiming(clamp(-(e.x - width / 2) * (s - 1), width, s)));
      y.set(withTiming(clamp(-(e.y - height / 2) * (s - 1), height, s)));
    },
  });
  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.area}>
        <Animated.View style={[StyleSheet.absoluteFill, style]}>
          <Image
            source={{ uri }}
            style={styles.image}
            resizeMode="contain"
            resizeMethod="scale"
            accessibilityRole="image"
            accessibilityLabel={t('receipt.photo')}
            onLoad={() => setState('ready')}
            onError={() => setState('error')}
          />
        </Animated.View>
        {state === 'loading' && <ActivityIndicator color="#FFFFFF" size="large" />}
        {state === 'error' && <Text style={styles.error}>{t('receipt.photoError')}</Text>}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  close: { position: 'absolute', right: space.xl, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(60,60,67,0.75)' },
  error: { color: '#FFFFFF', textAlign: 'center', padding: space.xl },
});
