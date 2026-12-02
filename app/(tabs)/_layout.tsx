import { Tabs } from 'expo-router';
import type { ErrorBoundaryProps } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../lib/constants';
import { ScreenErrorFallback } from '../../components/ui/ScreenErrorFallback';

// A crash inside any tab now shows a recoverable error screen instead of closing the app.
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <ScreenErrorFallback {...props} />;
}

type IconName = keyof typeof Ionicons.glyphMap;

// One icon family (Ionicons): filled when the tab is active, outline otherwise.
const TAB_ICONS: Record<string, [IconName, IconName]> = {
  dashboard: ['home', 'home-outline'],
  transactions: ['receipt', 'receipt-outline'],
  goals: ['flag', 'flag-outline'],
  settings: ['person-circle', 'person-circle-outline'],
};

function tabIcon(route: string) {
  return ({ color, focused }: { color: string; focused: boolean }) => (
    <Ionicons name={TAB_ICONS[route][focused ? 0 : 1]} size={24} color={color} />
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();

  // Base tab bar content height + safe area bottom inset (home indicator / nav bar)
  const TAB_BAR_CONTENT_HEIGHT = 58;
  const tabBarHeight = TAB_BAR_CONTENT_HEIGHT + insets.bottom;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: {
          backgroundColor: COLORS.card,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: tabBarHeight,
          paddingBottom: insets.bottom + 4,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: 'Overview', tabBarIcon: tabIcon('dashboard') }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transactions', tabBarIcon: tabIcon('transactions') }} />
      <Tabs.Screen name="goals" options={{ title: 'Goals', tabBarIcon: tabIcon('goals') }} />
      <Tabs.Screen name="settings" options={{ title: 'Profile', tabBarIcon: tabIcon('settings') }} />
    </Tabs>
  );
}
