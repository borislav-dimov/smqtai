import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Store } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ReceiptRow } from '@/components/finance/ReceiptRow';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { useRates } from '@/features/rates/api';
import { useShopReceipts } from '@/features/receipts/api';
import { capital, productsOf } from '@/features/receipts/products';
import { useAccount } from '@/features/settings/api';
import { useT } from '@/lib/i18n';
import { formatMoney, shortDate, sumInCurrency } from '@/lib/money';
import { space, useColors } from '@/theme';

/** What was spent in one shop, what is usually bought there, and its receipts. */
export default function ShopScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const { t, lang } = useT();
  const c = useColors();
  const q = useShopReceipts(name);
  const rates = useRates().data;
  const currency = useAccount().data?.settings?.currency ?? 'EUR';
  const receipts = q.data ?? [];
  const { total, excluded } = sumInCurrency(receipts, currency, rates);
  const counted = receipts.length - excluded;
  const products = productsOf(receipts.flatMap((r) => r.items.map((i) => ({ ...i, receipt: r })))).slice(0, 10);

  return (
    <ScreenContainer>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {name}
      </Text>
      {q.isPending ? (
        <ActivityIndicator color={c.textSecondary} />
      ) : q.isError ? (
        <EmptyState icon={Store} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : receipts.length === 0 ? (
        <EmptyState icon={Store} title={t('receipts.empty.title')} body={t('shop.emptyBody')} />
      ) : (
        <>
          <Card title={t('shop.spent')}>
            <Text variant="title" numeric>
              {formatMoney(total, currency, lang)}
            </Text>
            <Text variant="footnote" color="textSecondary" style={styles.pad}>
              {[t('shop.visits', { n: receipts.length }), counted > 0 && t('shop.average', { amount: formatMoney(Math.round(total / counted), currency, lang) })].filter(Boolean).join(' · ')}
            </Text>
            {excluded > 0 && (
              <Text variant="caption" color="textSecondary" style={styles.pad}>
                {t('insights.otherCurrencies')}
              </Text>
            )}
          </Card>
          {products.length > 0 && (
            <Card title={t('shop.usual')}>
              {products.map((p) => (
                <SpringPressable key={p.key} pressedScale={0.985} onPress={() => router.push({ pathname: '/product', params: { name: p.key } })} style={styles.row}>
                  <View style={styles.flex}>
                    <Text variant="callout" numberOfLines={2}>
                      {capital(p.key)}
                    </Text>
                    <Text variant="footnote" color="textSecondary">
                      {t('shop.times', { n: p.times, date: shortDate(p.last.receipt.purchased_at, lang) })}
                    </Text>
                  </View>
                  <Text variant="callout" numeric>
                    {formatMoney(p.last.unit_price_minor, p.last.receipt.currency, lang)}
                  </Text>
                </SpringPressable>
              ))}
            </Card>
          )}
          <Card title={t('receipts.title')}>
            {receipts.map((r, i) => (
              <ReceiptRow key={r.id} receipt={r} last={i === receipts.length - 1} />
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
  pad: { paddingBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm },
});
