import type { ExpoConfig } from 'expo/config';
import { withSettingsGradle, type ConfigPlugin } from 'expo/config-plugins';
import { brand } from './src/config/brand.ts';

// Gradle forbids project names ending in '.', so use the slug there; the launcher label stays brand.name.
const withGradleProjectName: ConfigPlugin = (cfg) =>
  withSettingsGradle(cfg, (c) => {
    c.modResults.contents = c.modResults.contents.replace(/rootProject\.name\s*=\s*['"].*['"]/, `rootProject.name = '${brand.slug}'`);
    return c;
  });

const config: ExpoConfig = {
  name: brand.name,
  slug: brand.slug,
  scheme: brand.scheme,
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  // Links the project to EAS Build (expo.dev/accounts/bob4o_btw/projects/smqtai).
  extra: { eas: { projectId: '0da5e051-74ef-4283-92b4-68a2727013fd' } },
  ios: {
    supportsTablet: false,
    bundleIdentifier: brand.bundleId,
    icon: './assets/icon.png',
  },
  android: {
    package: brand.bundleId,
    icon: './assets/icon.png',
    // Expo prebuild also emits ic_launcher_round from these layers.
    adaptiveIcon: {
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundColor: brand.iconBackground,
    },
    predictiveBackGestureEnabled: false,
  },
  web: { favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    // MapLibre draws the offers map; required on iOS, where it adds its Podfile step.
    '@maplibre/maplibre-react-native',
    'expo-secure-store',
    'expo-localization',
    [
      'expo-image-picker',
      {
        cameraPermission: `${brand.name} uses the camera to photograph your receipts so it can read the items and prices for you.`,
        photosPermission: `${brand.name} lets you pick a photo of a receipt you already took.`,
        microphonePermission: false,
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission: `${brand.name} uses the camera to photograph your receipts so it can read the items and prices for you.`,
        recordAudioAndroid: false,
        barcodeScannerEnabled: false,
      },
    ],
    [
      'expo-location',
      { locationWhenInUsePermission: `${brand.name} uses your approximate location to find stores near you that sell the products you buy regularly for less.` },
    ],
    // Receive a receipt photo or PDF from other apps. Needs a real build; Expo Go can't appear in the share menu.
    [
      'expo-sharing',
      {
        ios: { enabled: true, activationRule: { supportsImageWithMaxCount: 1, supportsFileWithMaxCount: 1 } },
        android: { enabled: true, singleShareMimeTypes: ['image/*', 'application/pdf'] },
      },
    ],
    // Local budget alerts only, so no push entitlement.
    ['expo-notifications', { color: '#4A62CF', enableRemoteNotifications: false }],
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        // FeatureSplash starts with the logo at this size; keep them equal.
        imageWidth: 130,
        resizeMode: 'contain',
        backgroundColor: brand.iconBackground,
      },
    ],
  ],
  experiments: { typedRoutes: true },
};

export default withGradleProjectName(config);
