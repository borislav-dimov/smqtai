import { router } from 'expo-router';
import { BarChart3, CalendarDays, ChartLine, ChevronLeft, ChevronRight, ExternalLink, Repeat } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { TAB_BAR_HEIGHT } from '@/components/navigation/GlassTabBar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { CATEGORIES } from '@/config/categories';
import { useCategoryBudgets } from '@/features/budget/api';
import { monthKey } from '@/features/recap/api';
import { useOffers, useRecurringItems } from '@/features/receipts/api';
import { useCategorySums, useMonthSums } from '@/features/receipts/totals';
import { useT } from '@/lib/i18n';
import { formatMoney, intlLocale } from '@/lib/money';
import { radius, space, useColors } from '@/theme';
import type { RecurringItem } from '@/types/db';

export default function Insights() {
  const { t } = useT();
  const recurring = useRecurringItems();
  const [ago, setAgo] = useState(0);

  return (
    <ScreenContainer bottomInset={TAB_BAR_HEIGHT + space.lg}>
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {t('insights.title')}
      </Text>
      <MonthChart ago={ago} onSelect={setAgo} />
      <ByCategory ago={ago} />
      <Card title={t('insights.regular')}>
        {recurring.isPending ? (
          <ActivityIndicator style={styles.pad} />
        ) : recurring.isError ? (
          <EmptyState icon={Repeat} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => recurring.refetch() }} />
        ) : recurring.data.length === 0 ? (
          <EmptyState icon={Repeat} title={t('insights.regular')} body={t('insights.regularEmpty')} />
        ) : (
          <>
            {recurring.data.map((it, i) => (
              <RecurringRow key={it.item_key} item={it} last={i === recurring.data.length - 1} />
            ))}
            <Text variant="caption" color="textSecondary" style={styles.pad}>
              {t('insights.disclaimer')}
            </Text>
          </>
        )}
      </Card>
    </ScreenContainer>
  );
}

const SCROLL_MONTHS = 24;
const CHART_HEIGHT = 120;
const BAR_WIDTH = 40;
const STEP = BAR_WIDTH + 8;
const monthStart = (ago: number) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() - ago, 1);
};
/** Months between `d`'s month and the current one (0 = this month). */
const agoOf = (d: Date) => {
  const now = new Date();
  return (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth();
};

// Spending heat scale: light blue for a little, deep blue for the most; months with nothing stay grey.
const LIGHT = [199, 214, 255];
const DARK = [27, 47, 122];
function shade(v: number, max: number): { bg: string; ink: 'light' | 'dark' } | null {
  if (v <= 0 || max <= 0) return null;
  const t = 0.12 + 0.88 * Math.min(1, v / max);
  const ch = (i: number) => Math.round(LIGHT[i]! + (DARK[i]! - LIGHT[i]!) * t);
  return { bg: `rgb(${ch(0)},${ch(1)},${ch(2)})`, ink: t > 0.5 ? 'light' : 'dark' };
}

/** Scrollable months of spending (at least two years back); the month title opens a calendar to go further. */
function MonthChart({ ago, onSelect }: { ago: number; onSelect: (ago: number) => void }) {
  const { t, lang } = useT();
  const c = useColors();
  const [calendar, setCalendar] = useState(false);
  const [viewWidth, setViewWidth] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const placed = useRef(false);
  // Covers the selected month and the one before it (for the comparison), even when picked far back in the calendar.
  const span = Math.max(SCROLL_MONTHS, ago + 2);
  const { sums, q, currency } = useMonthSums(monthStart(span - 1), span);
  const locale = intlLocale(lang);
  const monthName = (a: number) => new Intl.DateTimeFormat(locale, { month: 'long' }).format(monthStart(a));
  const money = (m: number) => formatMoney(m, currency, lang);
  // sums[i] is the month span - 1 - i back; oldest on the left, this month on the right.
  const at = (a: number) => sums[span - 1 - a] ?? 0;
  const shown = Array.from({ length: span }, (_, i) => span - 1 - i);
  const max = Math.max(...shown.map(at));
  const current = at(ago);
  const diff = current - at(ago + 1);

  // Keep the selected month centred: jump there on first show, glide there after a new pick.
  useEffect(() => {
    if (!viewWidth || q.isPending) return;
    const x = (span - 1 - ago) * STEP - (viewWidth - BAR_WIDTH) / 2;
    scroller.current?.scrollTo({ x: Math.max(0, x), animated: placed.current });
    placed.current = true;
  }, [ago, span, viewWidth, q.isPending]);

  return (
    <Card>
      <SpringPressable onPress={() => setCalendar(true)} accessibilityRole="button" accessibilityHint={t('insights.pickMonth')} style={styles.monthButton}>
        <Text variant="footnote" color="textSecondary" style={styles.cap}>
          {t('insights.spentIn', { month: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(monthStart(ago)) })}
        </Text>
        <CalendarDays size={16} color={c.accent} />
      </SpringPressable>
      {q.isPending ? (
        <ActivityIndicator style={styles.pad} />
      ) : q.isError ? (
        <EmptyState icon={BarChart3} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : (
        <>
          <Text variant="title" numeric accessibilityLiveRegion="polite">
            {money(current)}
          </Text>
          <Text variant="footnote" color={diff > 0 ? 'danger' : diff < 0 ? 'savings' : 'textSecondary'}>
            {t(diff > 0 ? 'insights.more' : diff < 0 ? 'insights.less' : 'insights.same', { amount: money(Math.abs(diff)), month: monthName(ago + 1) })}
          </Text>
          <ScrollView
            ref={scroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={STEP}
            decelerationRate="fast"
            onLayout={(e) => setViewWidth(e.nativeEvent.layout.width)}
            style={styles.chartScroll}
            contentContainerStyle={styles.chart}
            accessibilityRole="tablist"
          >
            {shown.map((a) => {
              const v = at(a);
              const selected = a === ago;
              const s = shade(v, max);
              const d = monthStart(a);
              return (
                <SpringPressable
                  key={a}
                  onPress={() => onSelect(a)}
                  pressedScale={0.94}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(d)}, ${money(v)}`}
                  style={styles.column}
                >
                  <View style={styles.barArea}>
                    <View style={[styles.monthBar, { height: Math.max(6, max ? (v / max) * CHART_HEIGHT : 6), backgroundColor: s?.bg ?? c.field }]} />
                  </View>
                  <Text variant="caption" color={selected ? 'text' : 'textSecondary'} style={[styles.cap, selected && styles.bold]}>
                    {new Intl.DateTimeFormat(locale, { month: 'short' }).format(d).replace('.', '')}
                  </Text>
                  {/* The year under each January keeps you oriented while scrolling. */}
                  <Text variant="caption" color="textSecondary" style={styles.year}>
                    {d.getMonth() === 0 ? d.getFullYear() : ' '}
                  </Text>
                  <View style={[styles.dot, { backgroundColor: selected ? c.text : 'transparent' }]} />
                </SpringPressable>
              );
            })}
          </ScrollView>
          {ago > 0 && current > 0 && (
            <PrimaryButton title={t('recap.see', { month: monthName(ago) })} variant="plain" onPress={() => router.push({ pathname: '/recap/[month]', params: { month: monthKey(ago) } })} />
          )}
        </>
      )}
      <MonthCalendar visible={calendar} ago={ago} onClose={() => setCalendar(false)} onSelect={(a) => (onSelect(a), setCalendar(false))} />
    </Card>
  );
}

/** A year of months, each tinted by how much was spent; arrows move between years. */
function MonthCalendar({ visible, ago, onClose, onSelect }: { visible: boolean; ago: number; onClose: () => void; onSelect: (ago: number) => void }) {
  const { t, lang } = useT();
  const c = useColors();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(() => monthStart(ago).getFullYear());
  const [opened, setOpened] = useState(visible);
  // Jump to the selected month's year each time the sheet opens.
  if (visible !== opened) {
    setOpened(visible);
    if (visible) setYear(monthStart(ago).getFullYear());
  }
  const { sums, q, currency } = useMonthSums(new Date(year, 0, 1), 12);
  const max = Math.max(...sums);
  const locale = intlLocale(lang);

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('insights.pickMonth')}>
      <View style={styles.yearRow}>
        <SpringPressable onPress={() => setYear(year - 1)} accessibilityRole="button" accessibilityLabel={String(year - 1)} style={[styles.yearButton, { backgroundColor: c.field }]}>
          <ChevronLeft size={22} color={c.text} />
        </SpringPressable>
        <Text variant="headline" numeric accessibilityRole="header">
          {year}
        </Text>
        <SpringPressable
          onPress={() => setYear(year + 1)}
          disabled={year >= thisYear}
          accessibilityRole="button"
          accessibilityLabel={String(year + 1)}
          style={[styles.yearButton, { backgroundColor: c.field, opacity: year >= thisYear ? 0.35 : 1 }]}
        >
          <ChevronRight size={22} color={c.text} />
        </SpringPressable>
      </View>
      {q.isPending ? (
        <ActivityIndicator style={styles.pad} />
      ) : (
        <View style={styles.grid}>
          {sums.map((v, m) => {
            const a = agoOf(new Date(year, m, 1));
            const future = a < 0;
            const selected = a === ago;
            const s = shade(v, max);
            const ink = s?.ink === 'light' ? '#FFFFFF' : c.text;
            const name = new Intl.DateTimeFormat(locale, { month: 'short' }).format(new Date(year, m, 1)).replace('.', '');
            return (
              <SpringPressable
                key={m}
                disabled={future}
                onPress={() => onSelect(a)}
                pressedScale={0.95}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: future }}
                accessibilityLabel={`${new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(year, m, 1))}, ${formatMoney(v, currency, lang)}`}
                style={[styles.cell, { backgroundColor: s?.bg ?? c.field, opacity: future ? 0.35 : 1, borderColor: selected ? c.text : 'transparent' }]}
              >
                <Text variant="callout" style={[styles.cap, { color: ink }]}>
                  {name}
                </Text>
                <Text variant="caption" numeric numberOfLines={1} adjustsFontSizeToFit style={{ color: s ? ink : c.textSecondary }}>
                  {v > 0 ? formatMoney(v, currency, lang) : '—'}
                </Text>
              </SpringPressable>
            );
          })}
        </View>
      )}
      <View style={styles.legend}>
        <Text variant="caption" color="textSecondary">
          {t('insights.less_short')}
        </Text>
        {[0.01, 0.3, 0.55, 0.8, 1].map((x) => (
          <View key={x} style={[styles.swatch, { backgroundColor: shade(x, 1)!.bg }]} />
        ))}
        <Text variant="caption" color="textSecondary">
          {t('insights.more_short')}
        </Text>
      </View>
    </BottomSheet>
  );
}

function ByCategory({ ago }: { ago: number }) {
  const { t, lang } = useT();
  const c = useColors();
  const { sorted, excluded, q, currency } = useCategorySums(ago);
  const { budgets } = useCategoryBudgets();
  const max = sorted[0]?.[1] ?? 1;

  return (
    <Card title={t('insights.byCategory')} action={{ label: t('budgets.short'), onPress: () => router.push('/budgets') }}>
      {q.isPending ? (
        <ActivityIndicator style={styles.pad} />
      ) : q.isError ? (
        <EmptyState icon={BarChart3} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : sorted.length === 0 ? (
        <EmptyState icon={BarChart3} title={t('insights.empty.title')} body={t('insights.noMonth')} />
      ) : (
        <View style={styles.bars}>
          {sorted.map(([k, v]) => {
            // Budgets are for the current month; past months only show what was spent.
            const budget = ago === 0 ? budgets[k] : undefined;
            const left = budget === undefined ? null : budget - v;
            const note =
              budget === undefined || left === null
                ? null
                : left >= 0
                  ? t('home.budgetLeft', { amount: formatMoney(left, currency, lang), budget: formatMoney(budget, currency, lang) })
                  : t('home.budgetOver', { amount: formatMoney(-left, currency, lang) });
            return (
            <View key={k} style={styles.bar} accessible accessibilityLabel={[t(`cat.${k}`), formatMoney(v, currency, lang), note].filter(Boolean).join(', ')}>
              <View style={styles.barHead}>
                <Text variant="callout">{t(`cat.${k}`)}</Text>
                <Text variant="callout" numeric>
                  {formatMoney(v, currency, lang)}
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: c.field }]}>
                <View style={[styles.fill, { width: `${(v / max) * 100}%`, backgroundColor: CATEGORIES[k].color }]} />
              </View>
              {note && (
                <Text variant="footnote" color={left !== null && left < 0 ? 'danger' : 'textSecondary'}>
                  {note}
                </Text>
              )}
            </View>
            );
          })}
          {excluded && (
            <Text variant="caption" color="textSecondary">
              {t('insights.otherCurrencies')}
            </Text>
          )}
        </View>
      )}
    </Card>
  );
}

/** A product bought repeatedly, with cheaper offers near the user, compared per kg / l / piece (searched automatically). */
function RecurringRow({ item, last }: { item: RecurringItem; last: boolean }) {
  const { t, lang } = useT();
  const c = useColors();
  const offers = useOffers(item.item_key);
  const money = (m: number, cur = item.currency) => formatMoney(m, cur, lang);
  const ref = offers.data?.reference;
  const per = (m: number, base: string) => `${money(m)}/${t(`unit.${base as 'kg'}`)}`;
  const size = (amount: number, unit: string) => `${Number(amount.toFixed(3))} ${t(`unit.${unit as 'kg'}`)}`;
  const host = (url: string) => {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url;
    }
  };

  return (
    <View style={[styles.recurring, !last && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <SpringPressable
        onPress={() => router.push({ pathname: '/product', params: { name: item.item_key } })}
        accessibilityHint={t('product.history')}
        style={styles.product}
      >
        <Text variant="headline" style={[styles.cap, styles.flex]}>
          {item.item_key}
        </Text>
        <ChartLine size={20} color={c.accent} />
      </SpringPressable>
      <Text variant="footnote" color="textSecondary">
        {t('insights.bought', { n: item.purchases, price: money(item.last_unit_price_minor) })}
        {ref ? ` · ${size(ref.amount, ref.unit)} · ${per(ref.unit_price_minor, ref.base)}` : ''}
      </Text>
      {offers.isPending ? (
        <View style={styles.searching}>
          <ActivityIndicator size="small" color={c.textSecondary} />
          <Text variant="footnote" color="textSecondary">
            {t('insights.searching')}
          </Text>
        </View>
      ) : offers.isError ? (
        <Text variant="footnote" color="textSecondary" style={styles.note}>
          {t('insights.offersError')}
        </Text>
      ) : offers.data.offers.length === 0 ? (
        <Text variant="footnote" color="textSecondary" style={styles.note}>
          {t('insights.noOffers')}
        </Text>
      ) : (
        offers.data.offers.map((o) => (
          <SpringPressable
            key={`${o.store}-${o.location}-${o.price_minor}-${o.amount}`}
            onPress={() => void Linking.openURL(o.url)}
            accessibilityRole="link"
            accessibilityHint={host(o.url)}
            style={[styles.offer, { backgroundColor: c.field }]}
          >
            <View style={styles.flex}>
              <Text variant="callout" numberOfLines={1}>
                {o.store}
              </Text>
              <Text variant="footnote" color="textSecondary" numberOfLines={1}>
                {[o.location, `${size(o.amount, o.unit)} ${t('insights.for')} ${money(o.price_minor, o.currency)}`, o.same_product ? null : t('insights.similar')].filter(Boolean).join(' · ')}
              </Text>
              <Text variant="caption" color="accent" numberOfLines={1}>
                {t('insights.source', { site: host(o.url) })}
              </Text>
            </View>
            <View style={styles.price}>
              <Text variant="callout" numeric>
                {per(o.unit_price_minor, o.base)}
              </Text>
              {ref && (
                <Text variant="caption" color="savings">
                  {t('insights.savePer', { amount: per(ref.unit_price_minor - o.unit_price_minor, o.base) })}
                </Text>
              )}
            </View>
            <ExternalLink size={16} color={c.textSecondary} />
          </SpringPressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: space.lg },
  pad: { paddingVertical: space.md },
  product: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 32 },
  chartScroll: { marginTop: space.lg, marginBottom: space.sm },
  chart: { gap: STEP - BAR_WIDTH },
  column: { width: BAR_WIDTH, alignItems: 'center', gap: space.xs },
  year: { fontSize: 10, lineHeight: 12 },
  barArea: { height: CHART_HEIGHT, width: '100%', justifyContent: 'flex-end' },
  monthBar: { width: '100%', borderRadius: 8 },
  bold: { fontWeight: '700' },
  dot: { width: 4, height: 4, borderRadius: 2 },
  monthButton: { flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start', minHeight: 32 },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl, marginBottom: space.lg },
  yearButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.xl },
  cell: { width: '31.5%', aspectRatio: 1.35, borderRadius: radius.md, borderWidth: 2, padding: space.md, justifyContent: 'space-between' },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: space.lg, marginBottom: space.sm },
  swatch: { width: 18, height: 12, borderRadius: 3 },
  flex: { flex: 1, gap: 2 },
  cap: { textTransform: 'capitalize' },
  bars: { gap: space.md, paddingVertical: space.md },
  bar: { gap: 6 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  recurring: { paddingVertical: space.md, gap: 4 },
  searching: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  note: { marginTop: space.sm },
  offer: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, marginTop: space.sm },
  price: { alignItems: 'flex-end', gap: 2 },
});
