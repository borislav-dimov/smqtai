import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ChartPie, Coins, Globe, Palette, Repeat, ShieldCheck, Wallet } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { TAB_BAR_HEIGHT } from '@/components/navigation/GlassTabBar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ListRow } from '@/components/ui/ListRow';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { SelectSheet } from '@/components/ui/SelectSheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { brand } from '@/config/brand';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRates } from '@/features/rates/api';
import { useAccount, useUpdateAccount } from '@/features/settings/api';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { convert, CURRENCIES, formatMoney, minorToInput, parseAmount, type Currency } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import { usePrefs, type Language, type ThemePref } from '@/stores/prefs';
import { space, useColors } from '@/theme';

type Sheet = 'theme' | 'language' | 'currency' | 'budget' | null;

export default function Profile() {
  const { t, lang } = useT();
  const c = useColors();
  const { session } = useAuth();
  const account = useAccount();
  const update = useUpdateAccount();
  const theme = usePrefs((s) => s.theme);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [budgetText, setBudgetText] = useState('');
  const [budgetError, setBudgetError] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const settings = account.data?.settings;
  const currency = settings?.currency ?? 'EUR';
  const budget = settings?.monthly_budget_minor ?? null;
  const fail = (e: unknown) => Alert.alert(t(errorKey(e)));

  const setTheme = (v: ThemePref) => {
    usePrefs.getState().set({ theme: v });
    update.mutate({ settings: { theme: v } }, { onError: fail });
  };
  const setLanguage = (v: Language) => {
    usePrefs.getState().set({ language: v });
    update.mutate({ settings: { language: v } }, { onError: fail });
  };

  const rates = useRates();
  // The budget is stored in the main currency, so it moves with it: converted when a rate is known,
  // otherwise cleared and the user is asked for a new amount.
  const setCurrency = (v: Currency) => {
    if (v === currency) return;
    const converted = budget === null ? null : convert(budget, currency, v, rates.data);
    update.mutate(
      { settings: { currency: v, monthly_budget_minor: converted } },
      {
        onError: fail,
        onSuccess: () => {
          if (budget === null) return;
          if (converted !== null) return Alert.alert(t('profile.budgetConverted', { amount: formatMoney(converted, v, lang) }));
          setBudgetText('');
          setSheet('budget');
          Alert.alert(t('profile.budgetReenter', { currency: v }));
        },
      },
    );
  };

  const saveBudget = () => {
    const minor = budgetText.trim() ? parseAmount(budgetText) : null;
    if (budgetText.trim() && minor === null) return setBudgetError(true);
    update.mutate({ settings: { monthly_budget_minor: minor } }, { onSuccess: () => setSheet(null), onError: fail });
  };

  const confirmDelete = () =>
    Alert.alert(t('profile.delete.confirmTitle'), t('profile.delete.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.delete.confirm'),
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
          setDeleting(false);
          if (error) return fail(error);
          await supabase.auth.signOut({ scope: 'local' });
        },
      },
    ]);

  const name = account.data?.profile?.display_name;
  const email = session?.user.email ?? '';
  const initials = (name ?? email).trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <ScreenContainer bottomInset={TAB_BAR_HEIGHT + space.lg}>
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {t('profile.title')}
      </Text>

      <View style={[styles.group, styles.header, { backgroundColor: c.surface }]} accessible accessibilityLabel={[name, email].filter(Boolean).join(', ')}>
        <View style={[styles.avatar, { backgroundColor: c.accent }]}>
          <Text variant="headline" style={{ color: c.onAccent }}>
            {initials}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="headline" numberOfLines={1}>
            {name ?? email}
          </Text>
          {name && (
            <Text variant="footnote" color="textSecondary" numberOfLines={1}>
              {email}
            </Text>
          )}
        </View>
      </View>

      <Section title={t('profile.preferences')}>
        <ListRow icon={Palette} iconColor="#5E5CE6" label={t('profile.appearance')} value={t(`profile.theme.${theme}`)} onPress={() => setSheet('theme')} />
        <ListRow icon={Globe} iconColor="#0A84FF" label={t('setup.language')} value={t(`lang.${lang}`)} onPress={() => setSheet('language')} />
        <ListRow icon={Coins} iconColor="#30B158" label={t('setup.currency')} value={currency} onPress={() => setSheet('currency')} />
        <ListRow
          icon={Wallet}
          iconColor="#FF9500"
          label={t('setup.budget')}
          value={budget === null ? t('profile.budgetNone') : formatMoney(budget, currency, lang)}
          onPress={() => {
            setBudgetText(budget === null ? '' : minorToInput(budget));
            setBudgetError(false);
            setSheet('budget');
          }}
        />
        <ListRow icon={ChartPie} iconColor="#BF5AF2" label={t('budgets.title')} onPress={() => router.push('/budgets')} />
        <ListRow icon={Repeat} iconColor="#0FA3B1" label={t('repeating.title')} onPress={() => router.push('/repeating')} last />
      </Section>

      <Section>
        <ListRow icon={ShieldCheck} iconColor="#30B158" label={t('privacy.title')} onPress={() => router.push('/privacy')} last />
      </Section>

      <Section>
        <ListRow label={t('profile.signOut')} destructive onPress={() => supabase.auth.signOut()} last />
      </Section>

      <Section>
        <ListRow label={t('profile.delete')} destructive busy={deleting} onPress={confirmDelete} last />
      </Section>

      <Text variant="footnote" color="textSecondary" style={styles.version}>
        {brand.name} {Constants.expoConfig?.version}
      </Text>

      <SelectSheet<ThemePref>
        visible={sheet === 'theme'}
        title={t('profile.appearance')}
        value={theme}
        options={(['system', 'light', 'dark'] as const).map((v) => ({ value: v, label: t(`profile.theme.${v}`) }))}
        onSelect={setTheme}
        onClose={() => setSheet(null)}
      />
      <SelectSheet<Language>
        visible={sheet === 'language'}
        title={t('setup.language')}
        value={lang}
        options={[
          { value: 'bg', label: t('lang.bg') },
          { value: 'en', label: t('lang.en') },
        ]}
        onSelect={setLanguage}
        onClose={() => setSheet(null)}
      />
      <SelectSheet<Currency>
        visible={sheet === 'currency'}
        title={t('setup.currency')}
        value={currency as Currency}
        options={CURRENCIES.map((x) => ({ value: x, label: x }))}
        onSelect={setCurrency}
        onClose={() => setSheet(null)}
      />
      <BottomSheet visible={sheet === 'budget'} title={`${t('setup.budget')} (${currency})`} onClose={() => setSheet(null)}>
        <View style={styles.sheetBody}>
          <TextField
            label={t('setup.budget')}
            value={budgetText}
            onChangeText={(v) => (setBudgetText(v), setBudgetError(false))}
            keyboardType="decimal-pad"
            hint={t('setup.budgetHint')}
            error={budgetError ? t('validation.amount') : undefined}
            autoFocus
          />
          <PrimaryButton title={t('common.save')} onPress={saveBudget} loading={update.isPending} />
        </View>
      </BottomSheet>
    </ScreenContainer>
  );
}

/** iOS inset-grouped section with an optional small header. */
function Section({ title, children }: { title?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.section}>
      {title && (
        <Text variant="footnote" color="textSecondary" style={styles.sectionTitle}>
          {title}
        </Text>
      )}
      <View style={[styles.group, { backgroundColor: c.surface }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  title: { marginBottom: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: space.xl + 4 },
  sectionTitle: { marginLeft: space.lg, marginBottom: space.sm, textTransform: 'uppercase' },
  group: { borderRadius: 22, overflow: 'hidden' },
  version: { textAlign: 'center', marginTop: space.xl },
  sheetBody: { paddingHorizontal: space.xl, gap: space.lg, paddingTop: space.sm },
});
