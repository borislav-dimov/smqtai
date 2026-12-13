import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Language = 'en' | 'bg';
export type ThemePref = 'system' | 'light' | 'dark';

type Prefs = {
  onboardingDone: boolean;
  language: Language;
  theme: ThemePref;
  /** Highest budget alert already shown; key is user and month. */
  budgetAlert: { key: string; level: 0 | 80 | 100 } | null;
  set: (p: Partial<Omit<Prefs, 'set'>>) => void;
};

const deviceLanguage: Language = getLocales()[0]?.languageCode === 'bg' ? 'bg' : 'en';

// Non-sensitive device preferences only; account data lives in Supabase.
export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      onboardingDone: false,
      language: deviceLanguage,
      theme: 'light',
      budgetAlert: null,
      set: (p) => set(p),
    }),
    {
      name: 'smqtai-prefs',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ set: _, ...rest }) => rest,
    },
  ),
);

export function usePrefsHydrated(): boolean {
  return useSyncExternalStore(usePrefs.persist.onFinishHydration, usePrefs.persist.hasHydrated);
}
