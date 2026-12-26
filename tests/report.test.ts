import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStatementHtml, statementPeriod, summarizeStatement, taka, type ReportTx } from '../lib/report';

const today = new Date(2026, 11, 12); // 12 Dec 2026

// Newest first, as the app stores them
const txs: ReportTx[] = [
  { type: 'expense', amount: 250, category: 'Food & Drink', note: 'Lunch', date: '2026-12-10' },
  { type: 'income', amount: 5000, category: 'Income', note: 'Tuition job', date: '2026-12-01' },
  { type: 'expense', amount: 1200, category: 'Housing', note: 'Rent share', date: '2026-11-28' },
  { type: 'income', amount: 3000, category: 'Income', note: 'Stipend', date: '2026-11-02' },
  { type: 'expense', amount: 99, category: 'Other', note: 'Future', date: '2026-12-20' },
];

const base = {
  userName: 'Nusrat <script>alert(1)</script>',
  generatedAt: new Date(2026, 11, 12, 9, 30),
};

test('taka formats amounts with the Taka sign and keeps decimals', () => {
  assert.equal(taka(1234.5), '৳1,234.50');
  assert.equal(taka(-80), '-৳80');
  assert.equal(taka(0), '৳0');
  assert.equal(taka(-0.001), '৳0');
  assert.equal(taka(0.1 + 0.2), '৳0.30');
});

test('statement periods', () => {
  assert.deepEqual(
    [statementPeriod('this-month', today).start, statementPeriod('this-month', today).end],
    ['2026-12-01', '2026-12-12']
  );
  const last = statementPeriod('last-month', today);
  assert.deepEqual([last.start, last.end, last.label], ['2026-11-01', '2026-11-30', 'November 2026']);
  assert.equal(statementPeriod('last-3-months', today).start, '2026-10-01');
  assert.equal(statementPeriod('this-year', today).start, '2026-01-01');
  assert.equal(statementPeriod('all', today).start, null);
  // January: last month is December of the previous year
  assert.equal(statementPeriod('last-month', new Date(2027, 0, 5)).start, '2026-12-01');
});

test('opening, closing and running balance', () => {
  const s = summarizeStatement(txs, statementPeriod('this-month', today));
  assert.equal(s.opening, 1800); // 3000 - 1200 in November
  assert.equal(s.moneyIn, 5000);
  assert.equal(s.moneyOut, 250); // the entry dated after today is left out
  assert.equal(s.closing, 6550);
  assert.deepEqual(s.rows.map((r) => r.balance), [6800, 6550]);
  assert.equal(s.days, 12);
  assert.equal(s.largestExpense?.note, 'Lunch');

  const all = summarizeStatement(txs, statementPeriod('all', today));
  assert.equal(all.opening, 0);
  assert.equal(all.closing, 6550);
  assert.equal(all.byCategory[0].category, 'Housing');
});

test('statement escapes user text and loads nothing from the network', () => {
  const html = buildStatementHtml({
    ...base,
    period: statementPeriod('this-month', today),
    transactions: [{ type: 'expense', amount: 99.99, category: 'Food & Drink', note: '<img src="http://evil.test/x.png">\nsecond line', date: '2026-12-01' }],
    colors: ['#2563EB', 'red;}</style><script>'] as [string, string],
  });
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img src=&quot;http://evil.test/x.png&quot;&gt;'));
  assert.ok(html.includes('Food &amp; Drink'));
  assert.ok(html.includes('Nusrat &lt;script&gt;'));
  assert.ok(!html.includes('second line'), 'only the title line of a note is shown');
  assert.ok(html.includes('৳99.99'));
  assert.ok(!/https?:\/\//.test(html.replace('http://evil.test', '')), 'no remote URLs');
});

test('statement with no entries in the period', () => {
  const html = buildStatementHtml({ ...base, period: statementPeriod('last-month', new Date(2030, 0, 1)), transactions: txs });
  assert.ok(html.includes('No transactions in this period'));
  assert.ok(html.includes('Closing balance'));
});

test('on the same day, money in is listed before money out', () => {
  const s = summarizeStatement(
    [
      { type: 'expense', amount: 250, category: 'Food & Drink', note: 'Lunch', date: '2026-12-12' },
      { type: 'income', amount: 5000, category: 'Income', note: 'Pay', date: '2026-12-12' },
    ],
    statementPeriod('this-month', today)
  );
  assert.deepEqual(s.rows.map((r) => r.balance), [5000, 4750]);
});

test('statement rows show hand-formatted dates and month headings', () => {
  const html = buildStatementHtml({
    userName: 'A', generatedAt: new Date(2026, 11, 13),
    period: statementPeriod('all', new Date(2026, 11, 13)),
    transactions: [
      { type: 'income', amount: 100, category: 'Income', note: 'Pay', date: '2026-11-05' },
      { type: 'expense', amount: 40, category: 'Other', note: 'Tea', date: '2026-12-01' },
    ],
  });
  assert.match(html, /<td class="date">05 Nov<\/td>/);
  assert.match(html, /<td colspan="5">November 2026<\/td>/);
  assert.match(html, /<td colspan="5">December 2026<\/td>/);
});
