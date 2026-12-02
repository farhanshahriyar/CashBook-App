import { test } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';

// lib/backup.ts imports native Expo modules; replace them with inert stubs so the
// pure validateBackup() can be tested in Node.
const stubs: Record<string, unknown> = {
  'expo-file-system': { File: class {}, Paths: {} },
  'expo-sqlite': { openDatabaseAsync: async () => ({}) },
  '@react-native-async-storage/async-storage': { default: {} },
};
const originalLoad = (Module as any)._load;
(Module as any)._load = function (request: string, ...rest: unknown[]) {
  if (request in stubs) return stubs[request];
  return originalLoad.call(this, request, ...rest);
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { validateBackup } = require('../lib/backup') as typeof import('../lib/backup');

const v1 = () => ({
  version: 1,
  exportedAt: '2026-12-01T10:00:00.000Z',
  data: {
    transactions: [{ id: 't1', type: 'expense', amount: 120, category: 'Transport', note: '', date: '2026-12-01' }],
    goals: [{ id: 'g1', title: 'Laptop', targetAmount: 80000, savedAmount: 5000, emoji: '💻', color: '#16A34A' }],
    preferences: { userProfile: null, onboardingCompleted: true, biometricEnabled: false, selectedFont: 'Inter', pushEnabled: false, weeklyEnabled: false },
  },
});

const v2 = () => ({
  ...v1(),
  version: 2,
  data: {
    ...v1().data,
    budgets: [{ category: 'Transport', monthlyLimit: 2000 }],
    bills: [{ id: 'b1', title: 'Rent', amount: 15000, category: 'Housing', dueDate: '2026-12-05', anchorDay: 5, frequency: 'monthly', remind: 1, isActive: 1, lastPaidDate: null }],
    debts: [{ id: 'd1', person: 'Rafi', direction: 'lent', amount: 500, settledAmount: 100, note: '', date: '2026-12-01', dueDate: null }],
  },
});

test('accepts v1 backups (older app versions) and v2 backups', () => {
  assert.equal(validateBackup(v1()).version, 1);
  const b = validateBackup(v2());
  assert.equal(b.data.bills?.length, 1);
});

test('rejects backups from a newer app version', () => {
  assert.throws(() => validateBackup({ ...v2(), version: 3 }), /newer version/);
});

test('rejects invalid transactions the old validator let through', () => {
  for (const bad of [
    { amount: -5 }, // negative amount would corrupt balances
    { amount: 0 },
    { date: '2026-13-40' }, // impossible date
    { date: '01/12/2026' },
    { type: 'transfer' },
  ]) {
    const b = v1();
    Object.assign(b.data.transactions[0], bad);
    assert.throws(() => validateBackup(b), /transactions/, JSON.stringify(bad));
  }
});

test('rejects invalid v2 sections', () => {
  const badBill = v2();
  (badBill.data.bills[0] as any).frequency = 'daily';
  assert.throws(() => validateBackup(badBill), /bills/);

  const badDebt = v2();
  badDebt.data.debts[0].settledAmount = 600; // more than the 500 lent
  assert.throws(() => validateBackup(badDebt), /lend & borrow/);

  const badBudget = v2();
  badBudget.data.budgets[0].monthlyLimit = 0;
  assert.throws(() => validateBackup(badBudget), /budgets/);
});

test('rejects non-backup JSON', () => {
  assert.throws(() => validateBackup(null), /valid backup/);
  assert.throws(() => validateBackup({ version: 1 }), /timestamp/);
  assert.throws(() => validateBackup([]), /version/);
});
