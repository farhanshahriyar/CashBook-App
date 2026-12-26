import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requestNotificationPermission, hasNotificationPermission } from '../lib/notifications';
import { DEFAULT_REMINDER_TIME, parseReminderTime, type ReminderTime } from '../lib/reminders';

// ─── AsyncStorage keys ────────────────────────────────────────────────────────
export const PUSH_PREF_KEY = '@cashbook/notif_push_enabled';
export const REMINDER_TIME_KEY = '@cashbook/reminder_time';

// ─── Types ────────────────────────────────────────────────────────────────────
interface NotificationContextType {
  /** Whether the OS has granted notification permission */
  hasPermission: boolean;
  /** Whether the daily reminder is on */
  pushEnabled: boolean;
  /** Turn the daily reminder on or off (persisted). Resolves to whether permission is granted. */
  setPushEnabled: (value: boolean) => Promise<boolean>;
  /** When the daily notification arrives */
  reminderTime: ReminderTime;
  setReminderTime: (time: ReminderTime) => void;
  /** Requests notification permission if it is not already granted. */
  ensurePermission: () => Promise<boolean>;
  /** Resets the settings in memory (after Clear All Data). */
  resetNotificationState: () => void;
}

const NotificationContext = createContext<NotificationContextType | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────
// Only holds the settings. components/ReminderSync.tsx turns them, together with
// bills and budgets, into the scheduled notifications.
export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [hasPermission, setHasPermission] = useState(false);
  const [pushEnabled, _setPushEnabled] = useState(false);
  const [reminderTime, _setReminderTime] = useState<ReminderTime>(DEFAULT_REMINDER_TIME);

  // Read the saved settings; permission is only requested when the user turns a reminder on.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [granted, pushPref, timePref] = await Promise.all([
          hasNotificationPermission(),
          AsyncStorage.getItem(PUSH_PREF_KEY),
          AsyncStorage.getItem(REMINDER_TIME_KEY),
        ]);
        if (cancelled) return;
        setHasPermission(granted);
        _setPushEnabled(pushPref === 'true');
        _setReminderTime(parseReminderTime(timePref));
      } catch (err) {
        console.warn('Notification setup failed; reminders are unavailable:', err);
      }
    })();

    // The user may allow or block notifications in device settings while the app is in the background
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      hasNotificationPermission().then(setHasPermission).catch(() => undefined);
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

  const setPushEnabled = useCallback(async (value: boolean): Promise<boolean> => {
    _setPushEnabled(value);
    try {
      await AsyncStorage.setItem(PUSH_PREF_KEY, String(value));
      return value ? await ensurePermission() : await hasNotificationPermission();
    } catch (err) {
      console.warn('Daily reminder toggle failed:', err);
      return false;
    }
  }, [ensurePermission]);

  const setReminderTime = useCallback((time: ReminderTime) => {
    _setReminderTime(time);
    AsyncStorage.setItem(REMINDER_TIME_KEY, JSON.stringify(time)).catch(() => undefined);
  }, []);

  const resetNotificationState = useCallback(() => {
    _setPushEnabled(false);
    _setReminderTime(DEFAULT_REMINDER_TIME);
    AsyncStorage.removeItem(REMINDER_TIME_KEY).catch(() => undefined);
  }, []);

  const value = useMemo(
    () => ({ hasPermission, pushEnabled, setPushEnabled, reminderTime, setReminderTime, ensurePermission, resetNotificationState }),
    [hasPermission, pushEnabled, setPushEnabled, reminderTime, setReminderTime, ensurePermission, resetNotificationState]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useNotifications(): NotificationContextType {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider');
  }
  return ctx;
}
