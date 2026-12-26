import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useNotifications } from '../contexts/NotificationContext';
import { useFinance } from '../contexts/FinanceContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { usePlanner } from '../contexts/PlannerContext';
import { scheduleDigests } from '../lib/notifications';
import { buildDigests } from '../lib/reminders';
import { getLocalDateString } from '../lib/format';

/**
 * Keeps the scheduled daily notifications in step with the app: the reminder
 * setting and time, bills, budgets and today's entries. Renders nothing.
 * Notifications are planned 30 days ahead and re-planned whenever any of these
 * change or the app comes back to the foreground.
 */
export function ReminderSync() {
  const { hasPermission, pushEnabled, reminderTime } = useNotifications();
  const { transactions } = useFinance();
  const { bills, budgetStatuses, loading } = usePlanner();
  const { currency, isReady: currencyReady } = useCurrency();
  const [wake, setWake] = useState(0);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setWake((n) => n + 1));
    return () => sub.remove();
  }, []);

  const todayStr = getLocalDateString();
  const today = useMemo(() => {
    const list = transactions.filter((t) => t.date === todayStr);
    return { count: list.length, spent: list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0) };
  }, [transactions, todayStr]);

  useEffect(() => {
    if (loading || !hasPermission || !currencyReady) return;
    // Debounced: adding a transaction updates several pieces of state in a row
    const timer = setTimeout(() => {
      const digests = buildDigests({
        now: new Date(),
        time: reminderTime,
        dailyEnabled: pushEnabled,
        bills,
        budgets: budgetStatuses,
        today,
      });
      scheduleDigests(digests).catch((err) => console.warn('Could not schedule reminders:', err));
    }, 800);
    return () => clearTimeout(timer);
  }, [loading, hasPermission, pushEnabled, reminderTime, bills, budgetStatuses, today, wake, currency, currencyReady]);

  return null;
}
