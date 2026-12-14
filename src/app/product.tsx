import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ChartLine } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { PriceChart } from '@/components/finance/PriceChart';
import { ShopBadge } from '@/components/finance/ShopBadge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { useRates } from '@/features/rates/api';
import { useProductPrices } from '@/features/receipts/api';
import { capital, latestByShop, type Bought } from '@/features/receipts/products';
import { useAccount } from '@/features/settings/api';
import { useT } from '@/lib/i18n';
import { convert, formatMoney, shortDate } from '@/lib/money';
import { space, useColors } from '@/theme';

/** Every price paid for one product: over time, per shop, and the receipts behind it. */
export default function ProductScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const { t, lang } = useT();
  const c = useColors();
  const q = useProductPrices(name);
  const rates = useRates().data;
  const currency = useAccount().data?.settings?.currency ?? 'EUR';
  // Compared in one currency; the list of purchases keeps each price as it was paid.
  const priced = (list: Bought[]) =>
    list.flatMap((b) => {
      const price = convert(b.unit_price_minor, b.receipt.currency, currency, rates);
      return price === null ? [] : [{ shop: b.receipt.merchant?.name ?? '', at: b.receipt.purchased_at, price }];
    });
  const money = (m: number) => formatMoney(m, currency, lang);

  const bought = q.data ?? [];
  const points = priced(bought);
  const first = points[0];
  const latest = points.at(-1);
  const diff = first && latest ? latest.price - first.price : 0;
  const shops = priced(latestByShop(bought)).sort((a, b) => a.price - b.price);

  return (
    <ScreenContainer>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {capital(name)}
      </Text>
      {q.isPending ? (
        <ActivityIndicator color={c.textSecondary} />
      ) : q.isError ? (
        <EmptyState icon={ChartLine} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : bought.length === 0 ? (
        <EmptyState icon={ChartLine} title={t('product.empty')} body={t('product.emptyBody')} />
      ) : (
        <>
          {first && latest && (
            <Card title={t('product.history')}>
              <Text variant="title" numeric>
                {money(latest.price)}
              </Text>
              {points.length > 1 ? (
                <>
                  <Text variant="footnote" color={diff > 0 ? 'danger' : diff < 0 ? 'savings' : 'textSecondary'}>
                    {t(diff > 0 ? 'product.more' : diff < 0 ? 'product.less' : 'product.same', { amount: money(Math.abs(diff)), date: shortDate(first.at, lang) })}
                  </Text>
                  <PriceChart points={points} currency={currency} />
                </>
              ) : (
                <Text variant="footnote" color="textSecondary" style={styles.once}>
                  {t('product.once')}
                </Text>
              )}
            </Card>
          )}
          {shops.length > 0 && (
            <Card title={t('product.shops')}>
              {shops.map((s, i) => {
                const cheapest = i === 0 && shops.length > 1;
                return (
                  <SpringPressable key={s.shop} pressedScale={0.985} onPress={() => router.push({ pathname: '/shop', params: { name: s.shop } })} style={styles.row}>
                    <ShopBadge name={s.shop} />
                    <View style={styles.flex}>
                      <Text variant="callout" numberOfLines={1}>
                        {s.shop}
                      </Text>
                      <Text variant="footnote" color={cheapest ? 'savings' : 'textSecondary'}>
                        {cheapest ? `${t('product.cheapest')} · ${shortDate(s.at, lang)}` : shortDate(s.at, lang)}
                      </Text>
                    </View>
                    <Text variant="callout" numeric>
                      {money(s.price)}
                    </Text>
                  </SpringPressable>
                );
              })}
            </Card>
          )}
          <Card title={t('product.purchases')}>
            {[...bought].reverse().map((b, i) => (
              <SpringPressable key={i} pressedScale={0.985} onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: b.receipt.id } })} style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="callout">{shortDate(b.receipt.purchased_at, lang)}</Text>
                  <Text variant="footnote" color="textSecondary" numberOfLines={1}>
                    {b.receipt.merchant?.name ?? t('receipts.unknownMerchant')}
                  </Text>
                </View>
                <Text variant="callout" numeric>
                  {formatMoney(b.unit_price_minor, b.receipt.currency, lang)}
                </Text>
              </SpringPressable>
            ))}
          </Card>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  title: { marginBottom: space.lg },
  once: { paddingBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm },
});
