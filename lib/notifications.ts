import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// ─── Expo Go detection ────────────────────────────────────────────────────────
// expo-notifications runs DevicePushTokenAutoRegistration.fx.js as a module-level
// side effect the moment it is imported. In Expo Go SDK 53+ this crashes with:
//   "Android Push notifications functionality was removed from Expo Go"
// Using a conditional require means the module (and ALL its side effects) never
// loads when the app is running inside Expo Go. Notifications will be silently
// disabled in Expo Go and fully functional in development builds / production.
const IS_EXPO_GO = Constants.appOwnership === 'expo';

type NotificationsModule = typeof import('expo-notifications');
let N: NotificationsModule | null = null;

if (!IS_EXPO_GO && Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  N = require('expo-notifications') as NotificationsModule;

  // Show the alert, sound, and badge when a notification arrives while the app is open
  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

// ─── Storage keys ────────────────────────────────────────────────────────────
const DAILY_NOTIF_ID_KEY  = '@cashbook/daily_reminder_id';
const WEEKLY_NOTIF_ID_KEY = '@cashbook/weekly_report_id';
const BUDGET_ALERT_LAST_KEY = '@cashbook/budget_alert_last_sent';
const DAILY_REMINDER_IDENTIFIER = 'cashbook-daily-reminder';
const WEEKLY_REPORT_IDENTIFIER = 'cashbook-weekly-report';
const DAILY_TITLE = '📒 CashBook Reminder';
const WEEKLY_TITLE = '📊 Weekly Financial Summary';

// ─── Constants ───────────────────────────────────────────────────────────────
/** 24-hour cooldown between budget alert notifications (in ms) */
const BUDGET_ALERT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

// ─── Permission ───────────────────────────────────────────────────────────────
/**
 * Requests notification permission from the OS.
 * Returns true if permission was granted (always false in Expo Go).
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!N) return false;
  const { status: existing } = await N.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await N.requestPermissionsAsync();
  return status === 'granted';
}

/**
 * Returns true if notification permission is currently granted.
 */
export async function hasNotificationPermission(): Promise<boolean> {
  if (!N) return false;
  const { status } = await N.getPermissionsAsync();
  return status === 'granted';
}

// ─── Daily Reminder ───────────────────────────────────────────────────────────
/**
 * Schedules a repeating daily notification at the specified hour and minute.
 * Cancels any previously scheduled daily reminder first.
 *
 * @param hour   Hour in 24h format (default 20 → 8 PM)
 * @param minute Minute (default 0)
 */
export async function scheduleDailyReminder(hour = 20, minute = 0): Promise<void> {
  if (!N) return;
  await cancelDailyReminder();

  // BUG FIX (found on device): the toggle and the "app became active" listener
  // could both schedule at once, creating two identical 8 PM reminders. A fixed
  // identifier makes scheduling replace the existing reminder instead.
  const id = await N.scheduleNotificationAsync({
    identifier: DAILY_REMINDER_IDENTIFIER,
    content: {
      title: DAILY_TITLE,
      body: "Don't forget to log today's transactions! 💰",
      sound: true,
    },
    trigger: {
      type: N.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });

  await AsyncStorage.setItem(DAILY_NOTIF_ID_KEY, id);
}

/**
 * Cancels the previously scheduled daily reminder.
 */
export async function cancelDailyReminder(): Promise<void> {
  if (!N) return;
  const id = await AsyncStorage.getItem(DAILY_NOTIF_ID_KEY);
  if (id) {
    await N.cancelScheduledNotificationAsync(id);
    await AsyncStorage.removeItem(DAILY_NOTIF_ID_KEY);
  }
  await cancelOrphans(DAILY_TITLE);
}

/**
 * Older versions could schedule a reminder twice and only remembered one id,
 * leaving an orphan that fired a duplicate notification forever. Cancel any
 * scheduled notification with the reminder's title.
 */
async function cancelOrphans(title: string): Promise<void> {
  if (!N) return;
  try {
    const scheduled = await N.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => n.content.title === title)
        .map((n) => N!.cancelScheduledNotificationAsync(n.identifier))
    );
  } catch {
    // Best-effort cleanup only
  }
}

// ─── Weekly Report ────────────────────────────────────────────────────────────
/**
 * Schedules a repeating weekly notification (default: Monday 9 AM).
 * Cancels any previously scheduled weekly report first.
 *
 * @param weekday Weekday index (1=Mon … 7=Sun, default 1)
 * @param hour    Hour in 24h format (default 9)
 * @param minute  Minute (default 0)
 */
export async function scheduleWeeklyReport(weekday = 1, hour = 9, minute = 0): Promise<void> {
  if (!N) return;
  await cancelWeeklyReport();

  const id = await N.scheduleNotificationAsync({
    identifier: WEEKLY_REPORT_IDENTIFIER, // fixed id: re-scheduling replaces, never duplicates
    content: {
      title: WEEKLY_TITLE,
      body: 'Your weekly financial summary is ready! Tap to review your spending. 📈',
      sound: true,
    },
    trigger: {
      type: N.SchedulableTriggerInputTypes.WEEKLY,
      weekday,
      hour,
      minute,
    },
  });

  await AsyncStorage.setItem(WEEKLY_NOTIF_ID_KEY, id);
}

/**
 * Cancels the previously scheduled weekly report.
 */
export async function cancelWeeklyReport(): Promise<void> {
  if (!N) return;
  const id = await AsyncStorage.getItem(WEEKLY_NOTIF_ID_KEY);
  if (id) {
    await N.cancelScheduledNotificationAsync(id);
    await AsyncStorage.removeItem(WEEKLY_NOTIF_ID_KEY);
  }
  await cancelOrphans(WEEKLY_TITLE);
}

// ─── Instant Notifications ───────────────────────────────────────────────────
/**
 * Fires an immediate local notification when a goal hits a milestone.
 *
 * @param goalTitle The name of the saving goal
 * @param percent   50 or 100
 */
export async function sendGoalMilestoneNotification(
  goalTitle: string,
  percent: 50 | 100,
): Promise<void> {
  if (!N) return;
  const is100 = percent === 100;
  await N.scheduleNotificationAsync({
    content: {
      title: is100 ? '🏆 Goal Achieved!' : '🎉 Halfway There!',
      body: is100
        ? `Amazing! You've reached your "${goalTitle}" goal! Time to celebrate! 🎊`
        : `You're 50% of the way to your "${goalTitle}" goal! Keep it up! 💪`,
      sound: true,
    },
    trigger: null, // fire immediately
  });
}

/**
 * Fires an immediate local notification when monthly expenses exceed a threshold.
 * Throttled to at most once every 24 hours to prevent notification spam.
 *
 * @param percent The percentage of income that has been spent (e.g. 80)
 */
export async function sendBudgetAlertNotification(percent: number): Promise<void> {
  if (!N) return;

  // ── Threshold: only notify if expenses are >= 80% of income ───
  if (percent < 80) return;

  // ── Throttle: skip if already fired within the last 24 hours ─────────────
  const lastSentStr = await AsyncStorage.getItem(BUDGET_ALERT_LAST_KEY);
  if (lastSentStr) {
    const lastSent = parseInt(lastSentStr, 10);
    if (!isNaN(lastSent) && Date.now() - lastSent < BUDGET_ALERT_COOLDOWN_MS) {
      return; // still within cooldown window — skip silently
    }
  }

  await N.scheduleNotificationAsync({
    content: {
      title: '⚠️ Budget Alert',
      body: `You've used ${percent.toFixed(0)}% of your monthly income. Consider slowing down on expenses!`,
      sound: true,
    },
    trigger: null, // fire immediately
  });

  // Stamp the current time so the next crossing within 24h is suppressed
  await AsyncStorage.setItem(BUDGET_ALERT_LAST_KEY, String(Date.now()));
}

// ─── Category budget alerts ─────────────────────────────────────────────────
/**
 * Fires once when an expense pushes a category past 80% or 100% of its
 * monthly budget. Does nothing without permission (never prompts).
 */
export async function sendCategoryBudgetNotification(
  category: string,
  level: 80 | 100,
): Promise<void> {
  if (!N || !(await hasNotificationPermission())) return;
  await N.scheduleNotificationAsync({
    content: {
      title: level === 100 ? '🚨 Budget exceeded' : '⚠️ Budget almost used',
      body:
        level === 100
          ? `You have gone over your ${category} budget for this month.`
          : `You have used 80% of your ${category} budget for this month.`,
      sound: true,
    },
    trigger: null,
  });
}

// ─── Bill reminders ─────────────────────────────────────────────────────────
const billNotificationId = (billId: string) => `bill-${billId}`;

/**
 * Schedules a reminder at 9 AM the day before a bill is due
 * (or 9 AM on the due date if the day before has passed).
 * Replaces any reminder already scheduled for that bill.
 */
export async function scheduleBillReminder(bill: {
  id: string;
  title: string;
  amount: number;
  dueDate: string;
}): Promise<void> {
  if (!N) return;
  await cancelBillReminder(bill.id);
  if (!(await hasNotificationPermission())) return;

  const [y, m, d] = bill.dueDate.split('-').map(Number);
  const now = Date.now();
  let when = new Date(y, m - 1, d - 1, 9, 0, 0);
  if (when.getTime() <= now) when = new Date(y, m - 1, d, 9, 0, 0);
  if (when.getTime() <= now) return; // due date already passed

  await N.scheduleNotificationAsync({
    identifier: billNotificationId(bill.id),
    content: {
      title: '🧾 Bill reminder',
      body: `${bill.title} (৳${bill.amount}) is due ${when.getDate() === d ? 'today' : 'tomorrow'}.`,
      sound: true,
    },
    trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when },
  });
}

export async function cancelBillReminder(billId: string): Promise<void> {
  if (!N) return;
  try {
    await N.cancelScheduledNotificationAsync(billNotificationId(billId));
  } catch {
    // Nothing scheduled for this bill
  }
}

/** Cancels every scheduled CashBook notification (used by Clear All Data). */
export async function cancelAllScheduledNotifications(): Promise<void> {
  if (!N) return;
  await N.cancelAllScheduledNotificationsAsync();
  await AsyncStorage.multiRemove([DAILY_NOTIF_ID_KEY, WEEKLY_NOTIF_ID_KEY]);
}
