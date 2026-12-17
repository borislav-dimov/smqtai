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
   supabase functions deploy delete-account scan-receipt find-offers find-basket monthly-recap assistant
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

## App icon and splash

`assets/icon-art.png` is the transparent artwork. `python scripts/gen-icons.py` (needs Pillow) builds the other icon files from it on the colour in `brand.iconBackground` (`src/config/brand.ts`). Icons and the native splash are baked in at build time, so make a new build after changing them (with a local `android/` or `ios/` folder, run `npx expo prebuild --clean` first).

The animated opening (`src/features/splash/FeatureSplash.tsx`) takes over from the native splash: a different scene each launch while the app loads underneath, and a tap skips it. It doesn't play until the welcome slideshow has been seen.

## Sharing into the app

A photo or PDF shared from another app opens the Scan tab and is read like any other receipt (`expo-sharing` in `app.config.ts`, `src/app/+native-intent.ts`, `src/features/receipts/useSharedFile.ts`). It needs a development or store build, because Expo Go can't appear in the share menu. On iOS the share extension needs the App Group `group.<bundle id>`, which EAS sets up when signing.

## Before a store release

- **Privacy policy** (`src/config/privacy.ts`): name the person or company legally responsible for the data in `privacy.contactBody` (`src/locales/`), and publish the policy at a public web address, which both stores ask for.
- **Email:** Supabase's built-in sender only delivers to your own team and a few messages an hour. Create an account with an email provider, then enter its host, port, user and password under Authentication → Emails → SMTP Settings in the Supabase dashboard. Never put them in this repo.
- **Gemini:** use a key from a project with billing on. Google allows only its paid tier for apps offered to users in the EEA, Switzerland or the UK.
- **Crashes:** JavaScript errors from release builds land in the `crash_reports` table, readable in the Supabase dashboard. Native crashes appear in Play Console and App Store Connect.

## Official shop prices

Every night `.github/workflows/prices.yml` downloads the previous day's prices from [kolkostruva.bg open data](https://kolkostruva.bg/opendata) (КЗП), cleans them (`scripts/prices/clean.mjs`) and replaces the `store_prices` table in one transaction (`scripts/prices/load.sql`). It needs the repository secret `SUPABASE_DB_URL`: the Session pooler connection string from Supabase → Connect. It can also be started by hand under Actions → Load official prices → Run workflow.

Then it puts every new shop on the map (`scripts/prices/geocode.mjs`) at the centre of its town, from `scripts/prices/towns.json` (OpenStreetMap places by ЕКАТТЕ code, © OpenStreetMap contributors, ODbL), and looks up the street addresses of up to 700 shops a night through OpenStreetMap's Nominatim, at one request a second.

The app's cheaper offers (`find-offers`, `src/features/offers/`) use this data: the database lists official product names that look like the user's product (`price_candidates`, pg_trgm), Gemini picks the same product or one of the same kind (cached 30 days), and the app reads today's prices in shops within 15 km and shows them in a list and on a MapLibre vector map with OpenFreeMap's Liberty style (no key; nearby pins merge into a count until you zoom in), where a shop opens in Google Maps, Apple Maps, Waze or another maps app.

## Test account

Make a separate user in the Supabase dashboard (Authentication → Users → Add user → Create new user, with "Auto Confirm User" ticked). Put its email and password in `.env` as `TEST_EMAIL` and `TEST_PASSWORD`, then:

```bash
npm run seed:test        # adds six months of sample receipts
npm run seed:test reset  # deletes that account's receipts and adds fresh ones
```

## Structure

```
src/app/            routes (Expo Router): (onboarding) (auth) (setup) (tabs), auth-callback, reset-password
src/components/     ui/ (GlassSurface, SpringPressable, AnimatedAmount, PrimaryButton, TextField,
                    ScreenContainer, EmptyState, BottomSheet, SelectSheet, ListRow, Text),
                    navigation/GlassTabBar, finance/ReceiptRow
src/config/         brand.ts (name, tagline, scheme: rename the app here), countries.ts
src/features/       auth (provider, zod schemas, form hook), settings + receipts (TanStack Query hooks), onboarding art, splash animation
src/lib/            supabase client (chunked SecureStore session), i18n, money, error mapping
src/locales/        en.ts, bg.ts (bg is type-checked against en, so a missing key fails tsc)
src/stores/prefs.ts Zustand + AsyncStorage: onboarding flag, language, theme (non-sensitive only)
src/theme/          colour tokens, type scale, spacing
supabase/           migrations, functions (delete-account, scan-receipt, find-offers, find-basket, monthly-recap, assistant), tests/rls-check.mjs
```

## Money rules

- Amounts are integer minor units (`bigint` in Postgres). Item quantities are `numeric(12,3)`.
- Every receipt keeps its original `currency` and amounts. BGN receipts are converted to EUR only when displayed, using the fixed rate 1 EUR = 1.95583 BGN with BigInt half-up rounding (`src/lib/money.ts`).
- The monthly total counts only currencies that convert exactly (same currency, or EUR↔BGN). Receipts in other currencies are left out, and the dashboard shows how many were skipped.

## License

Copyright (C) 2026 Borislav Dimov. Licensed under the GNU General Public License v3.0: see [LICENSE](LICENSE).

The project started from the Expo template, whose MIT notice is kept in [licenses/expo-template-MIT.txt](licenses/expo-template-MIT.txt).
