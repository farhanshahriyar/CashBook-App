import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export const PLANNER_SCHEMA = `
  CREATE TABLE IF NOT EXISTS budgets (
    category TEXT PRIMARY KEY,
    monthlyLimit REAL NOT NULL CHECK(monthlyLimit > 0)
  );

  CREATE TABLE IF NOT EXISTS bills (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    amount REAL NOT NULL CHECK(amount > 0),
    category TEXT NOT NULL,
    dueDate TEXT NOT NULL,
    anchorDay INTEGER NOT NULL,
    frequency TEXT NOT NULL CHECK(frequency IN ('once', 'weekly', 'monthly', 'yearly')),
    remind INTEGER NOT NULL DEFAULT 1,
    isActive INTEGER NOT NULL DEFAULT 1,
    lastPaidDate TEXT
  );

  CREATE TABLE IF NOT EXISTS debts (
    id TEXT PRIMARY KEY,
    person TEXT NOT NULL,
    direction TEXT NOT NULL CHECK(direction IN ('lent', 'borrowed')),
    amount REAL NOT NULL CHECK(amount > 0),
    settledAmount REAL NOT NULL DEFAULT 0 CHECK(settledAmount >= 0),
    note TEXT DEFAULT '',
    date TEXT NOT NULL,
    dueDate TEXT
  );
`;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = SQLite.openDatabaseAsync('cashbook.db', {
    enableChangeListener: true,
  }).then(async (database) => {
    await database.execAsync(`
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
        amount REAL NOT NULL,
        category TEXT NOT NULL,
        note TEXT DEFAULT '',
        date TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS goals (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        targetAmount REAL NOT NULL,
        savedAmount REAL NOT NULL DEFAULT 0,
        emoji TEXT DEFAULT '🎯',
        color TEXT NOT NULL DEFAULT '#6C63FF'
      );
    `);
    // Migration: add color column if it doesn't exist (for existing databases).
    // Checks first instead of letting SQLite throw "duplicate column" on every launch.
    try {
      const goalColumns = await database.getAllAsync<{ name: string }>('PRAGMA table_info(goals)');
      if (!goalColumns.some((c) => c.name === 'color')) {
        await database.execAsync(`
          ALTER TABLE goals ADD COLUMN color TEXT NOT NULL DEFAULT '#6C63FF';
        `);
      }
    } catch (e) {
      console.warn('Goal color migration failed:', e);
    }

    // New feature tables (Budgets, Bills, Lend & Borrow). Additive only:
    // existing tables and rows are never altered by this block.
    await database.execAsync(PLANNER_SCHEMA);

    return database;
  });

  return dbPromise;
}
