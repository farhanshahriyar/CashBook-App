import { useEffect } from 'react';
import { View } from 'react-native';
import { setAppFontWeightMap } from '../components/ui/Typography';
import { Stack, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FinanceProvider } from '../contexts/FinanceContext';
import { AppLockProvider, useAppLock } from '../contexts/AppLockContext';
import { UserProvider } from '../contexts/UserContext';
import { FontProvider, useFont, FONT_WEIGHT_MAPS } from '../contexts/FontContext';
import { NotificationProvider } from '../contexts/NotificationContext';
import { PlannerProvider } from '../contexts/PlannerContext';
import { LockScreen } from '../components/ui/LockScreen';
import { ReminderSync } from '../components/ReminderSync';
import { COLORS } from '../lib/constants';
import { ScreenErrorFallback } from '../components/ui/ScreenErrorFallback';
import type { ErrorBoundaryProps } from 'expo-router';

// Expo Router renders this instead of closing the app when a screen throws.
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <ScreenErrorFallback {...props} />;
}

import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { FONT_FILES } from '../lib/fonts';
import { CurrencyProvider, useCurrency } from '../contexts/CurrencyContext';
import { ThemeProvider, useTheme } from '../contexts/ThemeContext';
import { applyScheme } from '../lib/constants';

// Prevent auto-hiding the splash screen so we can wait for fonts
SplashScreen.preventAutoHideAsync();

// Every screen imports Text/TextInput from components/ui/Typography, which applies the
// selected font (Inter by default) at the right weight. The old global patch of
// Text.render stopped working on React Native 0.81, where Text is a plain function.

function AppContent() {
  const { isLocked } = useAppLock();
  const { selectedFont } = useFont();
  // Remount on a currency change too, so every amount is redrawn with the new sign
  const { currency } = useCurrency();
  const segments = useSegments();

  // Update weight map synchronously during render so the key-forced remount
  // picks up the new font immediately (useEffect runs AFTER render, too late)
  const weightMap = FONT_WEIGHT_MAPS[selectedFont];
  if (weightMap) setAppFontWeightMap(weightMap);

  // Same for light/dark: swap the palette before anything below renders
  const { scheme } = useTheme();
  applyScheme(scheme);

  // Don't show lock screen when on the splash screen (index) or onboarding
  const isSplashRoot = (segments as string[]).length === 0 || segments[0] === 'index';
  const isOnboarding = segments[0] === 'onboarding';

  const showLock = isLocked && !isSplashRoot && !isOnboarding;

  // key={selectedFont} forces React to fully unmount + remount the tree
  // so every Text/TextInput picks up the new font immediately
  return (
    <View key={`${selectedFont}-${scheme}-${currency.code}`} style={{ flex: 1, backgroundColor: COLORS.background }}>
      <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: COLORS.background } }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'slide_from_right' }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="budgets" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="bills" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="debts" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="appearance" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="+not-found" />
      </Stack>
      {showLock && (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999 }}>
          <LockScreen />
        </View>
      )}
    </View>
  );
}

export default function RootLayout() {
  // Only Inter here; FontProvider loads the chosen font before the first screen.
  const [fontsLoaded] = useFonts(FONT_FILES.Inter);

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
      <CurrencyProvider>
      <AppLockProvider>
        <NotificationProvider>
          <FontProvider>
            <UserProvider>
              <FinanceProvider>
                <PlannerProvider>
                  <ReminderSync />
                  <AppContent />
                </PlannerProvider>
              </FinanceProvider>
            </UserProvider>
          </FontProvider>
        </NotificationProvider>
      </AppLockProvider>
      </CurrencyProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
