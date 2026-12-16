import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Image, PixelRatio, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GlassPressable } from '@/components/ui/GlassPressable';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { frame, MAX_ZOOM, MIN_ZOOM, view, type Camera } from '@/features/offers/map';
import type { Point } from '@/features/offers/offers';
import { useT } from '@/lib/i18n';
import { radius, space, useColors, useScheme } from '@/theme';

export type Pin = Point & { id: number; n: number; price: string; label: string };

// Esri's street map: no key needed, Bulgarian street names. Its tile URLs take the row before the column.
const tileUrl = (z: number, x: number, y: number) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`;
// Tiles one zoom deeper, drawn at half size, stay sharp on high-density screens.
const SHARP = PixelRatio.get() >= 2 ? 1 : 0;
const PIN_BOX = { width: 140, height: 44 };
const FULL_PINS = 14;

/**
 * A map of shop pins around the user: drag to move, pinch or use the buttons to zoom, tap a pin to choose it.
 * Gestures move the drawn map on the UI thread; the tiles are laid out again when a gesture ends.
 */
export function StoreMap({
  pins,
  here,
  selected,
  onSelect,
  height,
}: {
  pins: Pin[];
  here: Point | null;
  selected: number | null;
  onSelect: (id: number) => void;
  height: number;
}) {
  const { t } = useT();
  const c = useColors();
  const dark = useScheme() === 'dark';
  const [width, setWidth] = useState(0);
  // The camera the tiles are laid out for, and the live one the gestures move.
  const [cam, setCam] = useState<Camera | null>(null);
  const x = useSharedValue(0),
    y = useSharedValue(0),
    z = useSharedValue(0);
  const fx = useSharedValue(0),
    fy = useSharedValue(0),
    startX = useSharedValue(0),
    startY = useSharedValue(0);

  const start = (w: number) => {
    setWidth(w);
    if (cam || !w) return;
    const fit = frame([...pins, ...(here ? [here] : [])], w, height, 48);
    x.set(fit.x);
    y.set(fit.y);
    z.set(fit.z);
    setCam(fit);
  };

  const pan = usePanGesture({
    maxPointers: 1,
    onActivate: () => {
      startX.set(x.get());
      startY.set(y.get());
    },
    onUpdate: (e) => {
      x.set(startX.get() - e.translationX / 2 ** z.get());
      y.set(startY.get() - e.translationY / 2 ** z.get());
    },
    onFinalize: () => scheduleOnRN(setCam, { x: x.get(), y: y.get(), z: z.get() }),
  });
  const pinch = usePinchGesture({
    onActivate: (e) => {
      fx.set(e.focalX - width / 2);
      fy.set(e.focalY - height / 2);
    },
    onUpdate: (e) => {
      // The map point under the fingers stays under them as they spread and move.
      const before = 2 ** z.get();
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z.get() + Math.log2(e.scaleChange)));
      const after = 2 ** next,
        nx = e.focalX - width / 2,
        ny = e.focalY - height / 2;
      x.set(x.get() + fx.get() / before - nx / after);
      y.set(y.get() + fy.get() / before - ny / after);
      z.set(next);
      fx.set(nx);
      fy.set(ny);
    },
    onFinalize: () => scheduleOnRN(setCam, { x: x.get(), y: y.get(), z: z.get() }),
  });
  const gestures = useSimultaneousGestures(pan, pinch);

  const zoomBy = (d: number) => {
    const to = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z.get()) + d));
    const at = { x: x.get(), y: y.get(), z: to };
    z.set(withTiming(to, { duration: 220 }, (done) => done && scheduleOnRN(setCam, at)));
  };

  // Moves and scales the drawn map from the laid-out camera to the live one.
  const layer = useAnimatedStyle(() => {
    if (!cam) return {};
    const k = 2 ** z.get();
    return { transform: [{ translateX: (cam.x - x.get()) * k }, { translateY: (cam.y - y.get()) * k }, { scale: 2 ** (z.get() - cam.z) }] };
  });
  // Pins keep their size while the map under them scales.
  const steady = useAnimatedStyle(() => ({ transform: [{ scale: cam ? 2 ** (cam.z - z.get()) : 1 }] }));

  const v = cam && width ? view(cam, width, height, Math.min(19, Math.round(cam.z) + SHARP), 256) : null;

  return (
    <View onLayout={(e) => start(Math.round(e.nativeEvent.layout.width))} style={[styles.map, { height, backgroundColor: c.field }]}>
      <GestureDetector gesture={gestures}>
        <Animated.View style={[StyleSheet.absoluteFill, layer]} accessibilityLabel={t('offers.mapLabel', { n: pins.length })}>
          {v?.tiles.map((tile) => (
            <Image
              key={tile.key}
              source={{ uri: tileUrl(tile.z, tile.x, tile.y) }}
              fadeDuration={0}
              style={{ position: 'absolute', left: tile.left, top: tile.top, width: tile.size + 0.5, height: tile.size + 0.5 }}
              accessibilityIgnoresInvertColors
            />
          ))}
          {/* The tiles are drawn for light mode; dimming keeps them from glaring at night. */}
          {dark && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim]} />}
          {v && here && (
            <Animated.View
              pointerEvents="none"
              style={[styles.here, { left: v.at(here).left - 11, top: v.at(here).top - 11, borderColor: c.surface, backgroundColor: c.accent }, steady]}
            />
          )}
          {v &&
            pins.map((p) => {
              const on = p.id === selected;
              // Zoomed out, pins show only their number so nearby shops don't pile up.
              const full = on || cam!.z >= FULL_PINS;
              const at = v.at(p);
              return (
                <Animated.View
                  key={p.id}
                  pointerEvents="box-none"
                  style={[styles.pinBox, { left: at.left - PIN_BOX.width / 2, top: at.top - PIN_BOX.height, zIndex: on ? pins.length + 1 : pins.length - p.n }, steady]}
                >
                  <SpringPressable
                    onPress={() => onSelect(p.id)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.n}. ${p.label}, ${p.price}`}
                    accessibilityState={{ selected: on }}
                    style={[styles.pin, { paddingRight: full ? 10 : 4, backgroundColor: on ? c.accent : c.surface, borderColor: on ? c.accent : c.border, boxShadow: c.raisedShadow }]}
                  >
                    <View style={[styles.n, { backgroundColor: on ? c.onAccent : c.savings }]}>
                      <Text variant="caption" numeric maxFontSizeMultiplier={1.1} style={{ color: on ? c.accent : c.onAccent, fontWeight: '700' }}>
                        {p.n}
                      </Text>
                    </View>
                    {full && (
                      <Text variant="footnote" numeric maxFontSizeMultiplier={1.2} style={{ color: on ? c.onAccent : c.text, fontWeight: '600' }}>
                        {p.price}
                      </Text>
                    )}
                  </SpringPressable>
                  <View style={[styles.tail, { backgroundColor: on ? c.accent : c.surface, borderColor: on ? c.accent : c.border }]} />
                </Animated.View>
              );
            })}
        </Animated.View>
      </GestureDetector>
      <View style={styles.zoom}>
        <GlassPressable onPress={() => zoomBy(1)} accessibilityRole="button" accessibilityLabel={t('offers.zoomIn')} contentStyle={styles.zoomButton}>
          <Plus size={20} color={c.text} />
        </GlassPressable>
        <GlassPressable onPress={() => zoomBy(-1)} accessibilityRole="button" accessibilityLabel={t('offers.zoomOut')} contentStyle={styles.zoomButton}>
          <Minus size={20} color={c.text} />
        </GlassPressable>
      </View>
      <View pointerEvents="none" style={[styles.credit, { backgroundColor: c.surface }]}>
        <Text variant="caption" color="textSecondary" maxFontSizeMultiplier={1.2}>
          Powered by Esri
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { borderRadius: radius.md, overflow: 'hidden' },
  dim: { backgroundColor: 'rgba(0,0,0,0.28)' },
  here: { position: 'absolute', width: 22, height: 22, borderRadius: 11, borderWidth: 3 },
  pinBox: { position: 'absolute', ...PIN_BOX, alignItems: 'center', justifyContent: 'flex-end', transformOrigin: 'bottom' },
  pin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 4,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  n: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  // A small turned square under the capsule points at the shop.
  tail: {
    width: 10,
    height: 10,
    marginTop: -6,
    transform: [{ rotate: '45deg' }],
    borderRightWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  zoom: { position: 'absolute', right: space.sm, top: space.sm, gap: space.sm },
  zoomButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  credit: { position: 'absolute', left: space.xs, bottom: space.xs, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, opacity: 0.85 },
});
