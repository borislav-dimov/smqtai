import * as Location from 'expo-location';
import { Stack, useLocalSearchParams } from 'expo-router';
import { MapPin, Store } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapsSheet, OfferPrice, OfferRow } from '@/components/finance/OfferRow';
import { StoreMap, type Pin } from '@/components/finance/StoreMap';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { useOffers } from '@/features/offers/api';
import { capital } from '@/features/receipts/products';
import { useT } from '@/lib/i18n';
import { formatMoney, shortDate } from '@/lib/money';
import { space, useColors } from '@/theme';

/** Shops near the user that sell a product for less today, on a map and as a list. */
export default function OffersScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const { t, lang } = useT();
  const c = useColors();
  const q = useOffers(name);
  const [selected, setSelected] = useState<number | null>(null);
  const [sheet, setSheet] = useState(false);
  const insets = useSafeAreaInsets();
  const mapHeight = Math.round(useWindowDimensions().height * 0.45);

  const allow = async () => {
    const res = await Location.requestForegroundPermissionsAsync();
    if (res.granted) await q.refetch();
    else if (!res.canAskAgain) void Linking.openSettings();
  };

  const offers = q.data?.offers ?? [];
  const ref = q.data?.reference;
  // Only shops placed at their street address go on the map; numbers match the list.
  const pins: Pin[] = offers.flatMap((o, i) =>
    o.km !== null && o.store.lat !== null && o.store.lng !== null
      ? [
          {
            id: o.store.id,
            n: i + 1,
            lat: o.store.lat,
            lng: o.store.lng,
            label: o.chain,
            price: `${formatMoney(o.unit_price_minor, 'EUR', lang)}/${t(`unit.${o.base}`)}`,
          },
        ]
      : [],
  );
  const picked = offers.find((o) => o.store.id === selected) ?? null;

  return (
    // Not scrolled as a whole, so dragging the map never scrolls the page; the list below it scrolls.
    <ScreenContainer scroll={false}>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header">
        {capital(name)}
      </Text>
      {ref && (
        <Text color="textSecondary" style={styles.sub}>
          {t('offers.youPaid', { price: `${formatMoney(ref.unit_price_minor, ref.currency, lang)}/${t(`unit.${ref.base}`)}` })}
        </Text>
      )}
      {q.isPending ? (
        <View style={styles.loading}>
          <ActivityIndicator color={c.textSecondary} />
          <Text variant="footnote" color="textSecondary">
            {t('insights.searching')}
          </Text>
        </View>
      ) : q.isError ? (
        <EmptyState icon={Store} title={t('error.generic')} body={t('insights.offersError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : (
        <>
          {pins.length > 0 && (
            <View style={styles.map}>
              <StoreMap
                pins={pins}
                here={q.data.here}
                selected={selected}
                height={mapHeight}
                onSelect={(id) => {
                  setSelected(id);
                  setSheet(true);
                }}
              />
            </View>
          )}
          <ScrollView
            style={styles.list}
            contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.xl }]}
            showsVerticalScrollIndicator={false}
          >
            {!q.data.here && (
              <View style={[styles.notice, { backgroundColor: c.accentSoft }]}>
                <View style={styles.noticeText}>
                  <MapPin size={20} color={c.accent} />
                  <Text variant="footnote" style={styles.flex}>
                    {t('offers.noLocation')}
                  </Text>
                </View>
                <PrimaryButton title={t('offers.allow')} variant="secondary" onPress={allow} />
              </View>
            )}
            {offers.length === 0 ? (
              <EmptyState icon={Store} title={t('insights.noOffers')} body={t(q.data.here ? 'offers.noneNear' : 'offers.none')} />
            ) : (
              offers.map((o, i) => <OfferRow key={`${o.store.id}`} offer={o} n={o.km !== null ? i + 1 : undefined} selected={o.store.id === selected} />)
            )}
            {q.data.day && (
              <Text variant="caption" color="textSecondary">
                {t('offers.source', { date: shortDate(q.data.day, lang) })}
              </Text>
            )}
          </ScrollView>
        </>
      )}
      <MapsSheet place={sheet ? picked : null} onClose={() => setSheet(false)}>
        {picked && <OfferPrice offer={picked} />}
      </MapsSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sub: { marginTop: space.xs },
  loading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xl },
  map: { marginTop: space.lg },
  // The gap under the map is outside the scrolling list, so rows never slide up against the map.
  list: { flex: 1, marginHorizontal: -space.xl, marginTop: space.lg },
  body: { gap: space.sm, paddingHorizontal: space.xl },
  notice: { gap: space.md, padding: space.md, borderRadius: 14 },
  noticeText: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  flex: { flexShrink: 1 },
});
