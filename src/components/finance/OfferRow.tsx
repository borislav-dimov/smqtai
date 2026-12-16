import { Navigation } from 'lucide-react-native';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import type { Offer } from '@/features/offers/offers';
import { useT } from '@/lib/i18n';
import { formatMoney, intlLocale } from '@/lib/money';
import { radius, space, useColors } from '@/theme';

/** Opens the phone's maps app: at the shop's pin when it is known, otherwise searching its address. */
export function openDirections(o: Offer) {
  const { lat, lng, precise, name } = o.store;
  const exact = precise && lat !== null && lng !== null;
  const label = encodeURIComponent(`${o.chain} ${name}`);
  const url =
    Platform.OS === 'ios'
      ? exact
        ? `https://maps.apple.com/?daddr=${lat},${lng}&q=${label}`
        : `https://maps.apple.com/?q=${label}`
      : exact
        ? `geo:${lat},${lng}?q=${lat},${lng}(${label})`
        : `geo:0,0?q=${label}`;
  void Linking.openURL(url);
}

/** One shop selling the product for less: what it costs there, how far it is, and the saving per package. */
export function OfferRow({ offer: o, n, selected }: { offer: Offer; n?: number; selected?: boolean }) {
  const { t, lang } = useT();
  const c = useColors();
  const money = (m: number) => formatMoney(m, 'EUR', lang);
  const unit = (u: string) => t(`unit.${u as 'kg'}`);
  const size = `${Number(o.amount.toFixed(3))} ${unit(o.unit)}`;
  const distance =
    o.km === null
      ? null
      : o.km < 1
        ? t('offers.m', { m: Math.max(50, Math.round((o.km * 1000) / 50) * 50) })
        : t('offers.km', { km: new Intl.NumberFormat(intlLocale(lang), { maximumFractionDigits: 1 }).format(o.km) });

  return (
    <SpringPressable
      onPress={() => openDirections(o)}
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
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md },
  n: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  price: { alignItems: 'flex-end', gap: 2 },
});
