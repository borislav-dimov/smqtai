import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Copy, ReceiptText, TriangleAlert } from 'lucide-react-native';
import { useCallback, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Card } from '@/components/ui/Card';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { brand } from '@/config/brand';
import { isScanning, useDeleteReceipt, useKeepDuplicate, useReceipt, useReceiptPhoto, useRescan } from '@/features/receipts/api';
import { DetailsSheet, ItemSheet, TotalSheet } from '@/features/receipts/EditSheets';
import { PhotoViewer } from '@/features/receipts/PhotoViewer';
import { ScanningPhoto } from '@/features/receipts/ScanningPhoto';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { formatMoney, intlLocale } from '@/lib/money';
import { space, useColors } from '@/theme';
import type { ReceiptItem } from '@/types/db';

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useT();
  const c = useColors();
  const q = useReceipt(id);
  const rescan = useRescan();
  const del = useDeleteReceipt();
  const r = q.data;
  const [editing, setEditing] = useState<ReceiptItem | null>(null);
  const [editTotal, setEditTotal] = useState(false);
  const [editDetails, setEditDetails] = useState(false);
  const keep = useKeepDuplicate();
  const photo = useReceiptPhoto(id);
  const [viewing, setViewing] = useState(false);
  const scanned = r?.status === 'processed' || r?.status === 'duplicate';
  const scanning = !!r && (isScanning(r) || rescan.isPending);
  // A receipt that finishes while being watched first shows its tick, then the result.
  const [watched, setWatched] = useState(false);
  if (scanning && !watched) setWatched(true);
  const finishReading = useCallback(() => setWatched(false), []);
  const reading = scanning || (watched && scanned);
  const read = scanned && !reading;

  const openPhoto = async () => {
    if (!photo.data) return;
    if (!photo.data.pdf) return setViewing(true);
    // A PDF opens in the phone's own viewer, which needs a link rather than our local copy.
    const fresh = photo.data.uri.startsWith('http') ? photo.data : await refetchPhoto();
    if (fresh) Linking.openURL(fresh.uri).catch(() => Alert.alert(t('receipt.photoError')));
  };
  const refetchPhoto = async () => (await photo.refetch()).data;

  const confirmDelete = () =>
    Alert.alert(t('receipt.delete'), t('receipt.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('receipt.delete'),
        style: 'destructive',
        onPress: () => del.mutate(id, { onSuccess: () => router.back(), onError: (e) => Alert.alert(t(errorKey(e))) }),
      },
    ]);

  const money = (m: number) => formatMoney(m, r?.currency ?? 'EUR', lang);
  const title = r?.merchant?.name ?? t('receipt.title');
  const when = r ? new Intl.DateTimeFormat(intlLocale(lang), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(r.purchased_at)) : '';

  return (
    <ScreenContainer>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      {q.isPending ? (
        <ActivityIndicator color={c.textSecondary} style={{ marginTop: space.xxl }} />
      ) : q.isError ? (
        <EmptyState icon={ReceiptText} title={t('error.generic')} body={t('common.loadError')} action={{ title: t('common.retry'), onPress: () => q.refetch() }} />
      ) : !r ? (
        <EmptyState icon={ReceiptText} title={t('receipt.notFound')} body="" />
      ) : (
        <>
          {!read && (
            <>
              <Text variant="title" accessibilityRole="header">
                {title}
              </Text>
              <Text variant="callout" color="textSecondary" style={styles.date}>
                {when}
              </Text>
            </>
          )}

          {reading && (
            <View style={styles.status} accessibilityLiveRegion="polite">
              <ScanningPhoto photo={photo.data} done={!scanning} onDone={finishReading} />
              <Text variant="callout">{scanning ? t('receipt.pending') : t('common.done')}</Text>
            </View>
          )}

          {!scanning && (r.status === 'failed' || r.status === 'pending') && (
            <Card>
              <View style={styles.failed}>
                <TriangleAlert size={26} color={c.danger} />
                <Text variant="headline">{t('receipt.failed')}</Text>
                <Text variant="footnote" color="textSecondary">
                  {t('receipt.failedBody')}
                </Text>
                <PrimaryButton title={t('receipt.rescan')} variant="secondary" loading={rescan.isPending} onPress={() => rescan.mutate(id, { onError: (e) => Alert.alert(t(errorKey(e))) })} style={styles.full} />
              </View>
            </Card>
          )}

          {read && r.status === 'duplicate' && (
            <Card>
              <View style={styles.failed}>
                <Copy size={26} color={c.accent} />
                <Text variant="headline" style={styles.hint}>
                  {t('receipt.duplicate')}
                </Text>
                <Text variant="footnote" color="textSecondary" style={styles.hint}>
                  {t('receipt.duplicateBody')}
                </Text>
                <PrimaryButton title={t('receipt.keepBoth')} variant="secondary" loading={keep.isPending} onPress={() => keep.mutate(id, { onError: (e) => Alert.alert(t(errorKey(e))) })} style={styles.full} />
                <PrimaryButton title={t('receipt.deleteThis')} variant="destructive" loading={del.isPending} onPress={confirmDelete} style={styles.full} />
              </View>
            </Card>
          )}
          {read && (
            <Text variant="footnote" color="textSecondary" style={styles.hint}>
              {t('receipt.tapToFix')}
            </Text>
          )}
          {read && (
            <Animated.View entering={FadeIn.duration(300)}>
              <Paper>
                <SpringPressable onPress={() => setEditDetails(true)} pressedScale={0.98} accessibilityRole="button" accessibilityLabel={`${title}, ${when}`} accessibilityHint={t('receipt.editDetails')}>
                  <Mono style={[styles.center, styles.merchant]} numberOfLines={2}>
                    {title.toUpperCase()}
                  </Mono>
                  <Mono style={[styles.center, styles.muted]}>{when}</Mono>
                </SpringPressable>
                <Rule />
                {r.items.map((it) => {
                  const qty = Number(it.quantity);
                  return (
                    <SpringPressable
                      key={it.id}
                      onPress={() => setEditing(it)}
                      pressedScale={0.98}
                      style={styles.item}
                      accessibilityRole="button"
                      accessibilityLabel={`${it.name_original}, ${money(it.total_price_minor)}`}
                      accessibilityHint={t('receipt.editItem')}
                    >
                      <Mono numberOfLines={2}>{it.name_original}</Mono>
                      <View style={styles.row}>
                        <Mono style={styles.muted}>{qty !== 1 ? `  ${qty} × ${money(it.unit_price_minor)}` : ''}</Mono>
                        <Mono>{money(it.total_price_minor)}</Mono>
                      </View>
                    </SpringPressable>
                  );
                })}
                <Rule />
                {r.subtotal_minor !== null && <Line label={t('receipt.subtotal')} value={money(r.subtotal_minor)} />}
                {r.tax_minor !== null && <Line label={t('receipt.tax')} value={money(r.tax_minor)} />}
                {!!r.discount_minor && <Line label={t('receipt.discount')} value={`−${money(r.discount_minor)}`} />}
                <SpringPressable onPress={() => setEditTotal(true)} pressedScale={0.98} accessibilityRole="button" accessibilityHint={t('receipt.editTotal')}>
                  <Line label={t('receipt.total')} value={money(r.total_minor)} strong />
                </SpringPressable>
                <Rule />
                <Mono style={[styles.center, styles.muted]}>
                  {t('receipt.count', { n: r.items.length })} · #{r.id.slice(0, 8).toUpperCase()}
                </Mono>
                <Mono style={[styles.center, styles.brand]}>{brand.name}</Mono>
              </Paper>
            </Animated.View>
          )}

          {read && r.merchant && (
            <PrimaryButton title={t('receipt.shopPage', { shop: title })} variant="secondary" onPress={() => router.push({ pathname: '/shop', params: { name: title } })} style={styles.delete} />
          )}
          {!reading && photo.data && <PrimaryButton title={t(photo.data.pdf ? 'receipt.pdf' : 'receipt.photo')} variant="secondary" onPress={openPhoto} style={styles.delete} />}
          {photo.data && !photo.data.pdf && <PhotoViewer uri={photo.data.uri} visible={viewing} onClose={() => setViewing(false)} />}
          {r.status !== 'duplicate' && <PrimaryButton title={t('receipt.delete')} variant="destructive" loading={del.isPending} onPress={confirmDelete} style={styles.delete} />}
          <DetailsSheet receipt={r} visible={editDetails} onClose={() => setEditDetails(false)} />
          <ItemSheet receipt={r} item={editing} onClose={() => setEditing(null)} />
          <TotalSheet receipt={r} visible={editTotal} onClose={() => setEditTotal(false)} />
        </>
      )}
    </ScreenContainer>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Mono style={strong ? styles.total : styles.muted}>{label.toUpperCase()}</Mono>
      <Mono style={strong && styles.total}>{value}</Mono>
    </View>
  );
}

// Thermal-paper look: always white paper and dark ink, in light and dark mode alike.
const PAPER = '#FFFFFC';
const INK = '#1C1C1E';
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
const TOOTH = 12;

function Mono({ style, ...rest }: ComponentProps<typeof Text>) {
  return <Text variant="footnote" numeric style={[styles.mono, style]} {...rest} />;
}

function Rule() {
  return <View style={styles.rule} />;
}

/** Torn zigzag edge, drawn to the paper's measured width. */
function Edge({ width, flip }: { width: number; flip?: boolean }) {
  const n = Math.max(1, Math.round(width / TOOTH));
  const w = width / n;
  let d = `M0 ${flip ? 0 : TOOTH / 2}`;
  for (let i = 0; i < n; i++) d += ` L${i * w + w / 2} ${flip ? TOOTH / 2 : 0} L${(i + 1) * w} ${flip ? 0 : TOOTH / 2}`;
  d += flip ? ` L${width} 0 Z` : ` L${width} ${TOOTH / 2} L0 ${TOOTH / 2} Z`;
  return (
    <Svg width={width} height={TOOTH / 2}>
      <Path d={d} fill={PAPER} />
    </Svg>
  );
}

function Paper({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(0);
  return (
    <View style={styles.paperWrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && <Edge width={width} />}
      <View style={styles.paper}>{children}</View>
      {width > 0 && <Edge width={width} flip />}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { alignSelf: 'stretch', marginTop: space.sm },
  hint: { textAlign: 'center' },
  date: { marginTop: space.xs, marginBottom: space.xl },
  status: { alignItems: 'center', gap: space.lg, paddingVertical: space.lg },
  failed: { alignItems: 'center', gap: space.sm, paddingBottom: space.md },
  paperWrap: { marginTop: space.sm, marginBottom: space.lg, filter: [{ dropShadow: { offsetX: 0, offsetY: 6, standardDeviation: 12, color: 'rgba(17,19,24,0.12)' } }] },
  paper: { backgroundColor: PAPER, paddingHorizontal: space.xl, paddingVertical: space.lg },
  mono: { fontFamily: MONO, color: INK, letterSpacing: 0 },
  muted: { color: '#6E6E73' },
  center: { textAlign: 'center' },
  merchant: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  brand: { fontWeight: '700', marginTop: space.md, fontSize: 15 },
  rule: { borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#B8B8BD', marginVertical: space.md },
  item: { paddingVertical: 3 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: 2 },
  total: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: INK },
  delete: { marginTop: space.md },
});
