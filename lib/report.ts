// Builds the HTML for the PDF account statement.
// Pure (no React Native imports) so it is unit-tested in Node.
// Every user-entered value is HTML-escaped and nothing is loaded from the
// network, so the PDF can be made offline and no data leaves the device.
import { escapeHtml, formatTaka, getCurrencySymbol, roundMoney } from './money';
import { DEFAULT_THEME, normalizeHex } from './theme';

export interface ReportTx {
  type: 'income' | 'expense';
  amount: number;
  category: string;
  note: string;
  date: string; // YYYY-MM-DD
}

export type StatementPeriodKind = 'this-month' | 'last-month' | 'last-3-months' | 'this-year' | 'all';

export interface StatementPeriod {
  kind: StatementPeriodKind;
  /** Inclusive, YYYY-MM-DD. null = from the first transaction. */
  start: string | null;
  /** Inclusive, YYYY-MM-DD. */
  end: string;
  label: string;
}

export interface StatementInput {
  userName: string;
  subtitle?: string;
  period: StatementPeriod;
  /** All transactions; the statement picks the ones in the period and uses earlier ones for the opening balance. */
  transactions: ReportTx[];
  generatedAt: Date;
  /** Theme colours for the header and accents. */
  colors?: [string, string];
}

/** "৳1,234.50" style amount; keeps decimals. */
export const taka = formatTaka;

export const STATEMENT_PERIODS: { kind: StatementPeriodKind; label: string }[] = [
  { kind: 'this-month', label: 'This month' },
  { kind: 'last-month', label: 'Last month' },
  { kind: 'last-3-months', label: 'Last 3 months' },
  { kind: 'this-year', label: 'This year' },
  { kind: 'all', label: 'All time' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function parse(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "1 Dec 2026" */
export function longDate(s: string): string {
  return parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Date range for a period, ending today (or at the end of last month). */
export function statementPeriod(kind: StatementPeriodKind, today: Date): StatementPeriod {
  const y = today.getFullYear();
  const m = today.getMonth();
  const end = iso(today);
  switch (kind) {
    case 'this-month':
      return { kind, start: iso(new Date(y, m, 1)), end, label: today.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) };
    case 'last-month': {
      const first = new Date(y, m - 1, 1);
      return { kind, start: iso(first), end: iso(new Date(y, m, 0)), label: first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) };
    }
    case 'last-3-months': {
      const start = iso(new Date(y, m - 2, 1));
      return { kind, start, end, label: `${longDate(start)} – ${longDate(end)}` };
    }
    case 'this-year':
      return { kind, start: `${y}-01-01`, end, label: `Year ${y} to date` };
    default:
      return { kind: 'all', start: null, end, label: 'All time' };
  }
}

export interface StatementSummary {
  opening: number;
  moneyIn: number;
  moneyOut: number;
  closing: number;
  rows: (ReportTx & { balance: number })[];
  byCategory: { category: string; amount: number; share: number }[];
  incomeBySource: { category: string; amount: number; share: number }[];
  days: number;
  largestExpense: ReportTx | null;
}

function shares(list: ReportTx[]): { category: string; amount: number; share: number }[] {
  const totals = new Map<string, number>();
  for (const t of list) totals.set(t.category, roundMoney((totals.get(t.category) ?? 0) + t.amount));
  const sum = list.reduce((s, t) => s + t.amount, 0);
  return [...totals.entries()]
    .map(([category, amount]) => ({ category, amount, share: sum > 0 ? amount / sum : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

/** The numbers behind the statement. Transactions after the period end are ignored. */
export function summarizeStatement(transactions: ReportTx[], period: StatementPeriod): StatementSummary {
  const signed = (t: ReportTx) => (t.type === 'income' ? t.amount : -t.amount);
  // Oldest first. Entries only carry a date, so within a day money in is listed
  // before money out; otherwise the running balance could dip below zero for no reason.
  const sorted = [...transactions]
    .reverse()
    .sort((a, b) => a.date.localeCompare(b.date) || (a.type === b.type ? 0 : a.type === 'income' ? -1 : 1));
  const inPeriod = sorted.filter((t) => (!period.start || t.date >= period.start) && t.date <= period.end);
  const opening = roundMoney(sorted.filter((t) => period.start && t.date < period.start).reduce((s, t) => s + signed(t), 0));

  let balance = opening;
  const rows = inPeriod.map((t) => {
    balance = roundMoney(balance + signed(t));
    return { ...t, balance };
  });
  const income = inPeriod.filter((t) => t.type === 'income');
  const expense = inPeriod.filter((t) => t.type === 'expense');
  const moneyIn = roundMoney(income.reduce((s, t) => s + t.amount, 0));
  const moneyOut = roundMoney(expense.reduce((s, t) => s + t.amount, 0));
  const start = period.start ?? inPeriod[0]?.date ?? period.end;

  return {
    opening,
    moneyIn,
    moneyOut,
    closing: roundMoney(opening + moneyIn - moneyOut),
    rows,
    byCategory: shares(expense),
    incomeBySource: shares(income),
    days: Math.max(1, Math.round((parse(period.end).getTime() - parse(start).getTime()) / 86_400_000) + 1),
    largestExpense: expense.reduce<ReportTx | null>((max, t) => (!max || t.amount > max.amount ? t : max), null),
  };
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const titleOf = (t: ReportTx) => t.note?.split('\n')[0]?.trim() || t.category;

function bars(list: { category: string; amount: number; share: number }[], color: string, empty: string): string {
  if (!list.length) return `<p class="muted">${empty}</p>`;
  const top = list.slice(0, 6);
  const rest = list.slice(6);
  if (rest.length) {
    const amount = roundMoney(rest.reduce((s, r) => s + r.amount, 0));
    top.push({ category: `${rest.length} more`, amount, share: rest.reduce((s, r) => s + r.share, 0) });
  }
  return top
    .map(
      (c) => `<div class="bar-row">
        <div class="bar-label"><span>${escapeHtml(c.category)}</span><span>${escapeHtml(taka(c.amount))} <em>${Math.round(c.share * 100)}%</em></span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, Math.round(c.share * 100))}%;background:${color}"></div></div>
      </div>`
    )
    .join('');
}

/** The statement as a self-contained, print-ready A4 HTML page. */
// Row dates are formatted by hand: calling Intl twice per row was the slowest part of a long statement.
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function buildStatementHtml(input: StatementInput): string {
  const s = summarizeStatement(input.transactions, input.period);
  const c1 = normalizeHex(input.colors?.[0]) ?? DEFAULT_THEME.solid;
  const c2 = normalizeHex(input.colors?.[1]) ?? c1;
  const net = roundMoney(s.moneyIn - s.moneyOut);
  const savingsRate = s.moneyIn > 0 ? Math.round((net / s.moneyIn) * 100) : null;
  const generated = input.generatedAt;
  const ref = `CB-${iso(generated).replace(/-/g, '')}-${pad(generated.getHours())}${pad(generated.getMinutes())}`;
  const periodRange = input.period.start
    ? `${longDate(input.period.start)} – ${longDate(input.period.end)}`
    : s.rows.length
      ? `${longDate(s.rows[0].date)} – ${longDate(input.period.end)}`
      : `Up to ${longDate(input.period.end)}`;

  // Rows grouped by month, with a running balance
  let month = '';
  const multiMonth = new Set(s.rows.map((r) => r.date.slice(0, 7))).size > 1;
  const body = s.rows
    .map((r) => {
      let head = '';
      const key = r.date.slice(0, 7);
      if (multiMonth && key !== month) {
        month = key;
        head = `<tr class="month"><td colspan="5">${MONTH_NAMES[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}</td></tr>`;
      }
      const isIn = r.type === 'income';
      return `${head}<tr>
        <td class="date">${r.date.slice(8, 10)} ${MONTH_NAMES[Number(r.date.slice(5, 7)) - 1].slice(0, 3)}</td>
        <td><div class="desc">${escapeHtml(titleOf(r))}</div><div class="cat">${escapeHtml(r.category)}</div></td>
        <td class="num in">${isIn ? escapeHtml(taka(r.amount)) : ''}</td>
        <td class="num out">${isIn ? '' : escapeHtml(taka(r.amount))}</td>
        <td class="num bal">${escapeHtml(taka(r.balance))}</td>
      </tr>`;
    })
    .join('');

  const stat = (label: string, value: string, note = '') =>
    `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value">${value}</div>${note ? `<div class="stat-note">${note}</div>` : ''}</div>`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>CashBook statement</title>
<style>
  @page { size: A4; margin: 14mm 13mm 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #18181b; font-size: 11px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .hero { background: linear-gradient(120deg, ${c1}, ${c2}); color: #fff; border-radius: 16px; padding: 22px 24px; display: flex; justify-content: space-between; align-items: flex-start; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .logo { width: 34px; height: 34px; border-radius: 10px; background: rgba(255,255,255,0.18); display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 18px; }
  .brand-name { font-size: 17px; font-weight: 800; letter-spacing: -0.2px; }
  .brand-sub { font-size: 10px; opacity: 0.8; letter-spacing: 1.2px; text-transform: uppercase; }
  .hero-right { text-align: right; }
  .doc-title { font-size: 10px; letter-spacing: 1.4px; text-transform: uppercase; opacity: 0.85; }
  .doc-period { font-size: 16px; font-weight: 700; margin-top: 2px; }
  .doc-range { font-size: 10.5px; opacity: 0.85; margin-top: 2px; }
  .meta { display: flex; justify-content: space-between; padding: 14px 4px 4px; }
  .meta .label { font-size: 9px; color: #71717a; text-transform: uppercase; letter-spacing: 1px; }
  .meta .value { font-size: 12.5px; font-weight: 600; margin-top: 2px; }
  .meta .small { font-size: 10.5px; color: #71717a; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 14px; }
  .stat { border: 1px solid #ececef; border-radius: 12px; padding: 12px 14px; }
  .stat-label { font-size: 9px; color: #71717a; text-transform: uppercase; letter-spacing: 1px; }
  .stat-value { font-size: 16px; font-weight: 700; margin-top: 4px; white-space: nowrap; }
  .stat-note { font-size: 9.5px; color: #a1a1aa; margin-top: 2px; }
  .stat.closing { background: #f6f6f7; border-color: #f6f6f7; }
  .in { color: #15803d; }
  .out { color: #dc2626; }
  .insights { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 10px; }
  .insight { background: #f6f6f7; border-radius: 10px; padding: 9px 12px; }
  .insight b { display: block; font-size: 12.5px; margin-top: 2px; }
  .insight span { font-size: 9px; color: #71717a; text-transform: uppercase; letter-spacing: 0.8px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 18px; page-break-inside: avoid; }
  h2 { font-size: 12px; margin: 0 0 10px; letter-spacing: 0.2px; }
  .panel { border: 1px solid #ececef; border-radius: 12px; padding: 14px; }
  .bar-row { margin-bottom: 8px; }
  .bar-label { display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 3px; }
  .bar-label em { font-style: normal; color: #a1a1aa; margin-left: 4px; }
  .bar-track { height: 6px; background: #f1f1f3; border-radius: 3px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 3px; }
  .muted { color: #a1a1aa; font-size: 10.5px; margin: 0; }
  .section-title { display: flex; justify-content: space-between; align-items: baseline; margin: 22px 0 8px; }
  .section-title span { font-size: 10px; color: #71717a; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { font-size: 9px; color: #71717a; text-transform: uppercase; letter-spacing: 0.9px; text-align: left; padding: 8px 8px; border-bottom: 1.5px solid #18181b; }
  td { padding: 6px 8px; border-bottom: 1px solid #f1f1f3; vertical-align: top; }
  tr { page-break-inside: avoid; }
  tr.month td { background: #f6f6f7; font-weight: 700; font-size: 10px; letter-spacing: 0.4px; padding: 6px 8px; border-bottom: none; }
  .date { color: #71717a; white-space: nowrap; width: 54px; }
  .desc { font-weight: 600; word-break: break-word; }
  .cat { color: #a1a1aa; font-size: 9.5px; margin-top: 1px; }
  .num { text-align: right; white-space: nowrap; width: 92px; font-variant-numeric: tabular-nums; }
  .bal { color: #3f3f46; font-weight: 600; }
  .opening td, .totals td { font-weight: 700; background: #fafafa; }
  .totals td { border-top: 1.5px solid #18181b; border-bottom: none; }
  .empty { text-align: center; color: #a1a1aa; padding: 26px 0; }
  .foot { margin-top: 22px; padding-top: 10px; border-top: 1px solid #ececef; display: flex; justify-content: space-between; color: #a1a1aa; font-size: 9px; }
</style>
</head>
<body>
  <div class="hero">
    <div class="brand">
      <div class="logo">${escapeHtml(getCurrencySymbol().trim())}</div>
      <div><div class="brand-name">CashBook</div><div class="brand-sub">Personal finance</div></div>
    </div>
    <div class="hero-right">
      <div class="doc-title">Account statement</div>
      <div class="doc-period">${escapeHtml(input.period.label)}</div>
      <div class="doc-range">${escapeHtml(periodRange)}</div>
    </div>
  </div>

  <div class="meta">
    <div>
      <div class="label">Prepared for</div>
      <div class="value">${escapeHtml(input.userName || 'CashBook user')}</div>
      ${input.subtitle ? `<div class="small">${escapeHtml(input.subtitle)}</div>` : ''}
    </div>
    <div style="text-align:right">
      <div class="label">Generated</div>
      <div class="value">${escapeHtml(generated.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}</div>
      <div class="small">Ref ${escapeHtml(ref)}</div>
    </div>
  </div>

  <div class="stats">
    ${stat('Opening balance', escapeHtml(taka(s.opening)))}
    ${stat('Money in', `<span class="in">+${escapeHtml(taka(s.moneyIn))}</span>`, count(s.rows.filter((r) => r.type === 'income').length, 'credit'))}
    ${stat('Money out', `<span class="out">-${escapeHtml(taka(s.moneyOut))}</span>`, count(s.rows.filter((r) => r.type === 'expense').length, 'debit'))}
    <div class="stat closing"><div class="stat-label">Closing balance</div><div class="stat-value">${escapeHtml(taka(s.closing))}</div></div>
  </div>

  <div class="insights">
    <div class="insight"><span>Net change</span><b class="${net >= 0 ? 'in' : 'out'}">${net >= 0 ? '+' : '-'}${escapeHtml(taka(Math.abs(net)))}</b></div>
    <div class="insight"><span>Saved of income</span><b>${savingsRate === null ? '—' : `${savingsRate}%`}</b></div>
    <div class="insight"><span>Avg. daily spend</span><b>${escapeHtml(taka(roundMoney(s.moneyOut / s.days)))}</b></div>
    <div class="insight"><span>Largest expense</span><b>${s.largestExpense ? `${escapeHtml(taka(s.largestExpense.amount))}` : '—'}</b></div>
  </div>

  <div class="cols">
    <div class="panel"><h2>Where the money went</h2>${bars(s.byCategory, c1, 'No spending in this period.')}</div>
    <div class="panel"><h2>Where it came from</h2>${bars(s.incomeBySource, '#16a34a', 'No income in this period.')}</div>
  </div>

  <div class="section-title"><h2 style="margin:0">Transactions</h2><span>${s.rows.length} ${s.rows.length === 1 ? 'entry' : 'entries'}</span></div>
  <table>
    <thead><tr><th>Date</th><th>Description</th><th class="num">Money in</th><th class="num">Money out</th><th class="num">Balance</th></tr></thead>
    <tbody>
      <tr class="opening"><td></td><td>Opening balance</td><td></td><td></td><td class="num">${escapeHtml(taka(s.opening))}</td></tr>
      ${body || '<tr><td colspan="5" class="empty">No transactions in this period</td></tr>'}
      <tr class="totals"><td></td><td>Totals</td><td class="num in">${escapeHtml(taka(s.moneyIn))}</td><td class="num out">${escapeHtml(taka(s.moneyOut))}</td><td class="num">${escapeHtml(taka(s.closing))}</td></tr>
    </tbody>
  </table>

  <div class="foot">
    <span>Made on this device by CashBook from the entries you recorded. Not a bank document.</span>
    <span>${escapeHtml(ref)}</span>
  </div>
</body>
</html>`;
}
