import { Map as MapIcon, MapPinned, Navigation, Route } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ListRow } from '@/components/ui/ListRow';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import type { Offer, Store } from '@/features/offers/offers';
import { useT } from '@/lib/i18n';
import { formatMoney, intlLocale } from '@/lib/money';
import { radius, space, useColors } from '@/theme';

/** Links that open the shop in each maps app: at its pin when the street address is known, otherwise by name. */
function mapLinks(o: Place, other: string) {
  const { lat, lng, precise, name } = o.store;
  const exact = !!precise && lat !== null && lng !== null;
  const ll = `${lat},${lng}`;
  const q = encodeURIComponent(`${o.chain} ${name}`);
  // https links open the app when it is installed and the website when it isn't.
  const links = [
    {
      app: 'Google Maps',
      icon: MapPinned,
      color: '#34A853',
      url: exact ? `https://www.google.com/maps/dir/?api=1&destination=${ll}` : `https://www.google.com/maps/search/?api=1&query=${q}`,
    },
    { app: 'Waze', icon: Route, color: '#33CCFF', url: exact ? `https://waze.com/ul?ll=${ll}&navigate=yes` : `https://waze.com/ul?q=${q}` },
  ];
  if (Platform.OS === 'ios')
    links.splice(1, 0, {
      app: 'Apple Maps',
      icon: MapIcon,
      color: '#0A84FF',
      url: exact ? `https://maps.apple.com/?daddr=${ll}&q=${q}` : `https://maps.apple.com/?q=${q}`,
    });
  // Android asks which of the installed maps apps to use.
  else links.push({ app: other, icon: Navigation, color: '#8E8E93', url: exact ? `geo:${ll}?q=${ll}(${q})` : `geo:0,0?q=${q}` });
  return links;
}

type Place = { store: Store; chain: string };

/** A sheet with the shop, what it sells (`children`) and the maps apps it can open in; shown while `place` is set. */
export function MapsSheet({ place, onClose, children }: { place: Place | null; onClose: () => void; children?: ReactNode }) {
  const { t } = useT();
  const c = useColors();
  // Keeps the shop on screen while the sheet slides away.
  const [shown, setShown] = useState({ place, children });
  if (place && place !== shown.place) setShown({ place, children });
  const o = place ?? shown.place;
  if (!o) return null;
  const links = mapLinks(o, t('offers.otherApp'));
  return (
    <BottomSheet visible={!!place} onClose={onClose} title={o.chain}>
      <View style={styles.sheet}>
        <Text color="textSecondary">{o.store.name}</Text>
        {place ? children : shown.children}
        <Text variant="footnote" color="textSecondary" style={styles.openIn}>
          {t('offers.openIn')}
        </Text>
        <View style={[styles.apps, { backgroundColor: c.surface }]}>
          {links.map((l, i) => (
            <ListRow
              key={l.app}
              icon={l.icon}
              iconColor={l.color}
              label={l.app}
              onPress={() => {
                onClose();
                void Linking.openURL(l.url);
              }}
              last={i === links.length - 1}
            />
          ))}
        </View>
      </View>
    </BottomSheet>
  );
}

/** "350 m" or "2.4 km". */
export function distanceText(km: number, t: ReturnType<typeof useT>['t'], lang: ReturnType<typeof useT>['lang']) {
  return km < 1
    ? t('offers.m', { m: Math.max(50, Math.round((km * 1000) / 50) * 50) })
    : t('offers.km', { km: new Intl.NumberFormat(intlLocale(lang), { maximumFractionDigits: 1 }).format(km) });
}

/** The offer's price per kg / l / piece and the product, for the maps sheet. */
export function OfferPrice({ offer: o }: { offer: Offer }) {
  const { t, lang } = useT();
  return (
    <Text variant="callout" numeric style={styles.sheetPrice}>
      {`${formatMoney(o.unit_price_minor, 'EUR', lang)}/${t(`unit.${o.base}`)}  ·  ${o.name}`}
    </Text>
  );
}

/** One shop selling the product for less: what it costs there, how far it is, and the saving per package. */
export function OfferRow({ offer: o, n, selected }: { offer: Offer; n?: number; selected?: boolean }) {
  const { t, lang } = useT();
  const c = useColors();
  const [open, setOpen] = useState(false);
  const money = (m: number) => formatMoney(m, 'EUR', lang);
  const unit = (u: string) => t(`unit.${u as 'kg'}`);
  const size = `${Number(o.amount.toFixed(3))} ${unit(o.unit)}`;
  const distance = o.km === null ? null : distanceText(o.km, t, lang);

  return (
    <>
      <SpringPressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityHint={t('offers.directions')}
        style={[styles.row, { backgroundColor: selected ? c.accentSoft : c.field }]}
      >
        {n !== undefined && (
          <View style={[styles.n, { borderColor: c.savings }]}>
            <Text variant="caption" numeric style={{ color: c.savings }} maxFontSizeMultiplier={1.2}>
              {n}
            </Text>
          </View>
        )}
        <View style={styles.flex}>
          <Text variant="callout" numberOfLines={1}>
            {o.chain}
            {distance && <Text variant="footnote" color="textSecondary">{`  ·  ${distance}`}</Text>}
          </Text>
          <Text variant="footnote" color="textSecondary" numberOfLines={1}>
            {o.store.name}
          </Text>
          <Text variant="footnote" color="textSecondary" numberOfLines={1}>
            {[`${size} ${t('insights.for')} ${money(o.price_minor)}`, o.on_sale ? t('offers.sale') : null, o.same_product ? null : t('insights.similar')]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <View style={styles.price}>
          <Text variant="callout" numeric>
            {`${money(o.unit_price_minor)}/${unit(o.base)}`}
          </Text>
          {o.save_minor !== null && o.save_minor > 0 && (
            <Text variant="caption" color="savings" numeric>
              {t('insights.savePer', { amount: money(o.save_minor) })}
            </Text>
          )}
        </View>
        <Navigation size={16} color={c.textSecondary} />
      </SpringPressable>
      <MapsSheet place={open ? o : null} onClose={() => setOpen(false)}>
        <OfferPrice offer={o} />
      </MapsSheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md },
  n: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  price: { alignItems: 'flex-end', gap: 2 },
  sheet: { paddingHorizontal: space.xl },
  sheetPrice: { marginTop: space.xs },
  openIn: { marginTop: space.lg, marginBottom: space.xs },
  apps: { borderRadius: radius.md, overflow: 'hidden' },
});
