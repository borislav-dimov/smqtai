import * as Location from 'expo-location';
import { Stack, useLocalSearchParams } from 'expo-router';
import { MapPin, Store } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { OfferRow } from '@/components/finance/OfferRow';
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

  const allow = async () => {
    const res = await Location.requestForegroundPermissionsAsync();
    if (res.granted) await q.refetch();
    else if (!res.canAskAgain) void Linking.openSettings();
  };

  const offers = q.data?.offers ?? [];
  const ref = q.data?.reference;
  // Only shops placed at their street address go on the map; numbers match the list.
  const pins: Pin[] = offers.flatMap((o, i) =>
    o.km !== null && o.store.lat !== null && o.store.lng !== null ? [{ id: o.store.id, n: i + 1, lat: o.store.lat, lng: o.store.lng, label: o.chain }] : [],
  );

  return (
    <ScreenContainer>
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
        <View style={styles.body}>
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
          {pins.length > 0 && <StoreMap pins={pins} here={q.data.here} selected={selected} onSelect={setSelected} />}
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
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sub: { marginTop: space.xs },
  loading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xl },
  body: { gap: space.sm, marginTop: space.lg },
  notice: { gap: space.md, padding: space.md, borderRadius: 14 },
  noticeText: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  flex: { flexShrink: 1 },
});
