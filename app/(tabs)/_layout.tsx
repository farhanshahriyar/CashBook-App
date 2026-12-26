import { Tabs } from 'expo-router';
import type { ErrorBoundaryProps } from 'expo-router';
import { ScreenErrorFallback } from '../../components/ui/ScreenErrorFallback';
import { FloatingTabBar } from '../../components/ui/FloatingTabBar';

// A crash inside any tab now shows a recoverable error screen instead of closing the app.
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <ScreenErrorFallback {...props} />;
}

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {/* Labels and icons live in FloatingTabBar; titles stay for accessibility/back history */}
      <Tabs.Screen name="dashboard" options={{ title: 'Home' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Activity' }} />
      <Tabs.Screen name="goals" options={{ title: 'Goals' }} />
      <Tabs.Screen name="settings" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
