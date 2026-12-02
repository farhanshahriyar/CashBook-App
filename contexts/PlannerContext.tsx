import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getAllBudgets,
  upsertBudget,
  deleteBudget,
  getAllBills,
  insertBill,
  updateBill,
  deleteBill,
  payBillWithTransaction,
  getAllDebts,
  insertDebt,
  updateDebt,
  repayDebt,
  deleteDebt,
} from '../lib/db/planner';
import {
  applyBillPayment,
  computeBudgetStatuses,
  debtTransaction,
  type Bill,
  type Budget,
  type BudgetStatus,
  type Debt,
} from '../lib/planner';
import { getLocalDateString, getMonthKey } from '../lib/format';
import { scheduleBillReminder, cancelBillReminder } from '../lib/notifications';
import { useFinance } from './FinanceContext';

export type BillInput = Omit<Bill, 'id' | 'isActive' | 'lastPaidDate' | 'anchorDay'>;
export type DebtInput = Omit<Debt, 'id' | 'settledAmount'>;

interface PlannerContextType {
  budgets: Budget[];
  bills: Bill[];
  debts: Debt[];
  loading: boolean;
  /** Budget progress for the current month, computed from transactions. */
  budgetStatuses: BudgetStatus[];
  refreshPlanner: () => Promise<void>;
  resyncBillReminders: () => Promise<void>;
  setBudget: (category: string, monthlyLimit: number) => Promise<void>;
  removeBudget: (category: string) => Promise<void>;
  addBill: (input: BillInput) => Promise<void>;
  editBill: (bill: Bill) => Promise<void>;
  removeBill: (id: string) => Promise<void>;
  /** Logs the expense and moves the bill to its next due date (or closes a one-time bill). */
  payBill: (bill: Bill) => Promise<void>;
  addDebt: (input: DebtInput, recordInCashBook: boolean) => Promise<void>;
  editDebt: (debt: Debt) => Promise<void>;
  removeDebt: (id: string) => Promise<void>;
  recordRepayment: (debt: Debt, amount: number, recordInCashBook: boolean) => Promise<void>;
}

const PlannerContext = createContext<PlannerContextType | null>(null);

/** Reminder scheduling must never block or break saving data. */
async function syncBillReminder(bill: Bill): Promise<void> {
  try {
    if (bill.isActive && bill.remind) await scheduleBillReminder(bill);
    else await cancelBillReminder(bill.id);
  } catch (err) {
    console.warn('Bill reminder scheduling failed:', err);
  }
}

export function PlannerProvider({ children }: { children: React.ReactNode }) {
  const { transactions, refresh: refreshFinance } = useFinance();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshPlanner = useCallback(async () => {
    try {
      const [b, bl, d] = await Promise.all([getAllBudgets(), getAllBills(), getAllDebts()]);
      setBudgets(b);
      setBills(bl);
      setDebts(d);
    } catch (err) {
      console.error('PlannerContext refresh error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPlanner();
  }, [refreshPlanner]);

  /** Re-schedules every bill reminder from the database (used after a backup restore). */
  const resyncBillReminders = useCallback(async () => {
    const all = await getAllBills();
    for (const bill of all) await syncBillReminder(bill);
  }, []);

  const budgetStatuses = useMemo(
    () => computeBudgetStatuses(budgets, transactions, getMonthKey()),
    [budgets, transactions]
  );

  const setBudget = useCallback(async (category: string, monthlyLimit: number) => {
    await upsertBudget(category, monthlyLimit);
    await refreshPlanner();
  }, [refreshPlanner]);

  const removeBudget = useCallback(async (category: string) => {
    await deleteBudget(category);
    await refreshPlanner();
  }, [refreshPlanner]);

  const addBill = useCallback(async (input: BillInput) => {
    const anchorDay = Number(input.dueDate.split('-')[2]);
    const created = await insertBill({ ...input, anchorDay, isActive: 1, lastPaidDate: null });
    await syncBillReminder(created);
    await refreshPlanner();
  }, [refreshPlanner]);

  const editBill = useCallback(async (bill: Bill) => {
    // Editing the due date re-anchors monthly/yearly repeats to the new day.
    const updated = { ...bill, anchorDay: Number(bill.dueDate.split('-')[2]) };
    await updateBill(updated);
    await syncBillReminder(updated);
    await refreshPlanner();
  }, [refreshPlanner]);

  const removeBill = useCallback(async (id: string) => {
    await deleteBill(id);
    await cancelBillReminder(id).catch(() => undefined);
    await refreshPlanner();
  }, [refreshPlanner]);

  const payBill = useCallback(async (bill: Bill) => {
    const today = getLocalDateString();
    const updated = applyBillPayment(bill, today);
    await payBillWithTransaction(updated, {
      type: 'expense',
      amount: bill.amount,
      category: bill.category,
      note: `${bill.title}\nBill payment`,
      date: today,
    });
    await syncBillReminder(updated);
    await Promise.all([refreshPlanner(), refreshFinance()]);
  }, [refreshPlanner, refreshFinance]);

  const addDebt = useCallback(async (input: DebtInput, recordInCashBook: boolean) => {
    const tx = recordInCashBook
      ? debtTransaction(input.direction, 'open', input.amount, input.person, input.date)
      : null;
    await insertDebt({ ...input, settledAmount: 0 }, tx);
    await Promise.all([refreshPlanner(), recordInCashBook ? refreshFinance() : Promise.resolve()]);
  }, [refreshPlanner, refreshFinance]);

  const editDebt = useCallback(async (debt: Debt) => {
    await updateDebt({ ...debt, settledAmount: Math.min(debt.settledAmount, debt.amount) });
    await refreshPlanner();
  }, [refreshPlanner]);

  const removeDebt = useCallback(async (id: string) => {
    await deleteDebt(id);
    await refreshPlanner();
  }, [refreshPlanner]);

  const recordRepayment = useCallback(async (debt: Debt, amount: number, recordInCashBook: boolean) => {
    const tx = recordInCashBook
      ? debtTransaction(debt.direction, 'repay', amount, debt.person, getLocalDateString())
      : null;
    await repayDebt(debt.id, amount, tx);
    await Promise.all([refreshPlanner(), recordInCashBook ? refreshFinance() : Promise.resolve()]);
  }, [refreshPlanner, refreshFinance]);

  return (
    <PlannerContext.Provider
      value={{
        budgets,
        bills,
        debts,
        loading,
        budgetStatuses,
        refreshPlanner,
        resyncBillReminders,
        setBudget,
        removeBudget,
        addBill,
        editBill,
        removeBill,
        payBill,
        addDebt,
        editDebt,
        removeDebt,
        recordRepayment,
      }}
    >
      {children}
    </PlannerContext.Provider>
  );
}

export function usePlanner(): PlannerContextType {
  const ctx = useContext(PlannerContext);
  if (!ctx) throw new Error('usePlanner must be used within PlannerProvider');
  return ctx;
}
