import { Camera, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { Minus, Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GlassPressable } from '@/components/ui/GlassPressable';
import { Text } from '@/components/ui/Text';
import { boundsOf, cluster, MAP_STYLE } from '@/features/offers/map';
import type { Point } from '@/features/offers/offers';
import { useT } from '@/lib/i18n';
import { palettes, radius, space, useColors } from '@/theme';

export type Pin = Point & { id: number; n: number; price: string; label: string };

// Zoomed out further than this, pins show only their number; from CLUSTER_UNTIL on, pins are never grouped.
const FULL_PINS = 13;
const CLUSTER_UNTIL = 16;
// The map is always the light Liberty style, so pins keep the light theme's colours in dark mode too.
const L = palettes.light;
const PADDING = { top: 56, bottom: 24, left: 40, right: 56 };

/**
 * A vector map (MapLibre, OpenFreeMap's Liberty style) of shop pins around the user: drag to move, pinch or use the
 * buttons to zoom, tap a pin to choose it. Pins that would overlap become one bubble with their count; tapping it
 * zooms in on them.
 */
export function StoreMap({ pins, here, selected, onSelect, height }: { pins: Pin[]; here: Point | null; selected: number | null; onSelect: (id: number) => void; height: number }) {
  const { t } = useT();
  const c = useColors();
  const camera = useRef<CameraRef>(null);
  const [zoom, setZoom] = useState(0);
  const bounds = boundsOf([...pins, ...(here ? [here] : [])]);
  const full = zoom >= FULL_PINS;
  // The chosen pin stays on its own; the rest are grouped cheapest first, so a bubble sits on its cheapest shop.
  const rest = pins.filter((p) => p.id !== selected).sort((a, b) => a.n - b.n);
  const groups = zoom >= CLUSTER_UNTIL ? rest.map((p) => [p]) : cluster(rest, zoom, full ? 96 : 36, 34);
  const chosen = pins.find((p) => p.id === selected);

  const pin = (p: Pin) => {
    const on = p.id === selected;
    const bg = on ? L.fill : p.n === 1 ? L.savings : L.text;
    return (
      <Marker
        key={p.id}
        id={String(p.id)}
        lngLat={[p.lng, p.lat]}
        anchor="bottom"
        onPress={() => onSelect(p.id)}
        accessibilityRole="button"
        accessibilityLabel={`${p.n}. ${p.label}, ${p.price}`}
      >
        <View style={styles.pinBox}>
          <View style={[styles.pin, { paddingRight: on || full ? 10 : 3, backgroundColor: bg, boxShadow: L.raisedShadow }]}>
            <View style={[styles.n, { backgroundColor: L.surface }]}>
              <Text variant="caption" numeric maxFontSizeMultiplier={1.1} style={{ color: bg, fontWeight: '700' }}>
                {p.n}
              </Text>
            </View>
            {(on || full) && (
              <Text variant="footnote" numeric maxFontSizeMultiplier={1.2} style={{ color: L.onAccent, fontWeight: '600' }}>
                {p.price}
              </Text>
            )}
          </View>
          <View style={[styles.tail, { backgroundColor: bg }]} />
        </View>
      </Marker>
    );
  };

  return (
    <View style={[styles.map, { height, backgroundColor: c.field }]}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={MAP_STYLE}
        logo={false}
        compass={false}
        touchRotate={false}
        touchPitch={false}
        attributionPosition={{ bottom: 8, left: 8 }}
        onRegionDidChange={(e) => setZoom(e.nativeEvent.zoom)}
        accessibilityLabel={t('offers.mapLabel', { n: pins.length })}
      >
        <Camera ref={camera} initialViewState={{ bounds, padding: PADDING }} minZoom={5} maxZoom={18} />
        {here && (
          <Marker lngLat={[here.lng, here.lat]}>
            <View style={[styles.here, { borderColor: L.surface, backgroundColor: L.accent }]} />
          </Marker>
        )}
        {groups.map((g) => {
          const [first] = g;
          if (!first) return null;
          if (g.length === 1) return pin(first);
          return (
            <Marker
              key={`g${first.id}`}
              id={`g${first.id}`}
              lngLat={[first.lng, first.lat]}
              onPress={() => camera.current?.fitBounds(boundsOf(g, 0.002), { padding: PADDING, duration: 400 })}
              accessibilityRole="button"
              accessibilityLabel={t('offers.group', { n: g.length })}
            >
              <View style={[styles.group, { backgroundColor: first.n === 1 ? L.savings : L.text, borderColor: L.surface, boxShadow: L.raisedShadow }]}>
                <Text variant="footnote" numeric maxFontSizeMultiplier={1.1} style={{ color: L.onAccent, fontWeight: '700' }}>
                  {g.length}
                </Text>
              </View>
            </Marker>
          );
        })}
        {/* Drawn last, so on top. */}
        {chosen && pin(chosen)}
      </Map>
      <View style={styles.zoom}>
        <GlassPressable onPress={() => camera.current?.zoomTo(zoom + 1, { duration: 250 })} accessibilityRole="button" accessibilityLabel={t('offers.zoomIn')} contentStyle={styles.zoomButton}>
          <Plus size={20} color={c.text} />
        </GlassPressable>
        <GlassPressable onPress={() => camera.current?.zoomTo(zoom - 1, { duration: 250 })} accessibilityRole="button" accessibilityLabel={t('offers.zoomOut')} contentStyle={styles.zoomButton}>
          <Minus size={20} color={c.text} />
        </GlassPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { borderRadius: radius.md, overflow: 'hidden' },
  here: { width: 22, height: 22, borderRadius: 11, borderWidth: 3 },
  pinBox: { alignItems: 'center', paddingHorizontal: 6, paddingTop: 6 },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 3, paddingVertical: 3, borderRadius: 999 },
  n: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  // A small turned square under the capsule points at the shop.
  tail: { width: 10, height: 10, marginTop: -6, transform: [{ rotate: '45deg' }] },
  group: { minWidth: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  zoom: { position: 'absolute', right: space.sm, top: space.sm, gap: space.sm },
  zoomButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
