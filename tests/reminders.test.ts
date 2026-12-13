import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDigests, describeRemind, formatReminderTime, parseReminderTime, remindDays, shiftReminderTime, DEFAULT_REMINDER_TIME } from '../lib/reminders';
import type { Bill, BudgetStatus } from '../lib/planner';

const bill = (over: Partial<Bill>): Bill => ({
  id: 'b1', title: 'Rent', amount: 15000, category: 'Housing', dueDate: '2026-12-14', anchorDay: 14,
  frequency: 'monthly', remind: 1, isActive: 1, lastPaidDate: null, ...over,
});
const food: BudgetStatus = { category: 'Food & Drink', limit: 1000, spent: 850, remaining: 150, percent: 85, state: 'warning' };
const now = new Date(2026, 11, 12, 13, 0); // 12 Dec 2026, 1 PM
const base = { now, time: { hour: 20, minute: 0 }, dailyEnabled: true, bills: [] as Bill[], budgets: [] as BudgetStatus[], today: { count: 0, spent: 0 }, days: 7 };

test('reminder time helpers', () => {
  assert.equal(formatReminderTime({ hour: 20, minute: 5 }), '8:05 PM');
  assert.equal(formatReminderTime({ hour: 0, minute: 0 }), '12:00 AM');
  assert.equal(formatReminderTime({ hour: 12, minute: 30 }), '12:30 PM');
  assert.deepEqual(shiftReminderTime({ hour: 23, minute: 30 }, 60), { hour: 0, minute: 30 });
  assert.deepEqual(shiftReminderTime({ hour: 0, minute: 0 }, -5), { hour: 23, minute: 55 });
  assert.deepEqual(parseReminderTime('{"hour":7,"minute":15}'), { hour: 7, minute: 15 });
  assert.deepEqual(parseReminderTime('{"hour":25,"minute":0}'), DEFAULT_REMINDER_TIME);
  assert.deepEqual(parseReminderTime('junk'), DEFAULT_REMINDER_TIME);
});

test('exactly one notification per day, at the chosen time, starting today if it has not passed', () => {
  const d = buildDigests(base);
  assert.equal(d.length, 8); // today + 7 days
  assert.equal(new Set(d.map((x) => x.id)).size, d.length);
  assert.equal(d[0].date.getDate(), 12);
  assert.equal(d[0].date.getHours(), 20);
  assert.ok(d.every((x) => x.date.getMinutes() === 0));

  const late = buildDigests({ ...base, now: new Date(2026, 11, 12, 21, 0) });
  assert.equal(late[0].date.getDate(), 13, "today's time has passed");
});

test('bills appear the day before and on the day; recurring bills repeat', () => {
  const d = buildDigests({ ...base, days: 10, bills: [bill({ frequency: 'weekly', dueDate: '2026-12-14' })] });
  const byDay = (n: number) => d.find((x) => x.date.getDate() === n)!;
  assert.equal(byDay(13).title, 'Rent is due tomorrow');
  assert.equal(byDay(14).title, 'Rent is due today');
  assert.match(byDay(14).body, /Rent ৳15,000 is due today/);
  assert.equal(byDay(15).title, 'Your daily money check-in');
  assert.equal(byDay(21).title, 'Rent is due today', 'weekly bill comes back a week later');
});

test('reminder off: only days when a bill needs attention get a notification', () => {
  const d = buildDigests({ ...base, dailyEnabled: false, bills: [bill({})] });
  assert.deepEqual(d.map((x) => x.date.getDate()), [13, 14]);
  assert.ok(!d.some((x) => /log today/.test(x.body)));
  assert.deepEqual(buildDigests({ ...base, dailyEnabled: false }), []);
});

test('bills with reminders off or already paid are left out; overdue bills are mentioned once', () => {
  assert.ok(buildDigests({ ...base, bills: [bill({ remind: 0 }), bill({ id: 'b2', isActive: 0 })] }).every((x) => x.title === 'Your daily money check-in'));
  const d = buildDigests({ ...base, bills: [bill({ dueDate: '2026-12-05', frequency: 'once' })] });
  assert.equal(d[0].title, 'A bill is overdue');
  assert.match(d[0].body, /Rent ৳15,000 is overdue/);
  assert.equal(d[1].title, 'Your daily money check-in');
});

test("budgets and today's entries are summarised; budgets only this month", () => {
  const d = buildDigests({ ...base, days: 25, budgets: [food], today: { count: 2, spent: 450 } });
  assert.match(d[0].body, /Food & Drink: 85% of budget used/);
  assert.match(d[0].body, /Today so far: 2 entries, ৳450 spent/);
  assert.match(d[1].body, /log today's spending/);
  const january = d.find((x) => x.date.getMonth() === 0)!;
  assert.ok(!/budget/.test(january.body));
});

test('each bill can start reminding a chosen number of days before', () => {
  const digests = buildDigests({ ...base, days: 10, bills: [bill({ dueDate: '2026-12-18', anchorDay: 18, remind: 3 })] });
  const byDay = (d: string) => digests.find((x) => x.id === `cashbook-daily-${d}`)!;
  assert.ok(!byDay('2026-12-14').body.includes('Rent'));
  assert.equal(byDay('2026-12-15').title, 'Rent is due in 3 days');
  assert.match(byDay('2026-12-16').body, /Rent ৳15,000 is due in 2 days/);
  assert.equal(byDay('2026-12-17').title, 'Rent is due tomorrow');
  assert.equal(byDay('2026-12-18').title, 'Rent is due today');
  assert.ok(!byDay('2026-12-19').body.includes('Rent'));
  // 1 (the old "on") still means the day before and the day itself
  const one = buildDigests({ ...base, days: 10, bills: [bill({ dueDate: '2026-12-18', anchorDay: 18, remind: 1 })] });
  assert.ok(!one.find((x) => x.id === 'cashbook-daily-2026-12-16')!.body.includes('Rent'));
  assert.equal(one.find((x) => x.id === 'cashbook-daily-2026-12-17')!.title, 'Rent is due tomorrow');
  assert.equal(remindDays(0), 0);
  assert.equal(describeRemind(7), 'every day from 1 week before until the day');
});
