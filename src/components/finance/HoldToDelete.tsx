import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import { useRef } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Text } from '@/components/ui/Text';
import { useDeleteReceipt } from '@/features/receipts/api';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { space, useColors } from '@/theme';
import type { ReceiptRow as Receipt } from '@/types/db';
import { ReceiptRow } from './ReceiptRow';

const HOLD_MS = 1200;

/** A receipt row. Holding it uncovers a delete button that must itself be held until it fills up; letting go early cancels, tapping the row closes it. */
export function HoldToDelete({ receipt, last }: { receipt: Receipt; last?: boolean }) {
  const { t } = useT();
  const c = useColors();
  const swipe = useRef<SwipeableMethods>(null);
  // A touched view that disappears before the finger lifts makes the phone lose the next tap, so the row waits for the lift.
  const lifted = useRef(Promise.resolve());
  const lift = useRef(() => {});
  const del = useDeleteReceipt(() => lifted.current);
  const fill = useSharedValue(0);
  const busy = del.isPending || del.isSuccess;

  const open = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    swipe.current?.openLeft();
  };
  const remove = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    del.mutate(receipt.id, {
      onError: (e) => {
        swipe.current?.close();
        fill.set(0);
        Alert.alert(t(errorKey(e)));
      },
    });
  };
  const hold = () => {
    lifted.current = new Promise((resolve) => {
      lift.current = resolve;
    });
    Haptics.selectionAsync();
    // The fill is the safety wait, so it runs in full even with "reduce motion" on.
    fill.set(withTiming(1, { duration: HOLD_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, (done) => {
      if (done) scheduleOnRN(remove);
    }));
  };
  const release = () => {
    lift.current();
    if (fill.get() < 1) fill.set(withTiming(0, { duration: 180 }));
  };

  const level = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));

  return (
    <ReanimatedSwipeable
      ref={swipe}
      // Opens by holding the row, never by swiping.
      enabled={false}
      // Rows are see-through, so without this the button would show behind a closed one.
      childrenContainerStyle={{ backgroundColor: c.background }}
      renderLeftActions={() => (
        // Screen readers use the delete button on the receipt itself; holding isn't practical there.
        <View style={styles.side} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Pressable
            onPressIn={hold}
            onPressOut={release}
            disabled={busy}
            style={[styles.button, { borderColor: c.danger }]}
          >
            <Animated.View pointerEvents="none" style={[styles.fill, { backgroundColor: c.danger }, level]} />
            {/* Swapped for the spinner mid-hold, so the finger must land on the button itself. */}
            <View pointerEvents="none" style={styles.label}>
              {busy ? (
                <ActivityIndicator color={c.text} />
              ) : (
                <>
                  <Trash2 size={20} color={c.text} strokeWidth={2} />
                  <Text variant="caption" maxFontSizeMultiplier={1.2} numberOfLines={1}>
                    {t('receipts.hold')}
                  </Text>
                </>
              )}
            </View>
          </Pressable>
        </View>
      )}
    >
      <ReceiptRow receipt={receipt} last={last} onLongPress={open} />
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  side: { width: 124, paddingRight: space.lg, paddingVertical: space.sm },
  button: { flex: 1, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  label: { alignItems: 'center', gap: 2 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
});
