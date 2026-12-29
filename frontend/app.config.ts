import type { ExpoConfig } from 'expo/config';

const projectId = 'e7124a59-79eb-48bb-b2f2-e22116f20270';

const config: ExpoConfig = {
  name: 'TrenStat',
  slug: 'trenstat',
  owner: 'nihant31',
  version: '0.1.3',
  scheme: 'trenstat',
  platforms: ['android', 'web'],
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#000000',
  updates: {
    url: `https://u.expo.dev/${projectId}`,
    checkAutomatically: 'NEVER',
    fallbackToCacheTimeout: 0,
    requestHeaders: { 'expo-channel-name': 'preview' },
  },
  extra: { eas: { projectId } },
  android: {
    package: 'com.trenstat.app',
    versionCode: 4,
    runtimeVersion: { policy: 'appVersion' },
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
    icon: './assets/images/android-icon.png',
    adaptiveIcon: {
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundColor: '#0C100D',
    },
  },
  web: {
    bundler: 'metro',
    output: 'single',
  },
  plugins: ['expo-router', 'expo-notifications'],
  experiments: {
    typedRoutes: true,
  },
};

export default config;
