import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { ScanLine } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { TAB_BAR_HEIGHT } from '@/components/navigation/GlassTabBar';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { useScanReceipt } from '@/features/receipts/api';
import { ReceiptCamera } from '@/features/receipts/ReceiptCamera';
import { ScanningPhoto } from '@/features/receipts/ScanningPhoto';
import { useSharedFile } from '@/features/receipts/useSharedFile';
import { useAccount } from '@/features/settings/api';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { space, useColors } from '@/theme';

const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };

export default function Scan() {
  const { t } = useT();
  const c = useColors();
  const account = useAccount();
  const scan = useScanReceipt();
  const [camera, setCamera] = useState(false);

  // One id per photo: "Try again" after a dropped connection resumes the same receipt instead of making a second one.
  const run = (uri: string, id = Crypto.randomUUID()) =>
    scan.mutate(
      { id, uri, currency: account.data?.settings?.currency ?? 'EUR' },
      { onSuccess: (id) => router.push({ pathname: '/receipt/[id]', params: { id } }), onError: (e) =>
          Alert.alert(t(errorKey(e)), undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('common.retry'), onPress: () => run(uri, id) },
          ]),
      },
    );

  useSharedFile(run, () => Alert.alert(t('error.badFile')));

  const takePhoto = async () => {
    let perm = await ImagePicker.getCameraPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted)
      return Alert.alert(t('perm.cameraDenied'), t('perm.cameraDeniedBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('perm.openSettings'), onPress: () => void Linking.openSettings() },
      ]);
    setCamera(true);
  };

  return (
    <ScreenContainer scroll={false} contentStyle={{ paddingBottom: TAB_BAR_HEIGHT + space.xxl }}>
      <Text variant="title" accessibilityRole="header">
        {t('scan.title')}
      </Text>
      <View style={styles.center}>
        {scan.isPending ? (
          <ScanningPhoto photo={{ uri: scan.variables.uri, pdf: scan.variables.uri.endsWith('.pdf') }} />
        ) : (
          <View style={[styles.mark, { backgroundColor: c.lensRest }]}>
            <ScanLine size={44} color={c.accent} strokeWidth={1.6} />
          </View>
        )}
        <Text variant="headline" style={styles.text} accessibilityLiveRegion="polite">
          {scan.isPending ? t('scan.reading') : t('scan.title')}
        </Text>
        <Text variant="callout" color="textSecondary" style={styles.text}>
          {scan.isPending ? t('scan.readingBody') : t('scan.body')}
        </Text>
      </View>
      {/* Leaves the photo room on small screens while it uploads. */}
      {!scan.isPending && (
        <View style={styles.buttons}>
          <PrimaryButton title={t('scan.camera')} onPress={takePhoto} />
          <PrimaryButton
            title={t('scan.library')}
            variant="secondary"
            onPress={async () => {
              const picked = await ImagePicker.launchImageLibraryAsync(OPTIONS);
              if (!picked.canceled && picked.assets[0]) run(picked.assets[0].uri);
            }}
          />
          <PrimaryButton title={t('expense.add')} variant="plain" onPress={() => router.push('/expense')} />
        </View>
      )}
      <ReceiptCamera
        visible={camera}
        onClose={() => setCamera(false)}
        onPhoto={(uri) => {
          setCamera(false);
          run(uri);
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, paddingHorizontal: space.lg },
  mark: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
  text: { textAlign: 'center', maxWidth: 320 },
  buttons: { gap: space.md },
});
