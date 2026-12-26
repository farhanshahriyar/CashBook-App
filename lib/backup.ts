import { Directory, File, Paths } from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Transaction,
  Goal,
  getAllTransactions,
  getAllGoals,
  replaceAllData,
} from './db/queries';
import { getAllBudgets, getAllBills, getAllDebts } from './db/planner';
import { isValidDateString, type Bill, type Budget, type Debt } from './planner';
import type { UserProfile } from '../contexts/UserContext';
import { parseTheme, type ThemeChoice } from './theme';
import { isValidReminderTime, type ReminderTime } from './reminders';

// ─── Schema ─────────────────────────────────────────────────────────────────

// v1: transactions + goals. v2 adds budgets, bills and debts.
// v3 adds the theme colour and reminder time. Older files still import.
const BACKUP_VERSION = 3;

export interface BackupPreferences {
  userProfile: UserProfile | null;
  onboardingCompleted: boolean;
  biometricEnabled: boolean;
  selectedFont: string;
  pushEnabled: boolean;
  /** v1-v2 only: the weekly report is now part of the daily reminder. */
  weeklyEnabled?: boolean;
  theme?: ThemeChoice;
  reminderTime?: ReminderTime;
}

export interface CashBookBackup {
  version: number;
  exportedAt: string;
  data: {
    transactions: Transaction[];
    goals: Goal[];
    budgets?: Budget[];
    bills?: Bill[];
    debts?: Debt[];
    preferences: BackupPreferences;
  };
}

// ─── AsyncStorage Keys ──────────────────────────────────────────────────────

const AS_KEYS = {
  profile: '@cashbook_user_profile',
  onboarding: '@cashbook_onboarding_completed',
  biometric: 'cashbook_biometric_enabled',
  font: '@cashbook_selected_font',
  push: '@cashbook/notif_push_enabled',
  theme: '@cashbook/theme',
  reminderTime: '@cashbook/reminder_time',
  lastBackup: '@cashbook/last_backup_at',
} as const;

const BACKUP_FILE = /^CashBook-backup-.*\.json$|^cashbook_backup_.*\.json$/;

/** When this device last created a backup file (ISO string), or null. */
export async function getLastBackupAt(): Promise<string | null> {
  return AsyncStorage.getItem(AS_KEYS.lastBackup);
}

export async function clearLastBackupAt(): Promise<void> {
  await AsyncStorage.removeItem(AS_KEYS.lastBackup);
}

// ─── Export ─────────────────────────────────────────────────────────────────

/**
 * Reads all local data and writes a `.json` backup file to the cache directory.
 * Returns the file URI ready for sharing.
 */
export async function exportBackup(): Promise<string> {
  // 1. Read SQLite tables
  const [transactions, goals, budgets, bills, debts] = await Promise.all([
    getAllTransactions(),
    getAllGoals(),
    getAllBudgets(),
    getAllBills(),
    getAllDebts(),
  ]);

  // 2. Read AsyncStorage preferences
  const [profileStr, onboarding, biometric, font, push, theme, reminderTime] =
    await Promise.all([
      AsyncStorage.getItem(AS_KEYS.profile),
      AsyncStorage.getItem(AS_KEYS.onboarding),
      AsyncStorage.getItem(AS_KEYS.biometric),
      AsyncStorage.getItem(AS_KEYS.font),
      AsyncStorage.getItem(AS_KEYS.push),
      AsyncStorage.getItem(AS_KEYS.theme),
      AsyncStorage.getItem(AS_KEYS.reminderTime),
    ]);
  let time: ReminderTime | undefined;
  try {
    const parsed = reminderTime ? JSON.parse(reminderTime) : null;
    if (isValidReminderTime(parsed)) time = parsed;
  } catch {
    time = undefined;
  }

  const preferences: BackupPreferences = {
    userProfile: profileStr ? JSON.parse(profileStr) : null,
    onboardingCompleted: onboarding === 'true',
    biometricEnabled: biometric === 'true',
    selectedFont: font || 'Inter',
    pushEnabled: push === 'true',
    theme: parseTheme(theme),
    reminderTime: time,
  };

  // 3. Build the backup payload
  const backup: CashBookBackup = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      transactions,
      goals,
      budgets,
      bills,
      debts,
      preferences,
    },
  };

  // 4. Write to the cache directory. Older backup copies there are removed first
  //    so private financial data does not pile up on the device.
  removeOldBackupFiles();
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const fileName = `CashBook-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.json`;
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(JSON.stringify(backup, null, 2));
  await AsyncStorage.setItem(AS_KEYS.lastBackup, now.toISOString());

  return file.uri;
}

function removeOldBackupFiles(): void {
  try {
    for (const item of new Directory(Paths.cache).list()) {
      if (item instanceof File && BACKUP_FILE.test(item.name)) item.delete();
    }
  } catch {
    // Best effort only
  }
}

/**
 * Deletes the copies the app left in its cache: backups, PDF statements and
 * picked files. Files the user saved or shared elsewhere are not touched.
 */
export function removeCachedExports(): void {
  removeOldBackupFiles();
  try {
    for (const item of new Directory(Paths.cache).list()) {
      const isStatement = item instanceof File && /^CashBook-statement-.*\.pdf$/.test(item.name);
      const isWorkFolder = item instanceof Directory && ['Print', 'DocumentPicker'].includes(item.name);
      if (isStatement || isWorkFolder) item.delete();
    }
  } catch {
    // Best effort only
  }
}

// ─── Read Import File ───────────────────────────────────────────────────────

/**
 * Reads a JSON backup file from a given URI and returns the parsed content.
 */
export async function readBackupFile(fileUri: string): Promise<unknown> {
  const file = new File(fileUri);
  const content = await file.text();
  return JSON.parse(content);
}

// ─── Validation ─────────────────────────────────────────────────────────────

function isPositiveNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

function validateOptionalList(list: unknown, label: string, isValid: (item: any) => boolean): void {
  if (list === undefined) return;
  if (!Array.isArray(list) || list.some((item) => !item || typeof item !== 'object' || !isValid(item))) {
    throw new Error(`One or more ${label} in the backup file are invalid.`);
  }
}

/**
 * Validates raw parsed JSON against the CashBookBackup schema.
 * Throws a human-readable error message on failure.
 */
export function validateBackup(json: unknown): CashBookBackup {
  if (!json || typeof json !== 'object') {
    throw new Error('The selected file does not contain valid backup data.');
  }

  const obj = json as Record<string, unknown>;

  // Version check
  if (typeof obj.version !== 'number' || obj.version < 1) {
    throw new Error('Unrecognised backup version. The file may be corrupted.');
  }

  if (obj.version > BACKUP_VERSION) {
    throw new Error(
      `This backup was created by a newer version of CashBook (v${obj.version}). Please update the app first.`
    );
  }

  if (typeof obj.exportedAt !== 'string') {
    throw new Error('Missing export timestamp. The file may be corrupted.');
  }

  // Data envelope
  if (!obj.data || typeof obj.data !== 'object') {
    throw new Error('Missing data section. The file may be corrupted.');
  }

  const data = obj.data as Record<string, unknown>;

  // Transactions
  if (!Array.isArray(data.transactions)) {
    throw new Error('Missing or invalid transactions data.');
  }
  for (const tx of data.transactions) {
    const t = tx as Transaction;
    if (
      typeof tx !== 'object' ||
      !tx ||
      typeof t.id !== 'string' ||
      !['income', 'expense'].includes(t.type) ||
      !isPositiveNumber(t.amount) ||
      typeof t.category !== 'string' ||
      !isValidDateString(t.date)
    ) {
      throw new Error(
        'One or more transactions in the backup file are invalid.'
      );
    }
  }

  // Goals
  if (!Array.isArray(data.goals)) {
    throw new Error('Missing or invalid goals data.');
  }
  for (const g of data.goals) {
    const goal = g as Goal;
    if (
      typeof g !== 'object' ||
      !g ||
      typeof goal.id !== 'string' ||
      typeof goal.title !== 'string' ||
      !isPositiveNumber(goal.targetAmount) ||
      typeof goal.savedAmount !== 'number' ||
      !Number.isFinite(goal.savedAmount) ||
      goal.savedAmount < 0
    ) {
      throw new Error('One or more goals in the backup file are invalid.');
    }
  }

  // Optional v2 sections (absent in v1 backups)
  validateOptionalList(data.budgets, 'budgets', (b: any) =>
    typeof b.category === 'string' && isPositiveNumber(b.monthlyLimit));
  validateOptionalList(data.bills, 'bills', (b: any) =>
    typeof b.id === 'string' && typeof b.title === 'string' && isPositiveNumber(b.amount) &&
    typeof b.category === 'string' && isValidDateString(b.dueDate) &&
    Number.isInteger(b.anchorDay) && b.anchorDay >= 1 && b.anchorDay <= 31 &&
    ['once', 'weekly', 'monthly', 'yearly'].includes(b.frequency));
  validateOptionalList(data.debts, 'lend & borrow records', (d: any) =>
    typeof d.id === 'string' && typeof d.person === 'string' &&
    ['lent', 'borrowed'].includes(d.direction) && isPositiveNumber(d.amount) &&
    typeof d.settledAmount === 'number' && d.settledAmount >= 0 && d.settledAmount <= d.amount &&
    isValidDateString(d.date) && (d.dueDate == null || isValidDateString(d.dueDate)));

  // The same id twice would make the restore fail half way
  for (const [list, label] of [[data.transactions, 'transactions'], [data.goals, 'goals'], [data.bills, 'bills'], [data.debts, 'lend & borrow records']] as const) {
    if (!Array.isArray(list)) continue;
    const ids = list.map((item: any) => item.id);
    if (new Set(ids).size !== ids.length) throw new Error(`The backup file contains duplicate ${label}.`);
  }

  // Preferences
  if (!data.preferences || typeof data.preferences !== 'object') {
    throw new Error('Missing preferences data.');
  }
  const prefs = data.preferences as Record<string, unknown>;
  const profile = prefs.userProfile as Record<string, unknown> | null | undefined;
  if (profile != null && (typeof profile !== 'object' || typeof profile.fullName !== 'string')) {
    throw new Error('The profile in the backup file is invalid.');
  }

  return json as CashBookBackup;
}

// ─── Import ─────────────────────────────────────────────────────────────────

/**
 * Replaces all local data with the contents of a validated backup.
 */
export async function importBackup(backup: CashBookBackup): Promise<void> {
  const { preferences } = backup.data;
  // Older files may lack optional text fields; the database needs a value for them
  const transactions = backup.data.transactions.map((t) => ({ ...t, note: typeof t.note === 'string' ? t.note : '' }));
  const goals = backup.data.goals.map((g) => ({
    ...g,
    emoji: typeof g.emoji === 'string' && g.emoji ? g.emoji : '🎯',
    color: typeof g.color === 'string' && g.color ? g.color : '#18181B',
  }));

  // 1-2. Replace all SQLite rows in a single transaction (all-or-nothing)
  await replaceAllData({
    transactions,
    goals,
    budgets: backup.data.budgets ?? [],
    bills: backup.data.bills ?? [],
    debts: backup.data.debts ?? [],
  });

  // 3. Restore AsyncStorage preferences
  const writes: [string, string][] = [];

  if (preferences.userProfile) {
    writes.push([AS_KEYS.profile, JSON.stringify(preferences.userProfile)]);
  } else {
    await AsyncStorage.removeItem(AS_KEYS.profile);
  }

  writes.push([
    AS_KEYS.onboarding,
    String(preferences.onboardingCompleted),
  ]);
  // The biometric lock is not restored: the phone the backup is opened on may
  // not have a fingerprint set up, which could lock the user out.
  writes.push([AS_KEYS.font, typeof preferences.selectedFont === 'string' && preferences.selectedFont ? preferences.selectedFont : 'Inter']);
  // Older backups had a separate weekly report; either switch turns on the daily reminder
  writes.push([AS_KEYS.push, String(!!preferences.pushEnabled || !!preferences.weeklyEnabled)]);
  if (preferences.theme) writes.push([AS_KEYS.theme, JSON.stringify(parseTheme(JSON.stringify(preferences.theme)))]);
  if (isValidReminderTime(preferences.reminderTime)) writes.push([AS_KEYS.reminderTime, JSON.stringify(preferences.reminderTime)]);

  await AsyncStorage.multiSet(writes);
}
