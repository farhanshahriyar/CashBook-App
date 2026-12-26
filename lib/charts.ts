// Pure data for the Home charts: weekly money in/out and the running balance.
// No React Native imports: this file is unit-tested in Node.
import { parseLocalDate } from './format';
import { addDays, daysBetween, nextDueDate, type Bill, type TxLike } from './planner';
import { roundMoney } from './money';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12" for the month containing `date`. */
export function monthKey(date: string): string {
  return date.slice(0, 7);
}

/** Moves a "YYYY-MM" key by `delta` months. */
export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthTitle(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`;
}

/** "Dec 8" */
export function shortDay(date: string): string {
  const d = parseLocalDate(date);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function monthBounds(key: string): { first: string; last: string; days: number } {
  const [y, m] = key.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  return { first: `${key}-01`, last: `${key}-${String(days).padStart(2, '0')}`, days };
}

export interface FlowWeek {
  start: string;
  end: string;
  label: string; // "Dec 8"
  income: number;
  expense: number;
  /** Active bills still to be paid in this week (from today on). */
  upcoming: number;
  isCurrent: boolean;
  isFuture: boolean;
}

/** Dates on which an active bill falls due between `from` and `to` (inclusive). */
function billDueDates(bill: Bill, from: string, to: string): string[] {
  const out: string[] = [];
  if (!bill.isActive) return out;
  let due: string | null = bill.dueDate;
  for (let guard = 0; due && due <= to && guard < 400; guard++) {
    if (due >= from) out.push(due);
    due = nextDueDate(due, bill.frequency, bill.anchorDay);
  }
  return out;
}

/**
 * The month split into 7-day blocks starting on the 1st (1–7, 8–14, 15–21,
 * 22–28, 29–end), with income and spending recorded in each block. Bills not
 * yet paid are counted as `upcoming` in the block they fall due.
 */
export function weeklyFlow(transactions: TxLike[], bills: Bill[], month: string, today: string): FlowWeek[] {
  const { days } = monthBounds(month);
  const weeks: FlowWeek[] = [];
  for (let startDay = 1; startDay <= days; startDay += 7) {
    const start = `${month}-${String(startDay).padStart(2, '0')}`;
    const end = `${month}-${String(Math.min(startDay + 6, days)).padStart(2, '0')}`;
    weeks.push({
      start,
      end,
      label: shortDay(start),
      income: 0,
      expense: 0,
      upcoming: 0,
      isCurrent: today >= start && today <= end,
      isFuture: start > today,
    });
  }
  const weekOf = (date: string) => weeks.find((w) => date >= w.start && date <= w.end);

  for (const tx of transactions) {
    const w = weekOf(tx.date);
    if (!w) continue;
    if (tx.type === 'income') w.income += tx.amount;
    else w.expense += tx.amount;
  }
  for (const bill of bills) {
    for (const due of billDueDates(bill, today, monthBounds(month).last)) {
      const w = weekOf(due);
      if (w) w.upcoming += bill.amount;
    }
  }
  for (const w of weeks) {
    w.income = roundMoney(w.income);
    w.expense = roundMoney(w.expense);
    w.upcoming = roundMoney(w.upcoming);
  }
  return weeks;
}

export interface BalancePoint {
  date: string;
  balance: number;
}

export interface BalanceSeries {
  /** One point per day, from the 1st to today (or the month's end for past months). */
  points: BalancePoint[];
  /** Balance before the month began. */
  opening: number;
  /** Number of days in the month, so the x-axis always spans the whole month. */
  daysInMonth: number;
}

/** End-of-day balance for each day of the month up to today. Future months are empty. */
export function dailyBalance(transactions: TxLike[], month: string, today: string): BalanceSeries {
  const { first, last, days } = monthBounds(month);
  const stop = today < last ? today : last;
  let opening = 0;
  const change = new Map<string, number>();
  for (const tx of transactions) {
    const signed = tx.type === 'income' ? tx.amount : -tx.amount;
    if (tx.date < first) opening += signed;
    else if (tx.date <= stop) change.set(tx.date, (change.get(tx.date) ?? 0) + signed);
  }
  const points: BalancePoint[] = [];
  if (stop >= first) {
    let running = opening;
    const count = daysBetween(first, stop) + 1;
    for (let i = 0; i < count; i++) {
      const date = addDays(first, i);
      running += change.get(date) ?? 0;
      points.push({ date, balance: roundMoney(running) });
    }
  }
  return { points, opening: roundMoney(opening), daysInMonth: days };
}

/** A tidy upper bound for an axis: 1, 2, 2.5 or 5 times a power of ten. */
export function niceCeil(value: number): number {
  if (value <= 0) return 0;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (value <= step * power) return step * power;
  }
  return 10 * power;
}

/** "45k", "1.2M", "800" for axis labels. */
export function compactTaka(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${+(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${+(abs / 1_000).toFixed(1)}k`;
  return `${sign}${Math.round(abs)}`;
}

/** A tidy axis range around the data (does not force zero), with `ticks` evenly spaced labels. */
export function niceDomain(min: number, max: number, ticks = 3): { lo: number; hi: number; step: number } {
  if (!isFinite(min) || !isFinite(max)) return { lo: 0, hi: 1, step: 0.5 };
  if (max === min) {
    const pad = Math.max(Math.abs(max) * 0.1, 100);
    min -= pad;
    max += pad;
  }
  const rawStep = (max - min) / (ticks - 1);
  const power = 10 ** Math.floor(Math.log10(rawStep));
  let step = power;
  for (const m of [1, 2, 2.5, 5, 10]) {
    step = m * power;
    if (Math.ceil(max / step) - Math.floor(min / step) <= ticks - 1) break;
  }
  const lo = Math.floor(min / step) * step;
  return { lo, hi: lo + step * (ticks - 1), step };
}

/**
 * Points along a smooth curve through `pts` (sorted by x), one every `every` px.
 * Monotone cubic (Fritsch–Carlson): the curve never overshoots the data, so it
 * cannot invent a dip or peak that did not happen.
 */
export function smoothCurve(pts: { x: number; y: number }[], every = 3): { x: number; y: number }[] {
  const n = pts.length;
  if (n < 2) return pts.slice();
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1].y - pts[i].y) / (pts[i + 1].x - pts[i].x || 1));
  const m: number[] = [d[0]];
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const h = p1.x - p0.x;
    const steps = Math.max(1, Math.round(h / every));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const y =
        (2 * t3 - 3 * t2 + 1) * p0.y + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * p1.y + (t3 - t2) * h * m[i + 1];
      out.push({ x: p0.x + t * h, y });
    }
  }
  out.push(pts[n - 1]);
  return out;
}

export interface FlowDay {
  date: string;
  income: number;
  expense: number;
  /** Active bills still to be paid on this day (from today on). */
  upcoming: number;
  /** Money spent the day before, also across a month boundary. */
  prevExpense: number;
  isToday: boolean;
  isFuture: boolean;
}

/** Every day of the month with what came in and went out, for the daily chart. */
export function dailyFlow(transactions: TxLike[], bills: Bill[], month: string, today: string): FlowDay[] {
  const { first, last, days } = monthBounds(month);
  const income = new Map<string, number>();
  const expense = new Map<string, number>();
  for (const tx of transactions) {
    const map = tx.type === 'income' ? income : expense;
    map.set(tx.date, (map.get(tx.date) ?? 0) + tx.amount);
  }
  const upcoming = new Map<string, number>();
  for (const bill of bills) {
    for (const due of billDueDates(bill, today, last)) upcoming.set(due, (upcoming.get(due) ?? 0) + bill.amount);
  }
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(first, i);
    return {
      date,
      income: roundMoney(income.get(date) ?? 0),
      expense: roundMoney(expense.get(date) ?? 0),
      upcoming: roundMoney(upcoming.get(date) ?? 0),
      prevExpense: roundMoney(expense.get(addDays(date, -1)) ?? 0),
      isToday: date === today,
      isFuture: date > today,
    };
  });
}

export interface FlowMonth {
  key: string; // "2026-12"
  income: number;
  expense: number;
  /** Active bills still to be paid in this month (from today on). */
  upcoming: number;
  /** Money spent the month before, also across a year boundary. */
  prevExpense: number;
  isCurrent: boolean;
  isFuture: boolean;
}

/** January to December of one year, for the monthly chart. */
export function monthlyFlow(transactions: TxLike[], bills: Bill[], year: number, today: string): FlowMonth[] {
  const income = new Map<string, number>();
  const expense = new Map<string, number>();
  for (const tx of transactions) {
    const map = tx.type === 'income' ? income : expense;
    map.set(monthKey(tx.date), (map.get(monthKey(tx.date)) ?? 0) + tx.amount);
  }
  const upcoming = new Map<string, number>();
  for (const bill of bills) {
    for (const due of billDueDates(bill, today, `${year}-12-31`)) {
      upcoming.set(monthKey(due), (upcoming.get(monthKey(due)) ?? 0) + bill.amount);
    }
  }
  return Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`;
    return {
      key,
      income: roundMoney(income.get(key) ?? 0),
      expense: roundMoney(expense.get(key) ?? 0),
      upcoming: roundMoney(upcoming.get(key) ?? 0),
      prevExpense: roundMoney(expense.get(shiftMonth(key, -1)) ?? 0),
      isCurrent: key === monthKey(today),
      isFuture: key > monthKey(today),
    };
  });
}
