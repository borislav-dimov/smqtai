import { useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { frame, project, tiles } from '@/features/offers/map';
import type { Point } from '@/features/offers/offers';
import { useT } from '@/lib/i18n';
import { radius, space, useColors, useScheme } from '@/theme';

export type Pin = Point & { id: number; n: number; label: string };

const HEIGHT = 260;
const PAD = 28;
// OpenStreetMap's tile servers ask every app to name itself.
const TILE_HEADERS = { 'User-Agent': 'smqtai/1.0' };

/** A still map of numbered shop pins around the user, drawn from OpenStreetMap tiles; tapping a pin selects it. */
export function StoreMap({ pins, here, selected, onSelect }: { pins: Pin[]; here: Point | null; selected: number | null; onSelect: (id: number) => void }) {
  const { t } = useT();
  const c = useColors();
  const dark = useScheme() === 'dark';
  const [width, setWidth] = useState(0);
  const points = [...pins, ...(here ? [here] : [])];
  const view = width && points.length ? frame(points, width, HEIGHT, PAD) : null;
  const at = (p: Point) => {
    const px = project(p, view!.z);
    return { left: px.x - view!.left, top: px.y - view!.top };
  };

  return (
    <View
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={[styles.map, { backgroundColor: c.field }]}
      accessibilityLabel={t('offers.mapLabel', { n: pins.length })}
    >
      {view &&
        tiles(view, width, HEIGHT).map((tile) => (
          <Image
            key={`${view.z}/${tile.x}/${tile.y}`}
            source={{ uri: `https://tile.openstreetmap.org/${view.z}/${tile.x}/${tile.y}.png`, headers: TILE_HEADERS }}
            style={[styles.tile, { left: tile.left, top: tile.top }]}
            accessibilityIgnoresInvertColors
          />
        ))}
      {/* The tiles are drawn for light mode; dimming keeps them from glaring at night. */}
      {dark && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim]} />}
      {view && here && <View pointerEvents="none" style={[styles.here, { borderColor: c.surface, backgroundColor: c.accent }, center(at(here), 16)]} />}
      {view &&
        pins.map((p) => {
          const on = p.id === selected;
          return (
            <Pressable
              key={p.id}
              onPress={() => onSelect(p.id)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`${p.n}. ${p.label}`}
              accessibilityState={{ selected: on }}
              style={[styles.pin, center(at(p), on ? 34 : 28), { backgroundColor: on ? c.savings : c.surface, borderColor: c.savings, zIndex: on ? 2 : 1 }]}
            >
              <Text variant="caption" numeric maxFontSizeMultiplier={1.2} style={{ color: on ? c.onAccent : c.savings }}>
                {p.n}
              </Text>
            </Pressable>
          );
        })}
      <Pressable
        onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}
        accessibilityRole="link"
        style={[styles.credit, { backgroundColor: c.surface }]}
      >
        <Text variant="caption" color="textSecondary" maxFontSizeMultiplier={1.2}>
          © OpenStreetMap
        </Text>
      </Pressable>
    </View>
  );
}

const center = (p: { left: number; top: number }, size: number) => ({ left: p.left - size / 2, top: p.top - size / 2, width: size, height: size, borderRadius: size / 2 });

const styles = StyleSheet.create({
  map: { height: HEIGHT, borderRadius: radius.md, overflow: 'hidden' },
  tile: { position: 'absolute', width: 256, height: 256 },
  dim: { backgroundColor: 'rgba(0,0,0,0.28)' },
  here: { position: 'absolute', borderWidth: 3 },
  pin: { position: 'absolute', borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  credit: { position: 'absolute', right: space.xs, bottom: space.xs, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, opacity: 0.9 },
});
