import { Stack, useLocalSearchParams } from 'expo-router';
import { BarChart3 } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRow } from '@/components/ui/ListRow';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { CATEGORIES } from '@/config/categories';
import { useRecap } from '@/features/recap/api';
import { useT } from '@/lib/i18n';
import { formatMoney, intlLocale } from '@/lib/money';
import { space, useColors } from '@/theme';

/** One month in review: what was spent, on what, and which products got more expensive. */
export default function Recap() {
  const { month } = useLocalSearchParams<{ month: string }>();
  const { t, lang } = useT();
  const c = useColors();
  const r = useRecap(month);
  const name = (d: Date) => new Intl.DateTimeFormat(intlLocale(lang), { month: 'long' }).format(d);
  const money = (m: number) => formatMoney(m, r.currency, lang);
  const diff = r.spent - r.prev;

  return (
    <ScreenContainer>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {t('recap.title', { month: name(r.start) })}
      </Text>
      {r.isError ? (
        <EmptyState icon={BarChart3} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: r.refetch }} />
      ) : r.isPending ? (
        <ActivityIndicator color={c.textSecondary} />
      ) : r.spent === 0 ? (
        <EmptyState icon={BarChart3} title={t('insights.empty.title')} body={t('insights.noMonth')} />
      ) : (
        <>
          <Card title={t('recap.spent')}>
            <Text variant="title" numeric>
              {money(r.spent)}
            </Text>
            {r.prev > 0 && (
              <Text variant="footnote" color={diff > 0 ? 'danger' : diff < 0 ? 'savings' : 'textSecondary'}>
                {t(diff > 0 ? 'insights.more' : diff < 0 ? 'insights.less' : 'insights.same', { amount: money(Math.abs(diff)), month: name(r.before) })}
              </Text>
            )}
            <View style={styles.text} accessibilityLiveRegion="polite">
              {r.text.isLoading ? (
                <ActivityIndicator color={c.textSecondary} />
              ) : (
                r.top.length > 0 && <Text color={r.text.data ? 'text' : 'textSecondary'}>{r.text.data ?? t('recap.noText')}</Text>
              )}
            </View>
          </Card>

          {r.top.length > 0 && (
            <Card title={t('recap.top')}>
              <View style={styles.rows}>
                {r.top.map((x, i) => (
                  <ListRow
                    key={x.category}
                    icon={CATEGORIES[x.category].icon}
                    iconColor={CATEGORIES[x.category].color}
                    label={t(`cat.${x.category}`)}
                    value={`${money(x.amount)} · ${x.share}%`}
                    last={i === r.top.length - 1}
                  />
                ))}
              </View>
              {r.excluded && (
                <Text variant="caption" color="textSecondary">
                  {t('insights.otherCurrencies')}
                </Text>
              )}
            </Card>
          )}

          {r.rises.length > 0 && (
            <Card title={t('recap.rises')}>
              {r.rises.map((x) => (
                <View key={x.item_key + x.currency} style={styles.rise} accessible>
                  <View style={styles.flex}>
                    <Text variant="callout" numberOfLines={2}>
                      {x.item_key}
                    </Text>
                    <Text variant="footnote" color="textSecondary" numeric>
                      {formatMoney(x.old_minor, x.currency, lang)} → {formatMoney(x.new_minor, x.currency, lang)}
                    </Text>
                  </View>
                  <Text variant="callout" color="danger" numeric>
                    +{x.percent}%
                  </Text>
                </View>
              ))}
            </Card>
          )}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { marginBottom: space.xl },
  text: { paddingTop: space.lg, paddingBottom: space.sm },
  // ListRow has its own side padding; line it up with the card title.
  rows: { marginHorizontal: -space.lg },
  rise: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
});
