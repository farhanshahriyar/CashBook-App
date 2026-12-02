import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  requestNotificationPermission,
  hasNotificationPermission,
  scheduleDailyReminder,
  cancelDailyReminder,
  scheduleWeeklyReport,
  cancelWeeklyReport,
} from '../lib/notifications';

// ─── AsyncStorage keys ────────────────────────────────────────────────────────
const PUSH_PREF_KEY = '@cashbook/notif_push_enabled';
const WEEKLY_PREF_KEY = '@cashbook/notif_weekly_enabled';

// ─── Types ────────────────────────────────────────────────────────────────────
interface NotificationContextType {
  /** Whether the OS has granted notification permission */
  hasPermission: boolean;
  /** Whether the daily reminder is enabled */
  pushEnabled: boolean;
  /** Enable/disable the daily reminder (persisted). Resolves to whether permission is granted. */
  setPushEnabled: (value: boolean) => Promise<boolean>;
  /** Whether the weekly report notification is enabled */
  weeklyEnabled: boolean;
  /** Enable/disable the weekly report (persisted). Resolves to whether permission is granted. */
  setWeeklyEnabled: (value: boolean) => Promise<boolean>;
  /** Requests notification permission if it is not already granted. */
  ensurePermission: () => Promise<boolean>;
  /** Resets the toggles in memory (after Clear All Data). */
  resetNotificationState: () => void;
}

const NotificationContext = createContext<NotificationContextType | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────
export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [hasPermission, setHasPermission] = useState(false);
  const [pushEnabled, _setPushEnabled] = useState(false);
  const [weeklyEnabled, _setWeeklyEnabled] = useState(false);

  // ── Bootstrap: read permission + hydrate persisted prefs ─────────────────
  // BUG FIX (Profile tab crash): this effect used to `await` a permission
  // request with no error handling, and the provider was only rendered after it
  // finished (`if (!loaded) return <>{children}</>`). Until then, or for the
  // whole session if any call threw, the Profile screen's useNotifications()
  // threw "must be used inside NotificationProvider"; with no error boundary
  // the app closed. Swapping a fragment for the provider also remounted the
  // whole app tree (resetting navigation). Now errors are caught, the provider
  // is always rendered, and permission is only requested when the user turns a
  // reminder on, instead of on every cold start before onboarding.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const granted = await hasNotificationPermission();
        const [pushPref, weeklyPref] = await Promise.all([
          AsyncStorage.getItem(PUSH_PREF_KEY),
          AsyncStorage.getItem(WEEKLY_PREF_KEY),
        ]);
        if (cancelled) return;

        const pushVal = pushPref === 'true';
        const weeklyVal = weeklyPref === 'true';
        setHasPermission(granted);
        _setPushEnabled(pushVal);
        _setWeeklyEnabled(weeklyVal);

        // Re-schedule if they were on (in case of app reinstall or permission re-grant)
        if (granted && pushVal) await scheduleDailyReminder();
        if (granted && weeklyVal) await scheduleWeeklyReport();
      } catch (err) {
        console.warn('Notification setup failed; reminders are unavailable:', err);
      }
    })();

    // Listen for app returning to foreground to refresh permissions
    const subscription = AppState.addEventListener('change', async (nextAppState) => {
      if (nextAppState !== 'active') return;
      try {
        const currentPerm = await hasNotificationPermission();
        setHasPermission(currentPerm);

        // If permissions were just granted, schedule reminders if they are enabled
        if (currentPerm) {
          const [pushPref, weeklyPref] = await Promise.all([
            AsyncStorage.getItem(PUSH_PREF_KEY),
            AsyncStorage.getItem(WEEKLY_PREF_KEY),
          ]);
          if (pushPref === 'true') await scheduleDailyReminder();
          if (weeklyPref === 'true') await scheduleWeeklyReport();
        }
      } catch (err) {
        console.warn('Notification refresh failed:', err);
      }
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  /** Returns true when permission is (now) granted; asks the OS only if needed. */
  const ensurePermission = useCallback(async (): Promise<boolean> => {
    try {
      const granted = (await hasNotificationPermission()) || (await requestNotificationPermission());
      setHasPermission(granted);
      return granted;
    } catch (err) {
      console.warn('Notification permission request failed:', err);
      return false;
    }
  }, []);

  // ── Toggle daily reminder ─────────────────────────────────────────────────
  const setPushEnabled = useCallback(async (value: boolean): Promise<boolean> => {
    _setPushEnabled(value);
    try {
      await AsyncStorage.setItem(PUSH_PREF_KEY, String(value));
      if (!value) {
        await cancelDailyReminder();
        return await hasNotificationPermission();
      }
      const granted = await ensurePermission();
      if (granted) await scheduleDailyReminder();
      return granted;
    } catch (err) {
      console.warn('Daily reminder toggle failed:', err);
      return false;
    }
  }, [ensurePermission]);

  // ── Toggle weekly report ──────────────────────────────────────────────────
  const setWeeklyEnabled = useCallback(async (value: boolean): Promise<boolean> => {
    _setWeeklyEnabled(value);
    try {
      await AsyncStorage.setItem(WEEKLY_PREF_KEY, String(value));
      if (!value) {
        await cancelWeeklyReport();
        return await hasNotificationPermission();
      }
      const granted = await ensurePermission();
      if (granted) await scheduleWeeklyReport();
      return granted;
    } catch (err) {
      console.warn('Weekly report toggle failed:', err);
      return false;
    }
  }, [ensurePermission]);

  const resetNotificationState = useCallback(() => {
    _setPushEnabled(false);
    _setWeeklyEnabled(false);
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        hasPermission,
        pushEnabled,
        setPushEnabled,
        weeklyEnabled,
        setWeeklyEnabled,
        ensurePermission,
        resetNotificationState,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useNotifications(): NotificationContextType {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider');
  }
  return ctx;
}
