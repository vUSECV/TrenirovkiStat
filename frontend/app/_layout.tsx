import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { bindRestNotifications } from '@/features/workouts/restNotifications';
import { AppearanceProvider } from '@/theme/Appearance';
import { useTheme } from '@/theme/theme';
import { bindUpdatePrompt } from '@/updates/updatePrompt';

function Navigation() {
  const { colors } = useTheme();
  const navigationTheme = useMemo(() => ({
    ...DarkTheme,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.primary,
    },
  }), [colors]);

  return <ThemeProvider value={navigationTheme}>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="settings" />
    </Stack>
  </ThemeProvider>;
}

export default function RootLayout() {
  useEffect(bindRestNotifications, []);
  useEffect(bindUpdatePrompt, []);

  return <SafeAreaProvider>
    <StatusBar style="light" />
    <AppearanceProvider>
      <Navigation />
    </AppearanceProvider>
  </SafeAreaProvider>;
}
