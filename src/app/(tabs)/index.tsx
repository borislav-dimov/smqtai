import { router } from 'expo-router';
import { BarChart3, ChevronRight, MessageCircle, ReceiptText, ScanLine, UserRound, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ReceiptRow } from '@/components/finance/ReceiptRow';
import { TAB_BAR_HEIGHT } from '@/components/navigation/GlassTabBar';
import { AnimatedAmount } from '@/components/ui/AnimatedAmount';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { CATEGORIES } from '@/config/categories';
import { useRates } from '@/features/rates/api';
import { monthKey } from '@/features/recap/api';
import { useMonthReceiptTotals, useReceipts, useReceiptTotals } from '@/features/receipts/api';
import { useCategorySums, useMonthSums } from '@/features/receipts/totals';
import { useAccount } from '@/features/settings/api';
import { useT } from '@/lib/i18n';
import { formatMoney, intlLocale, sumInCurrency } from '@/lib/money';
import { radius, space, useColors } from '@/theme';

export default function Home() {
  const { t, lang } = useT();
  const c = useColors();
  const account = useAccount();
  const month = useMonthReceiptTotals();
  const recent = useReceipts(5);
  const rates = useRates();

  const name = account.data?.profile?.display_name;
  const currency = account.data?.settings?.currency ?? 'EUR';
  const budget = account.data?.settings?.monthly_budget_minor ?? null;
  const hour = new Date().getHours();
  const greeting = t(hour < 12 ? 'home.greeting.morning' : hour < 18 ? 'home.greeting.afternoon' : 'home.greeting.evening');
  const monthLabel = new Intl.DateTimeFormat(intlLocale(lang), { month: 'long', year: 'numeric' }).format(new Date());
  const sum = month.data ? sumInCurrency(month.data, currency, rates.data) : null;

  return (
    <ScreenContainer bottomInset={TAB_BAR_HEIGHT + space.lg} backdrop={<HeroGlow />}>
      <View style={styles.header}>
        <SpringPressable
          onPress={() => router.navigate('/profile')}
          accessibilityLabel={t('home.openProfile')}
          style={[styles.avatar, { backgroundColor: c.surface, boxShadow: c.raisedShadow }]}
        >
          <UserRound size={22} color={c.accent} />
        </SpringPressable>
        <View style={styles.flex}>
          <Text variant="callout" numberOfLines={1}>
            {name ? `${greeting}, ${name}` : greeting}
          </Text>
          <Text variant="footnote" color="textSecondary" style={styles.cap}>
            {monthLabel}
          </Text>
        </View>
      </View>

      {/* Spending overview */}
      <View style={styles.hero}>
        <Text variant="callout" color="textSecondary">
          {t('home.spentThisMonth')} · {currency}
        </Text>
        {month.isError ? (
          <Retry onPress={() => month.refetch()} />
        ) : sum ? (
          <AnimatedAmount minor={sum.total} currency={currency} language={lang} />
        ) : (
          <View style={[styles.skeleton, { backgroundColor: c.field }]} />
        )}
        {sum && budget !== null && <BudgetPill spent={sum.total} budget={budget} currency={currency} />}
        {sum && sum.excluded > 0 && (
          <Text variant="footnote" color="textSecondary" style={styles.center}>
            {t('home.excluded', { n: sum.excluded })}
          </Text>
        )}
      </View>

      <View style={styles.actions}>
        <RoundAction icon={ScanLine} label={t('tabs.scan')} onPress={() => router.navigate('/scan')} />
        <RoundAction icon={ReceiptText} label={t('tabs.receipts')} onPress={() => router.navigate('/receipts')} />
        <RoundAction icon={BarChart3} label={t('tabs.insights')} onPress={() => router.navigate('/insights')} />
      </View>

      <RecapCard />

      <Card title={t('home.recent')} action={recent.data?.length ? { label: t('home.seeAll'), onPress: () => router.navigate('/receipts') } : undefined}>
        {recent.isError ? (
          <Retry onPress={() => recent.refetch()} />
        ) : recent.isPending ? (
          <View style={[styles.skeletonList, { backgroundColor: c.field }]} />
        ) : recent.data.length === 0 ? (
          <EmptyState icon={ReceiptText} title={t('receipts.empty.title')} body={t('receipts.empty.body')} />
        ) : (
          recent.data.map((r, i) => <ReceiptRow key={r.id} receipt={r} last={i === recent.data.length - 1} />)
        )}
      </Card>

      <AssistantCard />

      <InsightsCard spent={sum?.total ?? null} />
    </ScreenContainer>
  );
}

function AssistantCard() {
  const { t } = useT();
  const c = useColors();
  return (
    <SpringPressable onPress={() => router.push('/assistant')} pressedScale={0.985} accessibilityLabel={`${t('ask.title')}. ${t('ask.teaser')}`}>
      <Card>
        <View style={[styles.topRow, styles.ask]}>
          <View style={[styles.tile, { backgroundColor: c.fill }]}>
            <MessageCircle size={20} color={c.onFill} strokeWidth={2} />
          </View>
          <View style={styles.flex}>
            <Text variant="callout">{t('ask.title')}</Text>
            <Text variant="footnote" color="textSecondary">
              {t('ask.teaser')}
            </Text>
          </View>
          <ChevronRight size={20} color={c.textSecondary} strokeWidth={2} />
        </View>
      </Card>
    </SpringPressable>
  );
}

/** Points to last month's recap during the first week of a month. */
function RecapCard() {
  const { t, lang } = useT();
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const { sums } = useMonthSums(last, 1);
  if (now.getDate() > 7 || !sums[0]) return null;
  const month = new Intl.DateTimeFormat(intlLocale(lang), { month: 'long' }).format(last);
  return (
    <Card title={t('recap.title', { month })} action={{ label: t('recap.open'), onPress: () => router.push({ pathname: '/recap/[month]', params: { month: monthKey(1) } }) }}>
      <Text variant="callout" color="textSecondary" style={styles.recap}>
        {t('recap.teaser')}
      </Text>
    </Card>
  );
}

/** This month's biggest category, and spending compared with the same day last month (a full month would always look better). */
function InsightsCard({ spent }: { spent: number | null }) {
  const { t, lang } = useT();
  const c = useColors();
  const rates = useRates();
  const { sorted, q, currency } = useCategorySums(0);
  const now = new Date();
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const thisStart = new Date(now.getFullYear(), now.getMonth(), 1);
  // End of the same day last month, or of its last day when that month is shorter.
  const prevEnd = new Date(Math.min(new Date(now.getFullYear(), now.getMonth() - 1, now.getDate() + 1).getTime(), thisStart.getTime()));
  const prev = useReceiptTotals(prevStart, prevEnd);
  const before = prev.data ? sumInCurrency(prev.data, currency, rates.data).total : 0;
  const diff = spent !== null && before > 0 ? spent - before : null;
  const top = sorted[0];
  const all = sorted.reduce((s, [, v]) => s + v, 0);
  const Icon = top && CATEGORIES[top[0]].icon;

  return (
    <Card title={t('home.insights')} action={top ? { label: t('home.seeAll'), onPress: () => router.navigate('/insights') } : undefined}>
      {q.isError ? (
        <Retry onPress={() => q.refetch()} />
      ) : q.isPending ? (
        <View style={[styles.skeletonList, { backgroundColor: c.field }]} />
      ) : !top || !Icon ? (
        <EmptyState icon={BarChart3} title={t('insights.empty.title')} body={t('insights.noMonth')} />
      ) : (
        <View style={styles.insight}>
          <View style={styles.topRow} accessible>
            <View style={[styles.tile, { backgroundColor: CATEGORIES[top[0]].color }]}>
              <Icon size={20} color="#FFFFFF" strokeWidth={2} />
            </View>
            <View style={styles.flex}>
              <Text variant="callout" numberOfLines={1}>
                {t(`cat.${top[0]}`)}
              </Text>
              <Text variant="footnote" color="textSecondary">
                {t('home.topCategory')}
              </Text>
            </View>
            <View style={styles.right}>
              <Text variant="callout" numeric>
                {formatMoney(top[1], currency, lang)}
              </Text>
              <Text variant="footnote" color="textSecondary" numeric>
                {Math.round((top[1] / all) * 100)}%
              </Text>
            </View>
          </View>
          {diff !== null && (
            <Text variant="footnote" color={diff > 0 ? 'danger' : diff < 0 ? 'savings' : 'textSecondary'}>
              {t(diff > 0 ? 'home.more' : diff < 0 ? 'home.less' : 'home.same', {
                amount: formatMoney(Math.abs(diff), currency, lang),
                month: new Intl.DateTimeFormat(intlLocale(lang), { month: 'long' }).format(prevStart),
              })}
            </Text>
          )}
        </View>
      )}
    </Card>
  );
}

/** Soft accent fade behind the header, fading into the page background. */
function HeroGlow() {
  const c = useColors();
  const { width } = useWindowDimensions();
  return (
    <Svg pointerEvents="none" width={width} height={440} style={styles.glow}>
      <Defs>
        <LinearGradient id="hero" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={c.heroTop} />
          <Stop offset="100%" stopColor={c.background} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={440} fill="url(#hero)" />
    </Svg>
  );
}

function BudgetPill({ spent, budget, currency }: { spent: number; budget: number; currency: string }) {
  const { t, lang } = useT();
  const c = useColors();
  const over = spent > budget;
  const fmt = (m: number) => formatMoney(m, currency, lang);
  const ratio = budget > 0 ? Math.min(1, spent / budget) : 1;
  return (
    <View
      style={[styles.pill, { backgroundColor: c.surface, boxShadow: c.raisedShadow }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
    >
      <Text variant="footnote" color={over ? 'danger' : 'text'} numeric>
        {over ? t('home.budgetOver', { amount: fmt(spent - budget) }) : t('home.budgetLeft', { amount: fmt(budget - spent), budget: fmt(budget) })}
      </Text>
      <View style={[styles.track, { backgroundColor: c.lensRest }]}>
        <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: over ? c.danger : c.accent }]} />
      </View>
    </View>
  );
}

function RoundAction({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <SpringPressable haptic onPress={onPress} accessibilityLabel={label} pressedScale={0.94} style={styles.action}>
      <View style={[styles.circle, { backgroundColor: c.surface, boxShadow: c.raisedShadow }]}>
        <Icon size={27} color={c.accent} strokeWidth={1.9} />
      </View>
      <Text variant="footnote" numberOfLines={1}>
        {label}
      </Text>
    </SpringPressable>
  );
}

function Retry({ onPress }: { onPress: () => void }) {
  const { t } = useT();
  return (
    <View style={styles.retry}>
      <Text variant="footnote" color="textSecondary" style={styles.center}>
        {t('common.loadError')}
      </Text>
      <PrimaryButton title={t('common.retry')} variant="plain" onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  glow: { position: 'absolute', top: 0, left: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cap: { textTransform: 'capitalize' },
  avatar: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', gap: space.sm, marginTop: space.xxxl, marginBottom: space.xxl },
  skeleton: { height: 52, width: 200, borderRadius: radius.sm },
  pill: { alignItems: 'center', gap: 6, paddingHorizontal: space.lg, paddingVertical: space.sm + 2, borderRadius: radius.pill, marginTop: space.sm },
  track: { width: 140, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: space.xxl, marginBottom: space.xxl },
  action: { alignItems: 'center', gap: space.sm, minWidth: 80 },
  circle: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
  skeletonList: { height: 120, borderRadius: radius.md, marginVertical: space.md },
  recap: { paddingBottom: space.sm },
  insight: { gap: space.md, paddingVertical: space.md },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  ask: { paddingBottom: space.sm },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  retry: { paddingVertical: space.md, alignItems: 'center', gap: space.xs },
});
