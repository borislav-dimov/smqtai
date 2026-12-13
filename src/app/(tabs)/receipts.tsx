import { router } from 'expo-router';
import { ReceiptText, Search, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ItemRow } from '@/components/finance/ItemRow';
import { ReceiptRow } from '@/components/finance/ReceiptRow';
import { TAB_BAR_HEIGHT } from '@/components/navigation/GlassTabBar';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { CATEGORIES, isCategory, type CategoryKey } from '@/config/categories';
import { useCategories, useCategoryItems, useReceipts, useSearch } from '@/features/receipts/api';
import { useT } from '@/lib/i18n';
import { formatMoney, shortDate } from '@/lib/money';
import { space, type as typeScale, useColors } from '@/theme';
import type { CategoryItem, ReceiptRow as Receipt } from '@/types/db';

type Row = { kind: 'header'; id: string; label: string } | { kind: 'receipt'; r: Receipt } | { kind: 'item'; i: CategoryItem };

export default function Receipts() {
  const { t, lang } = useT();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const receipts = useReceipts();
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
  const rows = searching
    ? [...section('shops', t('receipts.foundShops'), receiptRows(search.data?.receipts)), ...section('items', t('receipts.foundItems'), itemRows(search.data?.items))]
    : category
      ? itemRows(items.data)
      : receiptRows(receipts.data);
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
            <Text variant="headline" accessibilityRole="header" style={styles.section}>
              {row.label}
            </Text>
          );
        if (row.kind === 'receipt')
          return <ReceiptRow receipt={row.r} last={last} />;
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
  section: { marginTop: space.lg, marginBottom: space.xs },
  empty: { flex: 1, justifyContent: 'center' },
});
