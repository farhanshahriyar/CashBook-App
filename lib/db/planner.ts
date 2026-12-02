import { getDatabase } from './sqlite';
import type { Bill, Budget, Debt } from '../planner';
import { roundMoney } from '../money';

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ─── Budgets ────────────────────────────────────────────────────────────────

export async function getAllBudgets(): Promise<Budget[]> {
  const db = await getDatabase();
  return db.getAllAsync<Budget>('SELECT category, monthlyLimit FROM budgets ORDER BY category');
}

/** Creates or replaces the monthly limit for one category. */
export async function upsertBudget(category: string, monthlyLimit: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO budgets (category, monthlyLimit) VALUES (?, ?) ON CONFLICT(category) DO UPDATE SET monthlyLimit = excluded.monthlyLimit',
    [category, monthlyLimit]
  );
}

/** Monthly limit for one category, or null when none is set. */
export async function getBudgetLimit(category: string): Promise<number | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ monthlyLimit: number }>(
    'SELECT monthlyLimit FROM budgets WHERE category = ?',
    [category]
  );
  return row ? row.monthlyLimit : null;
}

/** Total expense in one category between two dates (inclusive). */
export async function getCategorySpent(category: string, start: string, end: string): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    "SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE type = 'expense' AND category = ? AND date BETWEEN ? AND ?",
    [category, start, end]
  );
  return row?.total ?? 0;
}

export async function deleteBudget(category: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM budgets WHERE category = ?', [category]);
}

// ─── Bills ──────────────────────────────────────────────────────────────────

export async function getAllBills(): Promise<Bill[]> {
  const db = await getDatabase();
  return db.getAllAsync<Bill>('SELECT * FROM bills ORDER BY isActive DESC, dueDate ASC');
}

export async function insertBill(bill: Omit<Bill, 'id'>): Promise<Bill> {
  const db = await getDatabase();
  const row: Bill = { ...bill, id: newId() };
  await db.runAsync(
    'INSERT INTO bills (id, title, amount, category, dueDate, anchorDay, frequency, remind, isActive, lastPaidDate) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [row.id, row.title, row.amount, row.category, row.dueDate, row.anchorDay, row.frequency, row.remind, row.isActive, row.lastPaidDate]
  );
  return row;
}

export async function updateBill(bill: Bill): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE bills SET title = ?, amount = ?, category = ?, dueDate = ?, anchorDay = ?, frequency = ?, remind = ?, isActive = ?, lastPaidDate = ? WHERE id = ?',
    [bill.title, bill.amount, bill.category, bill.dueDate, bill.anchorDay, bill.frequency, bill.remind, bill.isActive, bill.lastPaidDate, bill.id]
  );
}

export async function deleteBill(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM bills WHERE id = ?', [id]);
}

/**
 * Marks a bill paid and logs the matching expense in one database transaction,
 * so the bill can never advance without its expense being recorded (or vice versa).
 */
export async function payBillWithTransaction(
  updated: Bill,
  tx: { type: 'expense'; amount: number; category: string; note: string; date: string }
): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO transactions (id, type, amount, category, note, date) VALUES (?, ?, ?, ?, ?, ?)',
      [newId(), tx.type, tx.amount, tx.category, tx.note, tx.date]
    );
    await db.runAsync(
      'UPDATE bills SET dueDate = ?, isActive = ?, lastPaidDate = ? WHERE id = ?',
      [updated.dueDate, updated.isActive, updated.lastPaidDate, updated.id]
    );
  });
}

// ─── Lend & Borrow ──────────────────────────────────────────────────────────

export async function getAllDebts(): Promise<Debt[]> {
  const db = await getDatabase();
  return db.getAllAsync<Debt>('SELECT * FROM debts ORDER BY date DESC, id DESC');
}

type CashTx = { type: 'income' | 'expense'; amount: number; category: string; note: string; date: string };

/** Adds a debt record, plus its cash-book transaction when `tx` is given, atomically. */
export async function insertDebt(debt: Omit<Debt, 'id'>, tx: CashTx | null): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO debts (id, person, direction, amount, settledAmount, note, date, dueDate) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [newId(), debt.person, debt.direction, debt.amount, debt.settledAmount, debt.note, debt.date, debt.dueDate]
    );
    if (tx) {
      await db.runAsync(
        'INSERT INTO transactions (id, type, amount, category, note, date) VALUES (?, ?, ?, ?, ?, ?)',
        [newId(), tx.type, tx.amount, tx.category, tx.note, tx.date]
      );
    }
  });
}

export async function updateDebt(debt: Debt): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE debts SET person = ?, direction = ?, amount = ?, settledAmount = ?, note = ?, date = ?, dueDate = ? WHERE id = ?',
    [debt.person, debt.direction, debt.amount, debt.settledAmount, debt.note, debt.date, debt.dueDate, debt.id]
  );
}

/** Records a (partial) repayment, plus its cash-book transaction when `tx` is given, atomically. */
export async function repayDebt(id: string, payment: number, tx: CashTx | null): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    // MIN() keeps settledAmount from ever exceeding the original amount.
    await db.runAsync(
      'UPDATE debts SET settledAmount = MIN(amount, ROUND(settledAmount + ?, 2)) WHERE id = ?',
      [roundMoney(payment), id]
    );
    if (tx) {
      await db.runAsync(
        'INSERT INTO transactions (id, type, amount, category, note, date) VALUES (?, ?, ?, ?, ?, ?)',
        [newId(), tx.type, tx.amount, tx.category, tx.note, tx.date]
      );
    }
  });
}

export async function deleteDebt(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM debts WHERE id = ?', [id]);
}
