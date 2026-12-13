# смятай.

Receipt and spending app for iOS and Android (Expo SDK 58, React Native 0.88, Expo Router, Supabase).

This milestone covers: onboarding, Supabase email auth, account setup, EN/BG localisation, light/dark themes, the Liquid Glass component set, the floating tab bar, the Home dashboard, Profile/preferences, the database schema with RLS, and private receipt storage.
Scanning, OCR, AI and analytics are **not** built yet. The Scan and Insights tabs say so on screen.

## Requirements

- Node 22.18+ (`app.config.ts` imports `src/config/brand.ts` directly, which needs Node's TypeScript support)
- A Supabase project
- Android Studio (emulator/SDK) or Xcode for local native builds. Expo Go will **not** work, because the app uses native modules (blur, secure store, reanimated 4) beyond what Expo Go ships, so use a development build.

## Setup

```bash
npm install
cp .env.example .env    # then fill in the two EXPO_PUBLIC_ values
```

`.env` holds only the public project URL and the **publishable** key. Never put the service-role key, `GEMINI_API_KEY` or database credentials in the app or in any `EXPO_PUBLIC_` variable.

### Supabase

1. Apply the schema: `supabase link --project-ref <ref>` then `supabase db push`
   (or run every file in `supabase/migrations/` in the SQL editor, in filename order).
   This creates the tables, RLS policies, the new-user trigger and the private `receipts` storage bucket.
2. Deploy the functions and set the Gemini key (server-side only, never in `.env`):
   ```bash
   supabase secrets set GEMINI_API_KEY=your-key        # optional: GEMINI_MODEL (default gemini-3.8-flash)
   supabase functions deploy delete-account scan-receipt find-offers monthly-recap assistant
   ```
   `scan-receipt` reads uploaded receipt photos; `find-offers` uses Google Search grounding to look for cheaper prices on products bought on 3+ receipts in 90 days (cached 7 days per product); `monthly-recap` writes a short summary of a finished month from percentages and product names, never amounts (stored per month); `assistant` answers questions in the chat from the last 12 months of purchases, amounts included, and Google Search (nothing is stored).
   It reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the Edge runtime. They are never in the app.
3. Auth → URL configuration: add these redirect URLs:
   - `smqtai://auth-callback`
   - `exp+smqtai://**` and `exp://**` (dev builds)
4. Auth → Email: keep "Confirm email" on. Confirmation and reset links open `smqtai://auth-callback` (PKCE), which signs the user in. Open them on the device that started the flow.

`supabase/config.toml` holds the same auth settings for `supabase start` (local stack).

## Run

```bash
npx expo run:android      # or: npx expo run:ios (macOS)
npx expo start            # later runs, once the dev build is installed
```

## Checks

```bash
npm run typecheck   # tsc --noEmit (strict)
npm run lint        # expo lint
npm test            # money/currency unit tests (node:test)
npm run test:db     # applies the migration in PGlite and checks RLS/constraints across two users
npx expo-doctor
```

## Android APK

Cloud build (no local SDK needed):

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview   # installable .apk
npx eas-cli@latest build -p android --profile production   # .aab for Play Store
```

Set `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as EAS environment variables (`eas env:create`) so cloud builds get them.

Local build: `npx expo prebuild -p android`, then `cd android && ./gradlew assembleRelease`. The output is `android/app/build/outputs/apk/release/app-release.apk` and it is signed with the debug key, so configure a release keystore before you distribute it.

## App icon

The receipt-scanner artwork was not in the workspace when this was built, so `assets/icon.png` is still Expo's default. To install the real icon:

1. Save the original 1024×1024 PNG as `assets/icon.png`. It must be square and is not modified.
2. Run `python scripts/gen-icons.py` (needs Pillow). It writes the Android adaptive foreground (art scaled into the 66% safe zone, so circular and round launcher masks never crop it), the splash image and the favicon, and prints the corner colour.
3. Put that colour in `brand.iconBackground` (`src/config/brand.ts`).
4. Rebuild the native app. Launcher icons are baked in at build time, so run `npx expo prebuild --clean` first.

`app.config.ts` wires up the iOS icon, the Android legacy, adaptive and round icons (prebuild generates `ic_launcher_round`), and the light/dark splash.

## Structure

```
src/app/            routes (Expo Router): (onboarding) (auth) (setup) (tabs), auth-callback, reset-password
src/components/     ui/ (GlassSurface, SpringPressable, AnimatedAmount, PrimaryButton, TextField,
                    ScreenContainer, EmptyState, BottomSheet, SelectSheet, ListRow, Text),
                    navigation/GlassTabBar, finance/ReceiptRow
src/config/         brand.ts (name, tagline, scheme: rename the app here), countries.ts
src/features/       auth (provider, zod schemas, form hook), settings + receipts (TanStack Query hooks), onboarding art
src/lib/            supabase client (chunked SecureStore session), i18n, money, error mapping
src/locales/        en.ts, bg.ts (bg is type-checked against en, so a missing key fails tsc)
src/stores/prefs.ts Zustand + AsyncStorage: onboarding flag, language, theme (non-sensitive only)
src/theme/          colour tokens, type scale, spacing
supabase/           migrations, functions (delete-account, scan-receipt, find-offers, monthly-recap, assistant), tests/rls-check.mjs
```

## Money rules

- Amounts are integer minor units (`bigint` in Postgres). Item quantities are `numeric(12,3)`.
- Every receipt keeps its original `currency` and amounts. BGN receipts are converted to EUR only when displayed, using the fixed rate 1 EUR = 1.95583 BGN with BigInt half-up rounding (`src/lib/money.ts`).
- The monthly total counts only currencies that convert exactly (same currency, or EUR↔BGN). Receipts in other currencies are left out, and the dashboard shows how many were skipped.
