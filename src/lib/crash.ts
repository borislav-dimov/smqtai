import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { frames, scrub } from './scrub';
import { supabase } from './supabase';

let sent = 0;

/**
 * Saves a JavaScript error to the crash_reports table. Signed-in users only (the table refuses anyone else).
 * shortcut: native crashes show up only in Play Console / App Store Connect, and release stack traces are
 * minified; switch to Sentry if those stop being enough to find bugs.
 */
export async function reportCrash(error: unknown, fatal: boolean) {
  // A repeating error must not flood the table.
  if (__DEV__ || sent >= 5) return;
  sent++;
  const e = error as Partial<Error> | null;
  await supabase.from('crash_reports').insert({
    message: scrub(`${e?.name ?? 'Error'}: ${e?.message ?? String(error)}`),
    stack: frames(e?.stack),
    fatal,
    app_version: Constants.expoConfig?.version ?? '?',
    platform: `${Platform.OS} ${Platform.Version}`,
  });
}

/** Reports uncaught errors. A fatal one closes the app, so it waits up to 2 s for the report to leave first. */
export function watchCrashes() {
  if (__DEV__) return;
  const previous = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((e, fatal) => {
    const wait = new Promise<void>((done) => setTimeout(done, 2000));
    Promise.race([reportCrash(e, !!fatal).catch(() => {}), wait]).then(() => previous(e, fatal));
  });
}
