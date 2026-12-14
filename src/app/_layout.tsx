import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CloudOff, TriangleAlert } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/ui/EmptyState';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { useAccount } from '@/features/settings/api';
import { FeatureSplash } from '@/features/splash/FeatureSplash';
import { reportCrash, watchCrashes } from '@/lib/crash';
import { errorKey } from '@/lib/errors';
import { useT } from '@/lib/i18n';
import { usePrefsHydrated } from '@/stores/prefs';
import { palettes, useColors, useScheme } from '@/theme';

SplashScreen.preventAutoHideAsync();
watchCrashes();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <RootNavigator />
          </AuthProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Replaces a crashed screen with a way back, and reports the error. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useT();
  const c = useColors();
  useEffect(() => {
    SplashScreen.hideAsync();
    reportCrash(error, false).catch(() => {});
  }, [error]);
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.background }}>
      <EmptyState icon={TriangleAlert} title={t('crash.title')} body={t('crash.body')} action={{ title: t('common.retry'), onPress: retry }} />
    </View>
  );
}

function RootNavigator() {
  const { session, ready } = useAuth();
  const hydrated = usePrefsHydrated();
  const account = useAccount();
  const { t } = useT();
  const scheme = useScheme();
  const c = palettes[scheme];
  const signedIn = !!session;
  const setupDone = !!account.data?.settings?.setup_completed;
  const loading = !ready || !hydrated || (signedIn && account.isPending);
  const [splash, setSplash] = useState(true);
  const endSplash = useCallback(() => setSplash(false), []);

  // Dev-only diagnostics: error code/message only, no user data.
  useEffect(() => {
    const e = account.error as { code?: string; message?: string } | null;
    if (__DEV__ && e) console.warn('Account load failed:', e.code, e.message);
  }, [account.error]);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: c.background, card: c.surface, text: c.text, border: c.border, primary: c.accent } };

  const navigator = (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {signedIn && account.isError ? (
        <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.background }}>
          <EmptyState
            icon={CloudOff}
            title={t(errorKey(account.error))}
            body={t('common.loadError')}
            action={{ title: t('common.retry'), onPress: () => account.refetch() }}
          />
        </View>
      ) : (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(onboarding)" options={{ animation: 'fade' }} />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && !setupDone}>
            <Stack.Screen name="(setup)" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && setupDone}>
            <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
            <Stack.Screen name="receipt/[id]" />
            <Stack.Screen name="expense" />
            <Stack.Screen name="assistant" />
            <Stack.Screen name="repeating" />
            <Stack.Screen name="budgets" />
            <Stack.Screen name="recap/[month]" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="reset-password" options={{ presentation: 'modal' }} />
          </Stack.Protected>
          <Stack.Screen name="privacy" />
          <Stack.Screen name="auth-callback" options={{ animation: 'fade' }} />
        </Stack>
      )}
    </ThemeProvider>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {/* Screens wait for the splash, so their popups can't open on top of it. */}
      {!loading && !splash && navigator}
      {/* The native splash stays up until the saved language and launch count are known. */}
      {splash && hydrated && <FeatureSplash ready={!loading} onDone={endSplash} />}
    </View>
  );
}
