// Builds the HTML for the "Export PDF" financial report.
// Pure (no React Native imports) so it is unit-tested in Node.
import { escapeHtml, formatTaka } from './money';

export interface ReportTx {
  type: 'income' | 'expense';
  amount: number;
  category: string;
  note: string;
  date: string; // YYYY-MM-DD
}

export interface ReportInput {
  userName: string;
  balance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  transactions: ReportTx[];
  generatedAt: Date;
}

/** "৳1,234.50" style amount; keeps decimals (the old report rounded them away). */
export const taka = formatTaka;

function displayDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

/**
 * BUG FIXES vs. the original inline template:
 * - every user-entered value is HTML-escaped (a note such as "<b>" or "<img src=...>"
 *   broke the layout or made the print view fetch a remote URL);
 * - no Google Fonts @import, so export works offline and nothing leaves the device;
 * - amounts keep their decimals.
 */
export function buildReportHtml(input: ReportInput): string {
  const rows = input.transactions
    .map((tx) => {
      const title = tx.note?.split('\n')[0] || tx.category;
      const sign = tx.type === 'income' ? '+' : '-';
      return `<tr>
            <td>${escapeHtml(displayDate(tx.date))}</td>
            <td>${escapeHtml(title)}</td>
            <td><span class="badge">${escapeHtml(tx.category.toLowerCase())}</span></td>
            <td style="text-align: right;" class="${tx.type === 'income' ? 'amt-income' : 'amt-expense'}">${sign}${escapeHtml(taka(tx.amount))}</td>
          </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, 'Segoe UI', Roboto, system-ui, sans-serif; padding: 40px; color: #0f172a; background: #fafaf9; }
    .header-brand { font-size: 24px; font-weight: 700; color: #16a34a; margin-bottom: 4px; }
    h1 { font-size: 20px; font-weight: 500; margin-top: 0; margin-bottom: 8px; color: #334155; }
    .date-gen { font-size: 12px; color: #94a3b8; margin-bottom: 40px; }
    .footer { font-size: 12px; color: #94a3b8; margin-top: 32px; text-align: center; }
    .summary-cards { display: flex; gap: 16px; margin-bottom: 32px; border-bottom: 1px solid #f1f5f9; padding-bottom: 32px; }
    .card { flex: 1; background: #ffffff; border-radius: 12px; padding: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); text-align: center; }
    .card-label { font-size: 10px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px; }
    .card-value { font-size: 22px; font-weight: 700; }
    .val-balance, .val-income { color: #16a34a; }
    .val-expense { color: #ef4444; }
    h2 { font-size: 16px; font-weight: 600; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; background: #ffffff; border-radius: 12px; overflow: hidden; }
    th { text-align: left; padding: 12px 16px; font-size: 12px; font-weight: 600; color: #475569; border-bottom: 1px solid #e2e8f0; }
    td { padding: 12px 16px; font-size: 13px; border-bottom: 1px solid #f1f5f9; color: #334155; word-break: break-word; }
    tr:last-child td { border-bottom: none; }
    .badge { display: inline-block; padding: 4px 8px; border-radius: 6px; background: #f8fafc; font-size: 11px; color: #64748b; border: 1px solid #e2e8f0; }
    .amt-income { color: #16a34a; font-weight: 600; white-space: nowrap; }
    .amt-expense { color: #ef4444; font-weight: 600; white-space: nowrap; }
  </style>
</head>
<body>
  <div class="header-brand">CashBook</div>
  <h1>Financial Report - ${escapeHtml(input.userName || 'CashBook User')}</h1>
  <div class="date-gen">Generated on ${escapeHtml(input.generatedAt.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }))}</div>

  <div class="summary-cards">
    <div class="card"><div class="card-label">Total Balance</div><div class="card-value val-balance">${escapeHtml(taka(input.balance))}</div></div>
    <div class="card"><div class="card-label">Monthly Income</div><div class="card-value val-income">${escapeHtml(taka(input.monthlyIncome))}</div></div>
    <div class="card"><div class="card-label">Monthly Expense</div><div class="card-value val-expense">${escapeHtml(taka(input.monthlyExpense))}</div></div>
  </div>

  <h2>Transaction History</h2>
  <table>
    <thead><tr><th>Date</th><th>Title</th><th>Category</th><th style="text-align: right;">Amount</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4" style="text-align: center; padding: 24px;">No transactions</td></tr>'}</tbody>
  </table>
  <div class="footer">&copy; ${input.generatedAt.getFullYear()} CashBook App</div>
</body>
</html>`;
}
