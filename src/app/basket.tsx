import * as Location from 'expo-location';
import { Stack } from 'expo-router';
import { MapPin, ShoppingBasket, Store } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { distanceText, MapsSheet } from '@/components/finance/OfferRow';
import { StoreMap, type Pin } from '@/components/finance/StoreMap';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { useBasket } from '@/features/offers/api';
import type { Basket } from '@/features/offers/basket';
import { capital } from '@/features/receipts/products';
import { useShoppingList } from '@/features/shopping/api';
import { useT } from '@/lib/i18n';
import { formatMoney, shortDate } from '@/lib/money';
import { radius, space, useColors } from '@/theme';

/** The shops near the user that sell what is left on the shopping list for least, on a map and as a list. */
export default function BasketScreen() {
  const { t, lang } = useT();
  const c = useColors();
  const list = useShoppingList();
  const names = (list.data ?? []).filter((i) => !i.done).map((i) => i.name);
  const q = useBasket(names);
  const [selected, setSelected] = useState<number | null>(null);
  const [sheet, setSheet] = useState(false);
  const insets = useSafeAreaInsets();
  const mapHeight = Math.round(useWindowDimensions().height * 0.4);
  const money = (m: number) => formatMoney(m, 'EUR', lang);

  const allow = async () => {
    const res = await Location.requestForegroundPermissionsAsync();
    if (res.granted) await q.refetch();
    else if (!res.canAskAgain) void Linking.openSettings();
  };

  const baskets = q.data?.baskets ?? [];
  const pins: Pin[] = baskets.flatMap((b, i) =>
    b.store.lat !== null && b.store.lng !== null ? [{ id: b.store.id, n: i + 1, lat: b.store.lat, lng: b.store.lng, label: b.chain, price: money(b.total_minor) }] : [],
  );
  const picked = baskets.find((b) => b.store.id === selected) ?? null;
  const choose = (id: number) => {
    setSelected(id);
    setSheet(true);
  };

  return (
    // Not scrolled as a whole, so dragging the map never scrolls the page; the list below it scrolls.
    <ScreenContainer scroll={false}>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header">
        {t('basket.title')}
      </Text>
      {list.isSuccess && names.length === 0 ? (
        <EmptyState icon={ShoppingBasket} title={t('shopping.empty')} body={t('basket.nothing')} />
      ) : list.isPending || q.isPending ? (
        <View style={styles.loading}>
          <ActivityIndicator color={c.textSecondary} />
          <Text variant="footnote" color="textSecondary">
            {t('insights.searching')}
          </Text>
        </View>
      ) : list.isError || q.isError ? (
        <EmptyState icon={Store} title={t('error.generic')} body={t('insights.offersError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : !q.data.here ? (
        <View style={[styles.notice, { backgroundColor: c.accentSoft }]}>
          <View style={styles.noticeText}>
            <MapPin size={20} color={c.accent} />
            <Text variant="footnote" style={styles.flex}>
              {t('basket.noLocation')}
            </Text>
          </View>
          <PrimaryButton title={t('offers.allow')} variant="secondary" onPress={allow} />
        </View>
      ) : (
        <>
          {pins.length > 0 && (
            <View style={styles.map}>
              <StoreMap pins={pins} here={q.data.here} selected={selected} height={mapHeight} onSelect={choose} />
            </View>
          )}
          <ScrollView style={styles.list} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.xl }]} showsVerticalScrollIndicator={false}>
            {baskets.length === 0 ? (
              <EmptyState icon={Store} title={t('insights.noOffers')} body={t('basket.none')} />
            ) : (
              baskets.map((b, i) => <BasketRow key={b.store.id} basket={b} n={i + 1} selected={b.store.id === selected} onPress={() => choose(b.store.id)} />)
            )}
            {q.data.unmatched.length > 0 && (
              <Text variant="footnote" color="textSecondary">
                {t('basket.unmatched', { names: q.data.unmatched.join(', ') })}
              </Text>
            )}
            <Text variant="caption" color="textSecondary">
              {t('basket.sizes')}
            </Text>
            {q.data.day && (
              <Text variant="caption" color="textSecondary">
                {t('offers.source', { date: shortDate(q.data.day, lang) })}
              </Text>
            )}
          </ScrollView>
        </>
      )}
      <MapsSheet place={sheet ? picked : null} onClose={() => setSheet(false)}>
        {picked && (
          <View style={styles.picks}>
            <Text variant="callout" numeric>
              {t('basket.total', { amount: money(picked.total_minor) })}
            </Text>
            {picked.picks.map((p) => (
              <Text key={p.item} variant="footnote" color="textSecondary" numeric>
                {[`${capital(p.item)}: ${p.product}`, money(p.price_minor), p.on_sale ? t('offers.sale') : null].filter(Boolean).join(' · ')}
              </Text>
            ))}
            {picked.missing.length > 0 && (
              <Text variant="footnote" color="danger">
                {t('basket.missing', { names: picked.missing.join(', ') })}
              </Text>
            )}
          </View>
        )}
      </MapsSheet>
    </ScreenContainer>
  );
}

/** One shop: how far it is, how much of the list it has and what the list costs there. */
function BasketRow({ basket: b, n, selected, onPress }: { basket: Basket; n: number; selected: boolean; onPress: () => void }) {
  const { t, lang } = useT();
  const c = useColors();
  return (
    <SpringPressable onPress={onPress} accessibilityRole="button" accessibilityHint={t('offers.directions')} style={[styles.row, { backgroundColor: selected ? c.accentSoft : c.field }]}>
      <View style={[styles.n, { borderColor: c.savings }]}>
        <Text variant="caption" numeric style={{ color: c.savings }} maxFontSizeMultiplier={1.2}>
          {n}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text variant="callout" numberOfLines={1}>
          {b.chain}
          <Text variant="footnote" color="textSecondary">{`  ·  ${distanceText(b.km, t, lang)}`}</Text>
        </Text>
        <Text variant="footnote" color="textSecondary" numberOfLines={1}>
          {b.store.name}
        </Text>
        <Text variant="footnote" color={b.missing.length ? 'danger' : 'savings'} numberOfLines={2}>
          {b.missing.length ? t('basket.missing', { names: b.missing.join(', ') }) : t('basket.all', { n: b.picks.length })}
        </Text>
      </View>
      <Text variant="callout" numeric>
        {formatMoney(b.total_minor, 'EUR', lang)}
      </Text>
    </SpringPressable>
  );
}

const styles = StyleSheet.create({
  loading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xl },
  map: { marginTop: space.lg },
  // The gap under the map is outside the scrolling list, so rows never slide up against the map.
  list: { flex: 1, marginHorizontal: -space.xl, marginTop: space.lg },
  body: { gap: space.sm, paddingHorizontal: space.xl },
  notice: { gap: space.md, padding: space.md, borderRadius: 14, marginTop: space.lg },
  noticeText: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md },
  n: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  picks: { gap: space.xs, marginTop: space.sm },
});
