"""Runs CashBook's real SQL (extracted from the TypeScript sources) against SQLite.
Usage: python -I tests/db_sql_check.py <project root>   (run from the project root: python -I tests/db_sql_check.py .)"""
import re, sqlite3, sys, pathlib

root = pathlib.Path(sys.argv[1])
sqlite_ts = (root / 'lib/db/sqlite.ts').read_text(encoding='utf-8')
planner_ts = (root / 'lib/db/planner.ts').read_text(encoding='utf-8')
queries_ts = (root / 'lib/db/queries.ts').read_text(encoding='utf-8')

base_schema = re.search(r"execAsync\(`(\s*CREATE TABLE IF NOT EXISTS transactions.*?)`\);", sqlite_ts, re.S).group(1)
planner_schema = re.search(r"PLANNER_SCHEMA = `(.*?)`;", sqlite_ts, re.S).group(1)
color_migration = "ALTER TABLE goals ADD COLUMN color TEXT NOT NULL DEFAULT '#6C63FF';"

def sql(src, startswith):
    for m in re.finditer(r"'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\"", src):
        s = m.group(1) or m.group(2)
        if s and s.startswith(startswith):
            return s
    raise AssertionError('SQL not found: ' + startswith)

UPSERT = sql(planner_ts, 'INSERT INTO budgets (category, monthlyLimit) VALUES (?, ?) ON CONFLICT')
REPAY = sql(planner_ts, 'UPDATE debts SET settledAmount = MIN(')
SPENT = sql(planner_ts, 'SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE type = ')
CLEAR = sql(queries_ts, 'DELETE FROM transactions; DELETE FROM goals; DELETE FROM budgets')
CONTRIB = sql(queries_ts, 'UPDATE goals SET savedAmount = MIN(')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS ' if cond else 'FAIL ') + name)

db = sqlite3.connect(':memory:', isolation_level=None)

# 1. Existing (v0.9) database: base schema + the old color migration, with a row in it
db.executescript(base_schema)
try:
    db.execute(color_migration)
except sqlite3.OperationalError:
    pass
db.execute("INSERT INTO transactions VALUES ('t-old','expense',50,'Food & Drink','tea','2026-11-30')")
db.execute("INSERT INTO goals (id,title,targetAmount,savedAmount,emoji) VALUES ('g1','Laptop',1000,100,'💻')")

# 2. App upgrade: run the full startup sequence twice (it runs on every launch)
for _ in range(2):
    db.executescript(base_schema)
    try:
        db.execute(color_migration)
    except sqlite3.OperationalError:
        pass
    db.executescript(planner_schema)
tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
check('startup migration is idempotent and adds budgets/bills/debts', {'transactions','goals','budgets','bills','debts'} <= tables)
check('existing rows survive the upgrade untouched',
      db.execute("SELECT note FROM transactions WHERE id='t-old'").fetchone() == ('tea',) and
      db.execute("SELECT savedAmount, color FROM goals WHERE id='g1'").fetchone() == (100, '#6C63FF'))
cols = [r[1] for r in db.execute('PRAGMA table_info(transactions)')]
check('existing transactions table schema unchanged', cols == ['id','type','amount','category','note','date'])

# 3. Budgets upsert
db.execute(UPSERT, ('Transport', 2000))
db.execute(UPSERT, ('Transport', 2500))
check('budget upsert replaces the limit instead of duplicating', db.execute('SELECT COUNT(*), MAX(monthlyLimit) FROM budgets').fetchone() == (1, 2500))
try:
    db.execute(UPSERT, ('Food & Drink', 0)); ok = False
except sqlite3.IntegrityError:
    ok = True
check('CHECK constraint rejects a zero budget', ok)

# 4. Category spending query used for budget alerts
db.executemany('INSERT INTO transactions VALUES (?,?,?,?,?,?)', [
    ('t1','expense',300,'Transport','','2026-12-01'),
    ('t2','expense',200.5,'Transport','','2026-12-31'),
    ('t3','expense',999,'Transport','','2027-01-01'),
    ('t4','income',5000,'Transport','','2026-12-05'),
])
check('category spend counts only that month\'s expenses', db.execute(SPENT, ('Transport','2026-12-01','2026-12-31')).fetchone()[0] == 500.5)

# 5. Bills constraints
try:
    db.execute("INSERT INTO bills (id,title,amount,category,dueDate,anchorDay,frequency) VALUES ('b','x',10,'Other','2026-12-01',1,'daily')"); ok = False
except sqlite3.IntegrityError:
    ok = True
check('bills reject an unknown frequency', ok)
db.execute("INSERT INTO bills (id,title,amount,category,dueDate,anchorDay,frequency) VALUES ('b1','Rent',15000,'Housing','2026-12-05',5,'monthly')")
check('bill defaults: remind=1, isActive=1', db.execute("SELECT remind,isActive,lastPaidDate FROM bills WHERE id='b1'").fetchone() == (1,1,None))
# The reminder window (days before due) is stored in the existing remind column: no schema change
db.execute("UPDATE bills SET remind=7 WHERE id='b1'")
check('bill remind column stores a reminder window (7 days)', db.execute("SELECT remind FROM bills WHERE id='b1'").fetchone()[0] == 7)
db.execute("UPDATE bills SET remind=1 WHERE id='b1'")

# 6. Debt repayment is clamped and rounded
db.execute("INSERT INTO debts (id,person,direction,amount,date) VALUES ('d1','Rafi','lent',1000,'2026-12-01')")
db.execute(REPAY, (333.33, 'd1')); db.execute(REPAY, (333.33, 'd1'))
check('partial repayments accumulate with 2-decimal rounding', db.execute("SELECT settledAmount FROM debts WHERE id='d1'").fetchone()[0] == 666.66)
db.execute(REPAY, (5000, 'd1'))
check('repayment can never exceed the amount owed', db.execute("SELECT settledAmount FROM debts WHERE id='d1'").fetchone()[0] == 1000)
try:
    db.execute("INSERT INTO debts (id,person,direction,amount,date) VALUES ('d2','X','gift',10,'2026-12-01')"); ok = False
except sqlite3.IntegrityError:
    ok = True
check('debts reject an unknown direction', ok)

# 7. Goal contribution clamp (existing behaviour, regression)
db.execute(CONTRIB, (5000, 'g1'))
check('goal contribution is clamped to the target (regression)', db.execute("SELECT savedAmount FROM goals WHERE id='g1'").fetchone()[0] == 1000)

# 8. Atomic restore: a failing insert must roll back the wipe (old code lost all data here)
before = db.execute('SELECT COUNT(*) FROM transactions').fetchone()[0]
try:
    db.execute('BEGIN')
    for stmt in CLEAR.split(';'):
        if stmt.strip():
            db.execute(stmt)
    db.execute("INSERT INTO transactions VALUES ('n1','expense',5,'Other','','2026-12-01')")
    db.execute("INSERT INTO goals (id,title,targetAmount,savedAmount,emoji,color) VALUES ('n2','Bad',1,0,'x',NULL)")  # NOT NULL fails
    db.execute('COMMIT')
except sqlite3.IntegrityError:
    db.execute('ROLLBACK')
check('failed restore rolls back and keeps existing data', db.execute('SELECT COUNT(*) FROM transactions').fetchone()[0] == before)

# 9. Clear all data empties every table
for s in CLEAR.split(';'):
    if s.strip():
        db.execute(s)
counts = [db.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in ['transactions','goals','budgets','bills','debts']]
check('Clear All Data empties all five tables', counts == [0,0,0,0,0])

failed = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
