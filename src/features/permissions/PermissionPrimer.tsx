import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Bell, Camera, MapPin, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Text } from '@/components/ui/Text';
import { useCategoryBudgets } from '@/features/budget/api';
import { requestBudgetNotifications } from '@/features/budget/BudgetAlerts';
import { useAccount } from '@/features/settings/api';
import { useT, type TKey } from '@/lib/i18n';
import { space, useColors } from '@/theme';

type Need = { camera: boolean; location: boolean; notify: boolean };

/**
 * Explains camera, location and (with a budget set) notifications before the system asks. Shown only
 * while a permission is still undecided; its single button always leads to the system prompts (App
 * Review rejects primers that let people skip the real prompt with a "Don't allow" button).
 */
export function PermissionPrimer() {
  const { t, lang } = useT();
  const account = useAccount();
  const categoryBudgets = useCategoryBudgets().q.data;
  const hasBudget = !!account.data?.settings?.monthly_budget_minor || !!categoryBudgets?.length;
  const [need, setNeed] = useState<Need | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Waits for a sheet that just saved the budget to close: iOS can't open one modal over another that is closing.
    const timer = setTimeout(async () => {
      const [cam, loc, note] = await Promise.all([
        ImagePicker.getCameraPermissionsAsync(),
        Location.getForegroundPermissionsAsync(),
        hasBudget ? Notifications.getPermissionsAsync() : null,
      ]);
      const n = { camera: cam.status === 'undetermined', location: loc.status === 'undetermined', notify: note?.status === 'undetermined' };
      if (!n.camera && !n.location && !n.notify) return;
      setNeed(n);
      setVisible(true);
    }, 800);
    return () => clearTimeout(timer);
  }, [hasBudget]);

  const allow = async () => {
    setBusy(true);
    try {
      if (need?.camera) await ImagePicker.requestCameraPermissionsAsync();
      if (need?.location) await Location.requestForegroundPermissionsAsync();
      if (need?.notify) await requestBudgetNotifications(lang);
    } finally {
      setBusy(false);
      setVisible(false);
    }
  };

  return (
    <BottomSheet visible={visible} title={t('perm.title')} onClose={() => setVisible(false)}>
      <View style={styles.body}>
        <Text variant="callout" color="textSecondary">
          {t('perm.body')}
        </Text>
        {need?.camera && <Reason icon={Camera} title="perm.camera.title" body="perm.camera.body" />}
        {need?.location && <Reason icon={MapPin} title="perm.location.title" body="perm.location.body" />}
        {need?.notify && <Reason icon={Bell} title="perm.notify.title" body="perm.notify.body" />}
        <Text variant="footnote" color="textSecondary">
          {t('perm.footer')}
        </Text>
        <PrimaryButton title={t('common.continue')} onPress={allow} loading={busy} />
      </View>
    </BottomSheet>
  );
}

function Reason({ icon: Icon, title, body }: { icon: LucideIcon; title: TKey; body: TKey }) {
  const { t } = useT();
  const c = useColors();
  return (
    <View style={styles.reason}>
      <View style={[styles.tile, { backgroundColor: c.lensRest }]}>
        <Icon size={22} color={c.accent} strokeWidth={1.9} />
      </View>
      <View style={styles.flex}>
        <Text variant="headline">{t(title)}</Text>
        <Text variant="footnote" color="textSecondary">
          {t(body)}
        </Text>
      </View>
    </View>
  );
}

/** Rough position (about 1 km) for nearby offers, or null without permission. Never stored. */
export async function approxLocation(): Promise<{ lat: number; lng: number } | null> {
  const { granted } = await Location.getForegroundPermissionsAsync();
  if (!granted) return null;
  const pos =
    (await Location.getLastKnownPositionAsync({ maxAge: 30 * 60_000 })) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }).catch(() => null));
  if (!pos) return null;
  const round = (n: number) => Math.round(n * 100) / 100;
  return { lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) };
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.xl, paddingTop: space.sm, gap: space.lg },
  reason: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  tile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
});
