import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReportHtml, taka } from '../lib/report';

const base = {
  userName: 'Nusrat <script>alert(1)</script>',
  balance: 1234.5,
  monthlyIncome: 5000,
  monthlyExpense: 3765.5,
  generatedAt: new Date(2026, 11, 2),
};

test('taka formats amounts with the Taka sign and keeps decimals', () => {
  assert.equal(taka(1234.5), '৳1,234.50');
  assert.equal(taka(-80), '-৳80');
  assert.equal(taka(0), '৳0');
  assert.equal(taka(-0.001), '৳0'); // no "-৳0"
  assert.equal(taka(0.1 + 0.2), '৳0.30');
  assert.equal(taka(1500000), '৳1,500,000');
});

test('report escapes user-entered text (names, notes, categories)', () => {
  const html = buildReportHtml({
    ...base,
    transactions: [
      { type: 'expense', amount: 99.99, category: 'Food & Drink', note: '<img src="http://evil.test/x.png">\nsecond line', date: '2026-12-01' },
    ],
  });
  assert.ok(!html.includes('<script>'), 'raw script tag must not appear');
  assert.ok(!html.includes('<img'), 'raw img tag must not appear');
  assert.ok(html.includes('&lt;img src=&quot;http://evil.test/x.png&quot;&gt;'));
  assert.ok(html.includes('food &amp; drink'));
  assert.ok(html.includes('Nusrat &lt;script&gt;'));
  assert.ok(!html.includes('second line'), 'only the title line of a note is shown');
});

test('report keeps decimals and loads nothing from the network', () => {
  const html = buildReportHtml({
    ...base,
    transactions: [{ type: 'income', amount: 10.75, category: 'Other', note: '', date: '2026-12-01' }],
  });
  assert.ok(html.includes('+৳10.75'));
  assert.ok(html.includes('৳1,234.50'));
  assert.ok(!/https?:\/\//.test(html), 'no remote URLs (old report imported Google Fonts)');
});

test('report shows an empty-state row with no transactions', () => {
  const html = buildReportHtml({ ...base, transactions: [] });
  assert.ok(html.includes('No transactions'));
});
