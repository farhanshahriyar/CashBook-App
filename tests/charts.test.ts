import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compactTaka, dailyBalance, dailyFlow, monthlyFlow, niceCeil, niceDomain, shiftMonth, smoothCurve, weeklyFlow } from '../lib/charts';
import type { Bill, TxLike } from '../lib/planner';

const tx = (date: string, type: 'income' | 'expense', amount: number): TxLike => ({ date, type, amount, category: 'Other' });
const bill = (over: Partial<Bill>): Bill => ({
  id: 'b1', title: 'Rent', amount: 1000, category: 'Housing', dueDate: '2026-12-20', anchorDay: 20,
  frequency: 'monthly', remind: 1, isActive: 1, lastPaidDate: null, ...over,
});

test('weeklyFlow splits the month into blocks from the 1st', () => {
  const weeks = weeklyFlow(
    [tx('2026-11-30', 'income', 999), tx('2026-12-01', 'income', 500), tx('2026-12-09', 'expense', 200), tx('2026-12-09', 'income', 40000)],
    [bill({}), bill({ id: 'w', amount: 50, frequency: 'weekly', dueDate: '2026-12-15' }), bill({ id: 'old', isActive: 0 })],
    '2026-12',
    '2026-12-13',
  );
  assert.deepEqual(weeks.map((w) => w.label), ['Dec 1', 'Dec 8', 'Dec 15', 'Dec 22', 'Dec 29']);
  assert.equal(weeks[4].end, '2026-12-31');
  assert.equal(weeks[0].income, 500); // November is left out
  assert.equal(weeks[1].income, 40000);
  assert.equal(weeks[1].expense, 200);
  assert.ok(weeks[1].isCurrent && !weeks[1].isFuture);
  assert.ok(weeks[2].isFuture);
  assert.equal(weeks[2].upcoming, 1050); // rent on the 20th + weekly bill on the 15th
  assert.equal(weeks[3].upcoming, 50);
  assert.equal(weeks[4].upcoming, 50);
});

test('dailyBalance runs from the opening balance up to today', () => {
  const s = dailyBalance([tx('2026-11-20', 'income', 1000), tx('2026-12-03', 'expense', 300), tx('2026-12-05', 'income', 50)], '2026-12', '2026-12-05');
  assert.equal(s.opening, 1000);
  assert.equal(s.daysInMonth, 31);
  assert.deepEqual(s.points.map((p) => p.balance), [1000, 1000, 700, 700, 750]);
  assert.equal(dailyBalance([], '2027-01', '2026-12-05').points.length, 0);
  assert.equal(dailyBalance([], '2026-11', '2026-12-05').points.length, 30);
});

test('axis helpers', () => {
  assert.equal(niceCeil(43000), 50000);
  assert.equal(niceCeil(1800), 2000);
  assert.equal(niceCeil(0), 0);
  assert.equal(compactTaka(46000), '46k');
  assert.equal(compactTaka(1250), '1.3k');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
});

test('niceDomain fits the data without forcing zero', () => {
  const d = niceDomain(3875, 5000);
  assert.ok(d.lo <= 3875 && d.hi >= 5000 && d.lo > 0, JSON.stringify(d));
  assert.equal(d.hi - d.lo, d.step * 2);
  const flat = niceDomain(1000, 1000);
  assert.ok(flat.lo < 1000 && flat.hi > 1000);
});

test('smoothCurve passes through the data and never overshoots', () => {
  const pts = [{ x: 0, y: 10 }, { x: 10, y: 10 }, { x: 20, y: 40 }, { x: 30, y: 40 }, { x: 40, y: 0 }];
  const c = smoothCurve(pts, 1);
  for (const p of pts) assert.ok(c.some((q) => Math.abs(q.x - p.x) < 1e-9 && Math.abs(q.y - p.y) < 1e-9));
  for (const q of c) assert.ok(q.y >= -1e-9 && q.y <= 40 + 1e-9, `overshoot at ${q.x}: ${q.y}`);
  // flat stretches stay flat
  assert.ok(c.filter((q) => q.x <= 10).every((q) => Math.abs(q.y - 10) < 1e-9));
});

test('dailyFlow gives every day and the day before it, across months', () => {
  const days = dailyFlow(
    [tx('2026-11-30', 'expense', 300), tx('2026-12-01', 'expense', 100), tx('2026-12-01', 'expense', 20), tx('2026-12-02', 'income', 500)],
    [bill({})],
    '2026-12',
    '2026-12-13',
  );
  assert.equal(days.length, 31);
  assert.equal(days[0].expense, 120);
  assert.equal(days[0].prevExpense, 300); // Nov 30
  assert.equal(days[1].expense, 0);
  assert.equal(days[1].income, 500);
  assert.equal(days[1].prevExpense, 120);
  assert.equal(days[19].upcoming, 1000); // rent on Dec 20
  assert.ok(days[12].isToday && !days[12].isFuture && days[13].isFuture);
});

test('monthlyFlow totals each month and remembers the month before, across years', () => {
  const months = monthlyFlow(
    [tx('2025-12-15', 'expense', 900), tx('2026-01-02', 'expense', 100), tx('2026-01-30', 'expense', 50), tx('2026-12-09', 'income', 500)],
    [bill({})],
    2026,
    '2026-12-13',
  );
  assert.equal(months.length, 12);
  assert.equal(months[0].expense, 150);
  assert.equal(months[0].prevExpense, 900); // December 2025
  assert.equal(months[1].prevExpense, 150);
  assert.equal(months[11].income, 500);
  assert.equal(months[11].upcoming, 1000);
  assert.ok(months[11].isCurrent && !months[11].isFuture);
});
