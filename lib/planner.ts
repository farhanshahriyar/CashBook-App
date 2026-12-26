// Pure logic for the Budgets, Bills and Lend & Borrow features.
// No React Native imports: this file is unit-tested in Node.
import { getLocalDateString, getMonthRange, parseLocalDate } from './format';
import { formatTaka, roundMoney } from './money';

// ─── Shared types ───────────────────────────────────────────────────────────

export interface TxLike {
  type: 'income' | 'expense';
  amount: number;
  category: string;
  date: string; // YYYY-MM-DD
}

export interface Budget {
  category: string;
  monthlyLimit: number;
}

export type BillFrequency = 'once' | 'weekly' | 'monthly' | 'yearly';

export interface Bill {
  id: string;
  title: string;
  amount: number;
  category: string;
  dueDate: string; // next due date, YYYY-MM-DD
  anchorDay: number; // original day of month, keeps monthly/yearly dates from drifting
  frequency: BillFrequency;
  remind: number; // 0 = off, otherwise days before the due date to start reminding (1 = the day before)
  isActive: number; // 0 once a one-time bill is paid
  lastPaidDate: string | null;
}

export type DebtDirection = 'lent' | 'borrowed';

export interface Debt {
  id: string;
  person: string;
  direction: DebtDirection; // lent = they owe me, borrowed = I owe them
  amount: number;
  settledAmount: number;
  note: string;
  date: string;
  dueDate: string | null;
}

// ─── Dates ──────────────────────────────────────────────────────────────────

/** Whole days from `from` to `to` (both YYYY-MM-DD, local). Negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const a = parseLocalDate(from);
  const b = parseLocalDate(to);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return getLocalDateString(d);
}

/** Same day-of-month `months` later, clamped to the month's last day (Jan 31 + 1 -> Feb 28/29). */
export function addMonthsAnchored(dateStr: string, months: number, anchorDay: number): string {
  const d = parseLocalDate(dateStr);
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(anchorDay, lastDay));
  return getLocalDateString(target);
}

export function isValidDateString(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseLocalDate(s);
  return getLocalDateString(d) === s;
}

// ─── Budgets ────────────────────────────────────────────────────────────────

export type BudgetState = 'ok' | 'warning' | 'over';

export interface BudgetStatus {
  category: string;
  limit: number;
  spent: number;
  remaining: number;
  percent: number; // 0..∞ (can exceed 100)
  state: BudgetState;
}

/** Warning starts at 80% of a category's limit. */
export const BUDGET_WARNING_PERCENT = 80;

export function budgetState(percent: number): BudgetState {
  if (percent > 100) return 'over';
  if (percent >= BUDGET_WARNING_PERCENT) return 'warning';
  return 'ok';
}

/** Expense totals per category for one month ("YYYY-MM"). */
export function spendingByCategory(transactions: TxLike[], monthKey: string): Record<string, number> {
  const { start, end } = getMonthRange(monthKey);
  const totals: Record<string, number> = {};
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.date < start || tx.date > end) continue;
    totals[tx.category] = roundMoney((totals[tx.category] ?? 0) + tx.amount);
  }
  return totals;
}

export function computeBudgetStatuses(
  budgets: Budget[],
  transactions: TxLike[],
  monthKey: string
): BudgetStatus[] {
  const spent = spendingByCategory(transactions, monthKey);
  return budgets.map((b) => {
    const s = spent[b.category] ?? 0;
    const percent = b.monthlyLimit > 0 ? (s / b.monthlyLimit) * 100 : 0;
    return {
      category: b.category,
      limit: b.monthlyLimit,
      spent: s,
      remaining: roundMoney(b.monthlyLimit - s),
      percent,
      state: budgetState(percent),
    };
  });
}

/**
 * Which alert, if any, an expense should trigger: it fires only when this
 * expense pushes the category across 80% or 100% of its limit.
 */
export function budgetCrossing(limit: number, spentBefore: number, spentAfter: number): 80 | 100 | null {
  if (limit <= 0) return null;
  const before = (spentBefore / limit) * 100;
  const after = (spentAfter / limit) * 100;
  if (after > 100 && before <= 100) return 100;
  if (after >= BUDGET_WARNING_PERCENT && before < BUDGET_WARNING_PERCENT) return 80;
  return null;
}

// ─── Bills ──────────────────────────────────────────────────────────────────

export type BillStatus = 'paid' | 'overdue' | 'due-today' | 'due-soon' | 'upcoming';

/** "Due soon" covers the next 3 days. */
export const BILL_DUE_SOON_DAYS = 3;

export function billStatus(bill: Pick<Bill, 'dueDate' | 'isActive'>, today: string): BillStatus {
  if (!bill.isActive) return 'paid';
  const days = daysBetween(today, bill.dueDate);
  if (days < 0) return 'overdue';
  if (days === 0) return 'due-today';
  if (days <= BILL_DUE_SOON_DAYS) return 'due-soon';
  return 'upcoming';
}

/** The due date after the current one, or null for a one-time bill. */
export function nextDueDate(
  dueDate: string,
  frequency: BillFrequency,
  anchorDay: number
): string | null {
  switch (frequency) {
    case 'weekly':
      return addDays(dueDate, 7);
    case 'monthly':
      return addMonthsAnchored(dueDate, 1, anchorDay);
    case 'yearly':
      return addMonthsAnchored(dueDate, 12, anchorDay);
    default:
      return null;
  }
}

/** Bill state after it is marked paid on `paidOn`. */
export function applyBillPayment(bill: Bill, paidOn: string): Bill {
  const next = nextDueDate(bill.dueDate, bill.frequency, bill.anchorDay);
  return next
    ? { ...bill, dueDate: next, lastPaidDate: paidOn }
    : { ...bill, isActive: 0, lastPaidDate: paidOn };
}

/** Active bills, soonest due first. */
export function sortBillsByDue(bills: Bill[]): Bill[] {
  return [...bills].sort((a, b) => {
    if (a.isActive !== b.isActive) return b.isActive - a.isActive;
    return a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title);
  });
}

/** Total of active bills due from today up to `days` ahead, plus anything overdue. */
export function billsDueWithin(bills: Bill[], today: string, days: number): { count: number; total: number } {
  let count = 0;
  let total = 0;
  for (const b of bills) {
    if (!b.isActive) continue;
    if (daysBetween(today, b.dueDate) <= days) {
      count += 1;
      total = roundMoney(total + b.amount);
    }
  }
  return { count, total };
}

// ─── Lend & Borrow ──────────────────────────────────────────────────────────

export function outstanding(debt: Pick<Debt, 'amount' | 'settledAmount'>): number {
  return Math.max(roundMoney(debt.amount - debt.settledAmount), 0);
}

export function isSettled(debt: Pick<Debt, 'amount' | 'settledAmount'>): boolean {
  return outstanding(debt) === 0;
}

export function debtSummary(debts: Debt[]): { owedToMe: number; iOwe: number; net: number; openCount: number } {
  let owedToMe = 0;
  let iOwe = 0;
  let openCount = 0;
  for (const d of debts) {
    const left = outstanding(d);
    if (left === 0) continue;
    openCount += 1;
    if (d.direction === 'lent') owedToMe = roundMoney(owedToMe + left);
    else iOwe = roundMoney(iOwe + left);
  }
  return { owedToMe, iOwe, net: roundMoney(owedToMe - iOwe), openCount };
}

/** Validation message for a repayment, or null when it is allowed. */
export function repaymentError(debt: Pick<Debt, 'amount' | 'settledAmount'>, payment: number | null): string | null {
  if (payment === null) return 'Enter a valid amount';
  const left = outstanding(debt);
  if (left === 0) return 'This record is already settled';
  if (payment > left) return `Amount is more than the ${formatTaka(left)} still outstanding`;
  return null;
}

/** The cash-book transaction that mirrors money moving for a debt, if the user wants one. */
export function debtTransaction(
  direction: DebtDirection,
  event: 'open' | 'repay',
  amount: number,
  person: string,
  date: string
): { type: 'income' | 'expense'; amount: number; category: string; note: string; date: string } {
  // Lending money out and repaying a loan are cash leaving; the reverse is cash coming in.
  const cashOut = (direction === 'lent' && event === 'open') || (direction === 'borrowed' && event === 'repay');
  const label =
    direction === 'lent'
      ? event === 'open' ? `Lent to ${person}` : `Repaid by ${person}`
      : event === 'open' ? `Borrowed from ${person}` : `Repaid to ${person}`;
  return { type: cashOut ? 'expense' : 'income', amount, category: 'Other', note: label, date };
}
