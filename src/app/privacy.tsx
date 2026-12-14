import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { brand } from '@/config/brand';
import { privacy, privacyUpdated } from '@/config/privacy';
import { useT } from '@/lib/i18n';
import { intlLocale } from '@/lib/money';
import { space, useColors } from '@/theme';

/** Also reachable signed out, so people can read it before creating an account. */
export default function Privacy() {
  const { t, lang } = useT();
  const c = useColors();
  const { intro, sections } = privacy[lang];
  const all = [...sections, { title: t('privacy.contact'), body: t('privacy.contactBody', { email: brand.contactEmail }) }];

  return (
    <ScreenContainer>
      <Stack.Screen options={{ headerShown: true, title: '', headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <Text variant="title" accessibilityRole="header">
        {t('privacy.title')}
      </Text>
      <Text variant="footnote" color="textSecondary" style={styles.date}>
        {t('privacy.updated', { date: new Intl.DateTimeFormat(intlLocale(lang), { dateStyle: 'long' }).format(new Date(`${privacyUpdated}T12:00`)) })}
      </Text>
      <Text>{intro}</Text>
      {all.map((s) => (
        <View key={s.title} style={styles.section}>
          <Text variant="headline" accessibilityRole="header">
            {s.title}
          </Text>
          <Text selectable>{s.body}</Text>
        </View>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  date: { marginTop: space.xs, marginBottom: space.xl },
  section: { marginTop: space.xl, gap: space.sm },
});
