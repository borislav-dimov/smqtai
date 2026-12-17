import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { ChartLine, Check, ShoppingBasket } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition, useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { usePrepareBasket } from '@/features/offers/api';
import { useProducts } from '@/features/receipts/api';
import { capital, type Product } from '@/features/receipts/products';
import { useChangeShopping, useShoppingList } from '@/features/shopping/api';
import { additionOf, type Change, type ShoppingItem } from '@/features/shopping/list';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { formatMoney, shortDate } from '@/lib/money';
import { radius, space, useColors } from '@/theme';

export default function Shopping() {
  const { t } = useT();
  const c = useColors();
  const q = useShoppingList();
  const products = useProducts().data ?? [];
  const change = useChangeShopping();
  // Matches what's left to buy in the background, so "Find the cheapest shop" opens fast.
  usePrepareBasket((q.data ?? []).filter((i) => !i.done).map((i) => i.name));
  const [text, setText] = useState('');

  const list = q.data ?? [];
  const typed = text.trim().toLowerCase();
  const waiting = new Set(list.filter((i) => !i.done).map((i) => i.name.toLowerCase()));
  // Matches while typing; otherwise what is bought again and again.
  const suggestions = products.filter((p) => !waiting.has(p.key) && (typed ? p.key.includes(typed) : p.times >= 2)).slice(0, 12);

  const run = (x: Change) => change.mutate(x, { onError: (e) => Alert.alert(t(errorKey(e))) });
  const add = (name: string) => {
    const x = additionOf(list, name, Crypto.randomUUID());
    if (x) run(x);
    setText('');
  };

  return (
    <ScreenContainer>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {t('shopping.title')}
      </Text>
      {q.isPending ? (
        <ActivityIndicator color={c.textSecondary} />
      ) : q.isError ? (
        <EmptyState icon={ShoppingBasket} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : (
        <>
          <TextField label={t('shopping.add')} value={text} onChangeText={setText} onSubmitEditing={() => add(text)} submitBehavior="submit" returnKeyType="done" maxLength={100} />
          {(typed !== '' || suggestions.length > 0) && (
            <View style={styles.suggest}>
              {typed === '' && (
                <Text variant="footnote" color="textSecondary">
                  {t('shopping.often')}
                </Text>
              )}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.bleed} contentContainerStyle={styles.chips}>
                {typed !== '' && <Chip label={`+ ${text.trim()}`} selected role="button" onPress={() => add(text)} />}
                {suggestions.map((p) => (
                  <Chip key={p.key} label={capital(p.key)} selected={false} role="button" onPress={() => add(capital(p.key))} />
                ))}
              </ScrollView>
            </View>
          )}
          {list.length === 0 ? (
            <EmptyState icon={ShoppingBasket} title={t('shopping.empty')} body={t('shopping.emptyBody')} />
          ) : (
            <View style={[styles.group, { backgroundColor: c.surface }]}>
              {[...list.filter((i) => !i.done), ...list.filter((i) => i.done)].map((i, n) => (
                <Row
                  key={i.id}
                  item={i}
                  product={products.find((p) => p.key === i.name.toLowerCase())}
                  last={n === list.length - 1}
                  onPress={() => {
                    Haptics.selectionAsync();
                    run({ type: 'tick', id: i.id, done: !i.done });
                  }}
                />
              ))}
            </View>
          )}
          {list.some((i) => !i.done) && <PrimaryButton title={t('shopping.cheapest')} onPress={() => router.push('/basket')} style={styles.clear} />}
          {list.some((i) => i.done) && <PrimaryButton title={t('shopping.clear')} variant="secondary" onPress={() => run({ type: 'clear' })} style={styles.clear} />}
        </>
      )}
    </ScreenContainer>
  );
}

function Row({ item, product, last, onPress }: { item: ShoppingItem; product?: Product; last: boolean; onPress: () => void }) {
  const { t, lang } = useT();
  const c = useColors();
  const paid = product?.last;
  const price = paid && [formatMoney(paid.unit_price_minor, paid.receipt.currency, lang), paid.receipt.merchant?.name, shortDate(paid.receipt.purchased_at, lang)].filter(Boolean).join(' · ');
  return (
    <Animated.View layout={LinearTransition.duration(220)} style={[styles.row, !last && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <SpringPressable
        pressedScale={0.985}
        onPress={onPress}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.done }}
        accessibilityLabel={price ? `${item.name}, ${price}` : item.name}
        style={styles.main}
      >
        <View style={[styles.box, { borderColor: item.done ? c.savings : c.textSecondary, backgroundColor: item.done ? c.savings : 'transparent' }]}>
          {item.done && <Check size={16} color={c.surface} strokeWidth={3} />}
        </View>
        <View style={styles.flex}>
          <CrossedName name={item.name} done={item.done} />
          {price && !item.done && (
            <Text variant="footnote" color="textSecondary" numberOfLines={1}>
              {price}
            </Text>
          )}
        </View>
      </SpringPressable>
      {product && (
        <SpringPressable
          onPress={() => router.push({ pathname: '/product', params: { name: product.key } })}
          accessibilityLabel={`${t('product.history')}, ${item.name}`}
          style={styles.chart}
        >
          <ChartLine size={20} color={c.accent} />
        </SpringPressable>
      )}
    </Animated.View>
  );
}

/** The name, with a line that sweeps across each of its lines of text once ticked. */
function CrossedName({ name, done }: { name: string; done: boolean }) {
  const c = useColors();
  const [lines, setLines] = useState<{ x: number; y: number; width: number; height: number }[]>([]);
  const sweep = useDerivedValue(() => withTiming(done ? 1 : 0, { duration: 260 }));
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: sweep.get() }] }));
  return (
    <View>
      <Text variant="callout" color={done ? 'textSecondary' : 'text'} onTextLayout={(e) => setLines(e.nativeEvent.lines)}>
        {name}
      </Text>
      {lines.map((l, i) => (
        <Animated.View key={i} pointerEvents="none" style={[styles.strike, { left: l.x, top: l.y + l.height / 2, width: l.width, backgroundColor: c.text }, line]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  title: { marginBottom: space.xl },
  suggest: { gap: space.sm, marginTop: space.lg },
  bleed: { marginHorizontal: -space.xl },
  chips: { paddingHorizontal: space.xl, gap: space.sm },
  group: { borderRadius: 22, overflow: 'hidden', marginTop: space.xl },
  row: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.sm, paddingLeft: space.lg, paddingRight: space.sm },
  box: { width: 26, height: 26, borderRadius: radius.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  strike: { position: 'absolute', height: 2, borderRadius: 1, transformOrigin: 'left' },
  chart: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  clear: { marginTop: space.xl },
});
