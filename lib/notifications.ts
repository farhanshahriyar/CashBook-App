import { LogBox, Platform } from 'react-native';
import type { Digest } from './reminders';

// ─── Module loading ───────────────────────────────────────────────────────────
// CashBook only uses LOCAL notifications. Expo Go (SDK 53+) dropped remote push
// on Android but local notifications still work there, so the module is loaded
// everywhere except web. (It used to be skipped in Expo Go, which silently
// turned every reminder off while testing.) Importing it in Expo Go prints a
// warning about push tokens that does not apply to local notifications.
LogBox.ignoreLogs([
  '`expo-notifications` functionality is not fully supported in Expo Go',
  'expo-notifications: Android Push notifications',
]);

type NotificationsModule = typeof import('expo-notifications');
let N: NotificationsModule | null = null;

if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    N = require('expo-notifications') as NotificationsModule;
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch (err) {
    console.warn('Notifications are unavailable on this device:', err);
    N = null;
  }
}

const CHANNEL_ID = 'daily-reminder';

/**
 * Android 8+ only shows notifications that belong to a channel, and Android 13+
 * only shows the permission prompt once a channel exists.
 */
async function ensureChannel(): Promise<void> {
  if (!N || Platform.OS !== 'android') return;
  await N.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Daily reminder',
    description: 'One notification a day with your reminder, bills and budgets',
    importance: N.AndroidImportance.HIGH,
  });
}

// ─── Permission ───────────────────────────────────────────────────────────────
export async function requestNotificationPermission(): Promise<boolean> {
  if (!N) return false;
  await ensureChannel();
  const { status: existing } = await N.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await N.requestPermissionsAsync();
  return status === 'granted';
}

export async function hasNotificationPermission(): Promise<boolean> {
  if (!N) return false;
  const { status } = await N.getPermissionsAsync();
  return status === 'granted';
}

// ─── The daily notification ───────────────────────────────────────────────────
/**
 * Replaces everything CashBook has scheduled with `digests` (at most one per day).
 * Clearing first also removes leftovers from older versions: the separate
 * weekly report, per-bill reminders and duplicate 8 PM reminders.
 */
export async function scheduleDigests(digests: Digest[]): Promise<void> {
  if (!N) return;
  await N.cancelAllScheduledNotificationsAsync();
  if (digests.length === 0) return;
  await ensureChannel();
  for (const d of digests) {
    await N.scheduleNotificationAsync({
      identifier: d.id,
      content: { title: d.title, body: d.body, sound: true },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: d.date, channelId: CHANNEL_ID },
    });
  }
}

/** Shows a sample right away so the user can check that notifications arrive. */
export async function sendTestNotification(body: string): Promise<boolean> {
  if (!N || !(await requestNotificationPermission())) return false;
  await N.scheduleNotificationAsync({
    content: { title: 'Your daily money check-in', body, sound: true },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
  });
  return true;
}

/** Cancels every scheduled CashBook notification (used by Clear All Data). */
export async function cancelAllScheduledNotifications(): Promise<void> {
  if (!N) return;
  await N.cancelAllScheduledNotificationsAsync();
}
