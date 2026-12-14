import * as Linking from 'expo-linking';
import { Link, router } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { TextField, type TextFieldRef } from '@/components/ui/TextField';
import { signUpSchema } from '@/features/auth/schemas';
import { useForm } from '@/features/auth/useForm';
import { errorKey } from '@/lib/errors';
import { useT, type TKey } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { formStyles as styles } from '@/features/auth/formStyles';

export default function SignUp() {
  const { t, lang } = useT();
  const form = useForm(signUpSchema, { email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TKey | null>(null);
  const passwordRef = useRef<TextFieldRef>(null);

  const submit = async () => {
    const data = form.submit();
    if (!data || busy) return;
    setBusy(true);
    setError(null);
    const { data: res, error: e } = await supabase.auth.signUp({
      ...data,
      options: { emailRedirectTo: Linking.createURL('auth-callback'), data: { language: lang } },
    });
    setBusy(false);
    if (e) return setError(errorKey(e));
    // No session means email confirmation is required (also returned for existing emails, by design).
    if (!res.session) router.replace({ pathname: '/verify-email', params: { email: data.email } });
  };

  return (
    <ScreenContainer contentStyle={styles.content} footer={<PrimaryButton title={t('auth.signUp')} onPress={submit} loading={busy} />}>
      <Text variant="title" accessibilityRole="header">
        {t('auth.signUp.title')}
      </Text>
      <View style={styles.fields}>
        <TextField
          label={t('auth.email')}
          value={form.values.email}
          onChangeText={form.set('email')}
          error={form.errors.email && t(form.errors.email)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          ref={passwordRef}
          label={t('auth.password')}
          value={form.values.password}
          onChangeText={form.set('password')}
          error={form.errors.password && t(form.errors.password)}
          hint={t('validation.passwordLength')}
          password
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {error && (
          <Text variant="footnote" color="danger" accessibilityRole="alert">
            {t(error)}
          </Text>
        )}
      </View>
      <View style={styles.switch}>
        <Text variant="footnote" color="textSecondary">
          {t('privacy.signUp')}{' '}
        </Text>
        <Link href="/privacy">
          <Text variant="footnote" color="accent">
            {t('privacy.title')}
          </Text>
        </Link>
      </View>
      <View style={styles.switch}>
        <Text variant="footnote" color="textSecondary">
          {t('auth.hasAccount')}{' '}
        </Text>
        <Link href="/sign-in" replace>
          <Text variant="footnote" color="accent">
            {t('auth.signIn')}
          </Text>
        </Link>
      </View>
    </ScreenContainer>
  );
}
