import { Camera, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { Minus, Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GlassPressable } from '@/components/ui/GlassPressable';
import { Text } from '@/components/ui/Text';
import { boundsOf, MAP_STYLE } from '@/features/offers/map';
import type { Point } from '@/features/offers/offers';
import { useT } from '@/lib/i18n';
import { radius, space, useColors, useScheme } from '@/theme';

export type Pin = Point & { id: number; n: number; price: string; label: string };

// Zoomed out further than this, pins show only their number so nearby shops don't pile up.
const FULL_PINS = 13;

/**
 * A vector map (MapLibre, OpenFreeMap styles) of shop pins around the user, light or dark with the app's theme:
 * drag to move, pinch or use the buttons to zoom, tap a pin to choose it.
 */
export function StoreMap({ pins, here, selected, onSelect, height }: { pins: Pin[]; here: Point | null; selected: number | null; onSelect: (id: number) => void; height: number }) {
  const { t } = useT();
  const c = useColors();
  const scheme = useScheme();
  const camera = useRef<CameraRef>(null);
  const [zoom, setZoom] = useState(0);
  const bounds = boundsOf([...pins, ...(here ? [here] : [])]);
  // Drawn last means drawn on top: the chosen pin, then the cheapest.
  const order = [...pins].sort((a, b) => Number(a.id === selected) - Number(b.id === selected) || b.n - a.n);

  return (
    <View style={[styles.map, { height, backgroundColor: c.field }]}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={MAP_STYLE[scheme]}
        logo={false}
        compass={false}
        touchRotate={false}
        touchPitch={false}
        attributionPosition={{ bottom: 8, left: 8 }}
        onRegionDidChange={(e) => setZoom(e.nativeEvent.zoom)}
        accessibilityLabel={t('offers.mapLabel', { n: pins.length })}
      >
        <Camera ref={camera} initialViewState={{ bounds, padding: { top: 56, bottom: 24, left: 40, right: 56 } }} minZoom={5} maxZoom={18} />
        {here && (
          <Marker lngLat={[here.lng, here.lat]}>
            <View style={[styles.here, { borderColor: c.surface, backgroundColor: c.accent }]} />
          </Marker>
        )}
        {order.map((p) => {
          const on = p.id === selected;
          const full = on || zoom >= FULL_PINS;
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
                <View style={[styles.pin, { paddingRight: full ? 10 : 4, backgroundColor: on ? c.accent : c.surface, borderColor: on ? c.accent : c.border, boxShadow: c.raisedShadow }]}>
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
                </View>
                <View style={[styles.tail, { backgroundColor: on ? c.accent : c.surface, borderColor: on ? c.accent : c.border }]} />
              </View>
            </Marker>
          );
        })}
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
  pin: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingVertical: 4, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  n: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  // A small turned square under the capsule points at the shop.
  tail: { width: 10, height: 10, marginTop: -6, transform: [{ rotate: '45deg' }], borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  zoom: { position: 'absolute', right: space.sm, top: space.sm, gap: space.sm },
  zoomButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
