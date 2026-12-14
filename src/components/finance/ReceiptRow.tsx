import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { useT } from '@/lib/i18n';
import { formatMoney, shortDate } from '@/lib/money';
import { space, useColors } from '@/theme';
import type { ReceiptRow as Row } from '@/types/db';
import { ShopBadge } from './ShopBadge';

/** Shows the receipt in its original currency; historical values are never converted here. */
export function ReceiptRow({ receipt, last, onLongPress }: { receipt: Row; last?: boolean; onLongPress?: () => void }) {
  const c = useColors();
  const { t, lang } = useT();
  const date = shortDate(receipt.purchased_at, lang);
  const status = receipt.status === 'processed' ? null : t(`receipts.status.${receipt.status}`);
  const merchant = receipt.merchant?.name ?? t('receipts.unknownMerchant');
  const amount = receipt.status === 'processed' || receipt.status === 'duplicate' ? formatMoney(receipt.total_minor, receipt.currency, lang) : '—';
  const open = () => router.push({ pathname: '/receipt/[id]', params: { id: receipt.id } });

  return (
    <SpringPressable
      pressedScale={0.985}
      onPress={open}
      onLongPress={onLongPress}
      accessibilityLabel={`${merchant}, ${date}, ${amount}${status ? `, ${status}` : ''}`}
      style={[styles.row, !last && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth }]}
    >
      {/* Screen readers reach the shop from the receipt itself. */}
      <Pressable onPress={receipt.merchant ? () => router.push({ pathname: '/shop', params: { name: merchant } }) : open} onLongPress={onLongPress} accessible={false} hitSlop={8}>
        <ShopBadge name={merchant} />
      </Pressable>
      <View style={styles.left}>
        <Text variant="callout" numberOfLines={1}>
          {merchant}
        </Text>
        <Text variant="footnote" color={receipt.status === 'failed' || receipt.status === 'duplicate' ? 'danger' : 'textSecondary'}>
          {status ? `${date} · ${status}` : date}
        </Text>
      </View>
      <Text variant="callout" numeric>
        {amount}
      </Text>
    </SpringPressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.md },
  left: { flex: 1, gap: 2 },
});
