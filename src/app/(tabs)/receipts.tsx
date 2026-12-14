import { router } from 'expo-router';
import { ReceiptText, Search, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ItemRow } from '@/components/finance/ItemRow';
import { HoldToDelete } from '@/components/finance/HoldToDelete';
import { ReceiptRow } from '@/components/finance/ReceiptRow';
import { TAB_BAR_HEIGHT } from '@/components/navigation/GlassTabBar';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { CATEGORIES, isCategory, type CategoryKey } from '@/config/categories';
import { useRates } from '@/features/rates/api';
import { RECEIPTS_LIMIT, useCategories, useCategoryItems, useReceipts, useSearch } from '@/features/receipts/api';
import { groupByDate, monthOf, type Group } from '@/features/receipts/groups';
import { useAccount } from '@/features/settings/api';
import { useT } from '@/lib/i18n';
import { formatMoney, intlLocale, shortDate, sumInCurrency } from '@/lib/money';
import { space, type as typeScale, useColors } from '@/theme';
import type { CategoryItem, ReceiptRow as Receipt } from '@/types/db';

type Row = { kind: 'header'; id: string; label: string; total?: string } | { kind: 'receipt'; r: Receipt } | { kind: 'item'; i: CategoryItem };

export default function Receipts() {
  const { t, lang } = useT();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const receipts = useReceipts();
  const rates = useRates();
  const currency = useAccount().data?.settings?.currency ?? 'EUR';
  const categories = useCategories();
  const items = useCategoryItems(category);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  // Search once typing pauses, not on every letter.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const search = useSearch(query);
  const searching = text.trim().length >= 2;
  const q = searching ? search : category ? items : receipts;

  const receiptRows = (list: Receipt[] = []): Row[] => list.map((r) => ({ kind: 'receipt', r }));
  const itemRows = (list: CategoryItem[] = []): Row[] => list.map((i) => ({ kind: 'item', i }));
  const section = (id: string, label: string, list: Row[]): Row[] => (list.length ? [{ kind: 'header', id, label }, ...list] : []);
  // A month's total covers the whole month, including its receipts listed under Today and Yesterday.
  const heading = ({ id, rows: list }: Group<Receipt>) => {
    const day = id === 'today' || id === 'yesterday';
    const [y = 0, m = 1] = id.split('-').map(Number);
    const counted = (day ? list : (receipts.data ?? []).filter((r) => monthOf(new Date(r.purchased_at)) === id)).filter((r) => r.status === 'processed');
    const { total, excluded } = sumInCurrency(counted, currency, rates.data);
    // No total when it would be wrong: an unknown exchange rate, or the oldest month of a list cut off at its limit.
    const cut = receipts.data?.length === RECEIPTS_LIMIT && list.at(-1) === receipts.data.at(-1);
    return {
      id,
      label: day ? t(`receipts.${id}`) : new Intl.DateTimeFormat(intlLocale(lang), { month: 'long', year: y === new Date().getFullYear() ? undefined : 'numeric' }).format(new Date(y, m - 1, 1)),
      total: excluded || cut || !counted.length ? undefined : formatMoney(total, currency, lang),
    };
  };
  const rows = searching
    ? [...section('shops', t('receipts.foundShops'), receiptRows(search.data?.receipts)), ...section('items', t('receipts.foundItems'), itemRows(search.data?.items))]
    : category
      ? itemRows(items.data)
      : groupByDate(receipts.data ?? [], new Date()).flatMap((g): Row[] => [{ kind: 'header', ...heading(g) }, ...receiptRows(g.rows)]);
  const open = (id: string) => router.push({ pathname: '/receipt/[id]', params: { id } });

  return (
    <FlatList
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{
        paddingTop: insets.top + space.lg,
        paddingHorizontal: space.xl,
        paddingBottom: insets.bottom + TAB_BAR_HEIGHT + space.xxl,
        flexGrow: 1,
      }}
      data={rows}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      keyExtractor={(row) => (row.kind === 'receipt' ? row.r.id : row.kind === 'item' ? row.i.id : row.id)}
      renderItem={({ item: row, index }) => {
        const last = index === rows.length - 1 || rows[index + 1]?.kind === 'header';
        if (row.kind === 'header')
          return (
            <View style={styles.section} accessible accessibilityRole="header">
              <Text variant="headline" style={styles.sectionLabel}>
                {row.label}
              </Text>
              {row.total && (
                <Text variant="callout" color="textSecondary" numeric>
                  {row.total}
                </Text>
              )}
            </View>
          );
        if (row.kind === 'receipt')
          return (
            <HoldToDelete id={row.r.id}>
              <ReceiptRow receipt={row.r} last={last} />
            </HoldToDelete>
          );
        const rc = row.i.receipt;
        return (
          <SpringPressable pressedScale={0.985} onPress={() => open(rc.id)}>
            <ItemRow
              item={row.i}
              money={(m) => formatMoney(m, rc.currency, lang)}
              meta={[rc.merchant?.name, shortDate(rc.purchased_at, lang)].filter(Boolean).join(', ')}
              last={last}
            />
          </SpringPressable>
        );
      }}
      refreshControl={
        <RefreshControl refreshing={q.isRefetching} onRefresh={() => void Promise.all([q.refetch(), categories.refetch()])} tintColor={c.textSecondary} />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          <Text variant="title" accessibilityRole="header">
            {t('receipts.title')}
          </Text>
          <View style={[styles.search, { backgroundColor: c.field }]}>
            <Search size={20} color={c.textSecondary} />
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t('receipts.search')}
              placeholderTextColor={c.textSecondary}
              selectionColor={c.accent}
              accessibilityLabel={t('receipts.search')}
              returnKeyType="search"
              autoCorrect={false}
              maxFontSizeMultiplier={1.6}
              style={[typeScale.body, styles.input, { color: c.text }]}
            />
            {text !== '' && (
              <SpringPressable onPress={() => setText('')} accessibilityRole="button" accessibilityLabel={t('receipts.clearSearch')} style={styles.clear}>
                <X size={20} color={c.textSecondary} />
              </SpringPressable>
            )}
          </View>
          {!searching && !!categories.data?.length && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsWrap} contentContainerStyle={styles.chips} accessibilityRole="tablist">
              <Chip label={t('receipts.all')} selected={!category} onPress={() => setCategory(null)} />
              {categories.data.filter(isCategory).map((k) => (
                <Chip key={k} label={t(`cat.${k}`)} color={CATEGORIES[k].color} selected={category === k} onPress={() => setCategory(k)} />
              ))}
            </ScrollView>
          )}
        </View>
      }
      ListEmptyComponent={
        q.isPending ? (
          <ActivityIndicator color={c.textSecondary} style={{ marginTop: space.xxl }} />
        ) : (
          <View style={styles.empty}>
            {q.isError ? (
              <EmptyState icon={ReceiptText} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
            ) : searching ? (
              <EmptyState icon={Search} title={t('receipts.noResults')} body={t('receipts.noResultsBody')} />
            ) : category ? (
              <EmptyState icon={CATEGORIES[category].icon} title={t(`cat.${category}`)} body={t('receipts.itemsEmpty')} />
            ) : (
              <EmptyState icon={ReceiptText} title={t('receipts.empty.title')} body={t('receipts.empty.body')} />
            )}
          </View>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: space.md },
  chipsWrap: { marginHorizontal: -space.xl, marginTop: space.lg },
  chips: { paddingHorizontal: space.xl, gap: space.sm },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 50, borderRadius: 18, paddingLeft: space.lg, marginTop: space.lg },
  input: { flex: 1, height: 50, paddingVertical: 0 },
  clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  section: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.xs },
  sectionLabel: { textTransform: 'capitalize' },
  empty: { flex: 1, justifyContent: 'center' },
});
