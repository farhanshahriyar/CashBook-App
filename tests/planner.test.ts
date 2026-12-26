import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  addMonthsAnchored,
  applyBillPayment,
  billStatus,
  billsDueWithin,
  budgetCrossing,
  budgetState,
  computeBudgetStatuses,
  daysBetween,
  debtSummary,
  debtTransaction,
  isValidDateString,
  nextDueDate,
  outstanding,
  repaymentError,
  sortBillsByDue,
  spendingByCategory,
  type Bill,
  type Debt,
  type TxLike,
} from '../lib/planner';

// ─── Dates ──────────────────────────────────────────────────────────────────

test('daysBetween and addDays work across month and year ends', () => {
  assert.equal(daysBetween('2026-01-30', '2026-02-02'), 3);
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(daysBetween('2026-03-10', '2026-03-01'), -9);
  assert.equal(addDays('2026-12-28', 7), '2027-01-04');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29'); // leap year
});

test('addMonthsAnchored clamps to month end and returns to the anchor day', () => {
  assert.equal(addMonthsAnchored('2026-01-31', 1, 31), '2026-02-28');
  // Next month must go back to the 31st, not drift to the 28th
  assert.equal(addMonthsAnchored('2026-02-28', 1, 31), '2026-03-31');
  assert.equal(addMonthsAnchored('2026-04-30', 1, 31), '2026-05-31');
  assert.equal(addMonthsAnchored('2026-12-15', 1, 15), '2027-01-15');
  assert.equal(addMonthsAnchored('2028-02-29', 12, 29), '2029-02-28');
  assert.equal(addMonthsAnchored('2029-02-28', 12, 29), '2030-02-28');
  assert.equal(addMonthsAnchored('2031-02-28', 12, 29), '2032-02-29');
});

test('isValidDateString rejects impossible dates and wrong formats', () => {
  assert.equal(isValidDateString('2026-02-28'), true);
  assert.equal(isValidDateString('2026-02-30'), false);
  assert.equal(isValidDateString('2026-2-3'), false);
  assert.equal(isValidDateString('03/02/2026'), false);
  assert.equal(isValidDateString(20260101), false);
});

// ─── Budgets ────────────────────────────────────────────────────────────────

const txs: TxLike[] = [
  { type: 'expense', amount: 300, category: 'Food & Drink', date: '2026-12-01' },
  { type: 'expense', amount: 450.55, category: 'Food & Drink', date: '2026-12-31' },
  { type: 'expense', amount: 999, category: 'Food & Drink', date: '2026-11-30' }, // other month
  { type: 'income', amount: 5000, category: 'Food & Drink', date: '2026-12-05' }, // income ignored
  { type: 'expense', amount: 1200, category: 'Transport', date: '2026-12-10' },
];

test('spendingByCategory counts only expenses inside the month', () => {
  assert.deepEqual(spendingByCategory(txs, '2026-12'), { 'Food & Drink': 750.55, Transport: 1200 });
});

test('computeBudgetStatuses reports spent, remaining and state', () => {
  const [food, transport, shopping] = computeBudgetStatuses(
    [
      { category: 'Food & Drink', monthlyLimit: 1000 },
      { category: 'Transport', monthlyLimit: 1000 },
      { category: 'Shopping', monthlyLimit: 500 },
    ],
    txs,
    '2026-12'
  );
  assert.equal(food.spent, 750.55);
  assert.equal(food.remaining, 249.45);
  assert.equal(food.state, 'ok');
  assert.equal(transport.state, 'over');
  assert.equal(transport.remaining, -200);
  assert.equal(shopping.spent, 0);
  assert.equal(shopping.percent, 0);
});

test('budgetState thresholds: warning from 80%, over above 100%', () => {
  assert.equal(budgetState(79.99), 'ok');
  assert.equal(budgetState(80), 'warning');
  assert.equal(budgetState(100), 'warning');
  assert.equal(budgetState(100.01), 'over');
});

test('budgetCrossing fires once per threshold', () => {
  assert.equal(budgetCrossing(1000, 700, 850), 80);
  assert.equal(budgetCrossing(1000, 850, 900), null); // already past 80%
  assert.equal(budgetCrossing(1000, 900, 1001), 100);
  assert.equal(budgetCrossing(1000, 500, 1200), 100); // jumps both: report the bigger one
  assert.equal(budgetCrossing(1000, 1100, 1300), null); // already over
  assert.equal(budgetCrossing(0, 0, 50), null);
});

// ─── Bills ──────────────────────────────────────────────────────────────────

const bill = (over: Partial<Bill>): Bill => ({
  id: 'b1',
  title: 'Rent',
  amount: 15000,
  category: 'Housing',
  dueDate: '2026-12-05',
  anchorDay: 5,
  frequency: 'monthly',
  remind: 1,
  isActive: 1,
  lastPaidDate: null,
  ...over,
});

test('billStatus classifies by days until due', () => {
  const today = '2026-12-02';
  assert.equal(billStatus(bill({ dueDate: '2026-12-01' }), today), 'overdue');
  assert.equal(billStatus(bill({ dueDate: '2026-12-02' }), today), 'due-today');
  assert.equal(billStatus(bill({ dueDate: '2026-12-05' }), today), 'due-soon');
  assert.equal(billStatus(bill({ dueDate: '2026-12-06' }), today), 'upcoming');
  assert.equal(billStatus(bill({ isActive: 0 }), today), 'paid');
});

test('nextDueDate handles each frequency', () => {
  assert.equal(nextDueDate('2026-12-29', 'weekly', 29), '2027-01-05');
  assert.equal(nextDueDate('2026-01-31', 'monthly', 31), '2026-02-28');
  assert.equal(nextDueDate('2026-06-15', 'yearly', 15), '2027-06-15');
  assert.equal(nextDueDate('2026-06-15', 'once', 15), null);
});

test('applyBillPayment advances recurring bills and closes one-time bills', () => {
  const paidMonthly = applyBillPayment(bill({ dueDate: '2026-01-31', anchorDay: 31 }), '2026-01-30');
  assert.equal(paidMonthly.dueDate, '2026-02-28');
  assert.equal(paidMonthly.isActive, 1);
  assert.equal(paidMonthly.lastPaidDate, '2026-01-30');
  // Paying twice more returns to the 31st (no drift)
  assert.equal(applyBillPayment(paidMonthly, '2026-02-27').dueDate, '2026-03-31');

  const once = applyBillPayment(bill({ frequency: 'once' }), '2026-12-02');
  assert.equal(once.isActive, 0);
  assert.equal(once.dueDate, '2026-12-05');
});

test('sortBillsByDue puts active bills first, soonest first', () => {
  const sorted = sortBillsByDue([
    bill({ id: 'paid', isActive: 0, dueDate: '2026-01-01' }),
    bill({ id: 'late', dueDate: '2026-12-20' }),
    bill({ id: 'soon', dueDate: '2026-12-03' }),
  ]);
  assert.deepEqual(sorted.map((b) => b.id), ['soon', 'late', 'paid']);
});

test('billsDueWithin includes overdue and excludes paid / later bills', () => {
  const r = billsDueWithin(
    [
      bill({ id: 'a', dueDate: '2026-11-28', amount: 100 }), // overdue
      bill({ id: 'b', dueDate: '2026-12-09', amount: 200.1 }), // within 7 days
      bill({ id: 'c', dueDate: '2026-12-10', amount: 999 }), // 8 days away
      bill({ id: 'd', dueDate: '2026-12-03', amount: 50, isActive: 0 }), // paid
    ],
    '2026-12-02',
    7
  );
  assert.deepEqual(r, { count: 2, total: 300.1 });
});

// ─── Lend & Borrow ──────────────────────────────────────────────────────────

const debt = (over: Partial<Debt>): Debt => ({
  id: 'd1',
  person: 'Rafi',
  direction: 'lent',
  amount: 1000,
  settledAmount: 0,
  note: '',
  date: '2026-12-01',
  dueDate: null,
  ...over,
});

test('outstanding never goes negative', () => {
  assert.equal(outstanding(debt({ settledAmount: 400 })), 600);
  assert.equal(outstanding(debt({ settledAmount: 1000 })), 0);
  assert.equal(outstanding(debt({ settledAmount: 1200 })), 0);
  assert.equal(outstanding(debt({ amount: 0.3, settledAmount: 0.1 + 0.2 })), 0);
});

test('debtSummary totals open records by direction', () => {
  const s = debtSummary([
    debt({ id: '1', amount: 1000, settledAmount: 250 }),
    debt({ id: '2', direction: 'borrowed', amount: 500 }),
    debt({ id: '3', amount: 300, settledAmount: 300 }), // settled
  ]);
  assert.deepEqual(s, { owedToMe: 750, iOwe: 500, net: 250, openCount: 2 });
});

test('repaymentError blocks over-payment and settled records', () => {
  assert.equal(repaymentError(debt({ settledAmount: 600 }), 400), null);
  assert.match(repaymentError(debt({ settledAmount: 600 }), 400.01) ?? '', /more than/);
  assert.equal(repaymentError(debt({ settledAmount: 1000 }), 1), 'This record is already settled');
  assert.equal(repaymentError(debt({}), null), 'Enter a valid amount');
});

test('debtTransaction mirrors the direction of cash', () => {
  assert.equal(debtTransaction('lent', 'open', 500, 'Rafi', '2026-12-01').type, 'expense');
  assert.equal(debtTransaction('lent', 'repay', 500, 'Rafi', '2026-12-01').type, 'income');
  assert.equal(debtTransaction('borrowed', 'open', 500, 'Nila', '2026-12-01').type, 'income');
  const repaid = debtTransaction('borrowed', 'repay', 500, 'Nila', '2026-12-09');
  assert.deepEqual(repaid, { type: 'expense', amount: 500, category: 'Other', note: 'Repaid to Nila', date: '2026-12-09' });
});
