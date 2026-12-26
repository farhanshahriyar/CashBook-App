import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useUser } from '../contexts/UserContext';
import { useAppLock } from '../contexts/AppLockContext';
import { useTheme } from '../contexts/ThemeContext';
import { useFont } from '../contexts/FontContext';
import { useCurrency } from '../contexts/CurrencyContext';

/**
 * Start-up route. It moves on as soon as the saved settings are read, with no fixed
 * delay. Waiting for the app lock matters: the dashboard must not appear before we
 * know whether to cover it with the lock screen.
 */
export default function StartScreen() {
  const router = useRouter();
  const { hasCompletedOnboarding, isLoading } = useUser();
  const { isReady: lockReady } = useAppLock();
  const { isReady: themeReady } = useTheme();
  const { isLoading: fontLoading } = useFont();
  const { isReady: currencyReady } = useCurrency();
  const ready = !isLoading && lockReady && themeReady && !fontLoading && currencyReady;

  useEffect(() => {
    if (!ready) return;
    router.replace(hasCompletedOnboarding ? '/(tabs)/dashboard' : '/onboarding/welcome');
  }, [ready, hasCompletedOnboarding, router]);

  // Same colour as the native logo screen, so the hand-over is invisible
  return (
    <View style={{ flex: 1, backgroundColor: '#0F172A' }}>
      <StatusBar style="light" />
    </View>
  );
}
