/**
 * The single daily reminder: one notification a day at the time the user picks.
 * Bills that are due and budgets that are running out are folded into it, so
 * CashBook never sends more than one notification per day.
 *
 * Pure functions only (no React Native) so they are unit tested in Node.
 */
import { addDays, daysBetween, nextDueDate, type Bill, type BudgetStatus } from './planner';
import { formatTaka } from './money';
import { getLocalDateString } from './format';

export interface ReminderTime {
  hour: number; // 0-23
  minute: number; // 0-59
}

export const DEFAULT_REMINDER_TIME: ReminderTime = { hour: 20, minute: 0 };

/** Notifications are scheduled this many days ahead and refreshed whenever the app is used. */
export const DIGEST_DAYS = 30;

export function isValidReminderTime(t: unknown): t is ReminderTime {
  const v = t as ReminderTime;
  return (
    !!v &&
    Number.isInteger(v.hour) && v.hour >= 0 && v.hour <= 23 &&
    Number.isInteger(v.minute) && v.minute >= 0 && v.minute <= 59
  );
}

export function parseReminderTime(json: string | null | undefined): ReminderTime {
  if (!json) return DEFAULT_REMINDER_TIME;
  try {
    const data = JSON.parse(json);
    return isValidReminderTime(data) ? { hour: data.hour, minute: data.minute } : DEFAULT_REMINDER_TIME;
  } catch {
    return DEFAULT_REMINDER_TIME;
  }
}

/** "8:05 PM" */
export function formatReminderTime({ hour, minute }: ReminderTime): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Moves the time by `minutes`, wrapping around midnight. */
export function shiftReminderTime(t: ReminderTime, minutes: number): ReminderTime {
  const total = (((t.hour * 60 + t.minute + minutes) % 1440) + 1440) % 1440;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

export interface DigestInput {
  now: Date;
  time: ReminderTime;
  /** The daily reminder switch. When off, a notification is only sent on days a bill needs attention. */
  dailyEnabled: boolean;
  bills: Bill[];
  /** Budget statuses for the current month. */
  budgets: BudgetStatus[];
  /** What has already been logged today. */
  today: { count: number; spent: number };
  days?: number;
}

export interface Digest {
  id: string;
  date: Date;
  title: string;
  body: string;
}

/**
 * How early a bill is mentioned. The bills table keeps `remind` as a number:
 * 0 = off, otherwise the number of days before the due date to start (and it is
 * mentioned every day after that until it is due). 1, the old "on", keeps its meaning.
 */
export const REMIND_OPTIONS: { days: number; label: string }[] = [
  { days: 1, label: '1 day before' },
  { days: 2, label: '2 days before' },
  { days: 3, label: '3 days before' },
  { days: 7, label: '1 week before' },
];

export function remindDays(remind: number | null | undefined): number {
  const n = Math.round(Number(remind) || 0);
  return Math.max(0, Math.min(30, n));
}

/** "the day before and on the day", "from 3 days before until the day" */
export function describeRemind(remind: number): string {
  const d = remindDays(remind);
  if (d === 0) return 'Off';
  if (d === 1) return 'the day before and on the day';
  return `every day from ${d === 7 ? '1 week' : `${d} days`} before until the day`;
}

/** Dates (YYYY-MM-DD) on which a bill falls due between `from` and `to`, inclusive. */
function occurrences(bill: Bill, from: string, to: string): string[] {
  const dates: string[] = [];
  let due: string | null = bill.dueDate;
  for (let guard = 0; due && due <= to && guard < 400; guard++) {
    if (due >= from) dates.push(due);
    due = nextDueDate(due, bill.frequency, bill.anchorDay);
  }
  return dates;
}

/** "Rent ৳15,000 is due today" or "2 bills due today · ৳15,800" */
function billPhrase(list: { title: string; amount: number }[], state: string): string {
  if (list.length === 1) return `${list[0].title} ${formatTaka(list[0].amount)} is ${state}`;
  const total = list.reduce((sum, b) => sum + b.amount, 0);
  return `${list.length} bills ${state} · ${formatTaka(total)}`;
}

/** One notification per day for the next `days` days, at the reminder time. */
export function buildDigests(input: DigestInput): Digest[] {
  const { now, time, dailyEnabled, budgets, today } = input;
  const days = input.days ?? DIGEST_DAYS;
  const todayStr = getLocalDateString(now);
  const bills = input.bills.filter((b) => b.isActive && remindDays(b.remind) > 0);
  const monthKey = todayStr.slice(0, 7);

  // Budgets that need attention, worst first (at most two lines)
  const budgetLines = budgets
    .filter((b) => b.state !== 'ok')
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 2)
    .map((b) =>
      b.state === 'over'
        ? `${b.category} is ${formatTaka(b.spent - b.limit)} over budget`
        : `${b.category}: ${Math.round(b.percent)}% of budget used`
    );

  const digests: Digest[] = [];
  let first = true;

  for (let i = 0; i <= days; i++) {
    const day = addDays(todayStr, i);
    const [y, m, d] = day.split('-').map(Number);
    const fireAt = new Date(y, m - 1, d, time.hour, time.minute, 0, 0);
    if (fireAt.getTime() <= now.getTime()) continue;

    // Unpaid bills from earlier days are mentioned once, in the next notification
    const dueToday = bills.filter((b) => occurrences(b, day, day).length > 0 || (first && daysBetween(day, b.dueDate) < 0));
    const overdue = first ? dueToday.filter((b) => b.dueDate < day) : [];
    const dueOnDay = dueToday.filter((b) => !overdue.includes(b));
    // Bills coming up within each bill's own reminder window, grouped by days to go
    const ahead = new Map<number, Bill[]>();
    for (const b of bills) {
      const window = remindDays(b.remind);
      if (window < 1 || dueToday.includes(b)) continue;
      const next = occurrences(b, addDays(day, 1), addDays(day, window))[0];
      if (!next) continue;
      const inDays = daysBetween(day, next);
      ahead.set(inDays, [...(ahead.get(inDays) ?? []), b]);
    }
    const aheadDays = [...ahead.keys()].sort((a, b) => a - b);
    const dueTomorrow = ahead.get(1) ?? [];

    if (!dailyEnabled && dueToday.length === 0 && aheadDays.length === 0) continue;

    const lines: string[] = [];
    if (overdue.length) lines.push(billPhrase(overdue, 'overdue'));
    if (dueOnDay.length) lines.push(billPhrase(dueOnDay, 'due today'));
    for (const n of aheadDays) lines.push(billPhrase(ahead.get(n)!, n === 1 ? 'due tomorrow' : `due in ${n} days`));
    if (dailyEnabled && day.startsWith(monthKey)) lines.push(...budgetLines);

    if (dailyEnabled) {
      if (day === todayStr && today.count > 0) {
        lines.push(`Today so far: ${today.count} ${today.count === 1 ? 'entry' : 'entries'}, ${formatTaka(today.spent)} spent. Anything else?`);
      } else {
        lines.push("Take a few seconds to log today's spending.");
      }
    }

    let title = 'Your daily money check-in';
    if (overdue.length || dueOnDay.length) title = overdue.length ? 'A bill is overdue' : dueOnDay.length === 1 ? `${dueOnDay[0].title} is due today` : 'Bills due today';
    else if (dueTomorrow.length) title = dueTomorrow.length === 1 ? `${dueTomorrow[0].title} is due tomorrow` : 'Bills due tomorrow';
    else if (aheadDays.length) {
      const soonest = ahead.get(aheadDays[0])!;
      title = soonest.length === 1 ? `${soonest[0].title} is due in ${aheadDays[0]} days` : `Bills due in ${aheadDays[0]} days`;
    }

    digests.push({ id: `cashbook-daily-${day}`, date: fireAt, title, body: lines.join('\n') });
    first = false;
  }
  return digests;
}
