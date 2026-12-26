// Pure helpers for money input and safe HTML output.
// No React Native imports: this file is unit-tested in Node.

/** Largest amount accepted from user input (999 billion). */
export const MAX_AMOUNT = 999_999_999_999;

/**
 * Parses a user-typed amount strictly.
 * Accepts "1500", "1500.5", "1,500.50" and a comma decimal separator ("12,5"),
 * which some Android keyboards produce on a decimal pad.
 * Returns null for anything else (letters, several decimal points,
 * more than 2 decimals, zero, negative or too large values).
 */
export function parseAmount(input: string): number | null {
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/\s/g, '');
  if (s.length === 0) return null;

  if (s.includes('.')) {
    // "1,234.50" -> thousands separators are commas
    s = s.replace(/,/g, '');
  } else {
    const commas = (s.match(/,/g) || []).length;
    if (commas === 1 && /,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.'); // "12,5" -> decimal comma
    } else {
      s = s.replace(/,/g, ''); // "1,234" -> thousands separators
    }
  }

  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const value = Number(s);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_AMOUNT) return null;
  return value;
}

/** Message explaining why an amount was rejected, or null when it is valid. */
export function amountError(input: string): string | null {
  if (!input || input.trim().length === 0) return 'Enter an amount';
  if (parseAmount(input) !== null) return null;
  const n = Number(input.replace(',', '.'));
  if (Number.isFinite(n) && n <= 0) return 'Amount must be greater than 0';
  if (Number.isFinite(n) && n > MAX_AMOUNT) return 'Amount is too large';
  return 'Use numbers only, with up to 2 decimals';
}

// The sign shown in front of amounts. Set from the user's currency choice.
let currencySymbol = '৳';

export function setCurrencySymbol(symbol: string) {
  currencySymbol = symbol;
}

export function getCurrencySymbol(): string {
  return currencySymbol;
}

/**
 * "৳1,234" / "৳1,234.50" / "-৳80", with the chosen currency's sign (Taka by default;
 * the name is historical). Intl is not used: its output depends on the phone's locale
 * data, so the same amount looked different across screens and devices.
 */
export function formatTaka(amount: number): string {
  const value = roundMoney(Math.abs(amount));
  const decimals = Number.isInteger(value) ? 0 : 2;
  // Plain string grouping instead of toLocaleString: same output, but Intl is slow
  // (it dominated building a 20,000-row PDF statement) and varies between JS engines.
  const [whole, fraction] = value.toFixed(decimals).split('.');
  const body = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction ? '.' + fraction : '');
  return (amount < 0 && value !== 0 ? '-' : '') + currencySymbol + body;
}

/** Rounds to 2 decimals, avoiding float noise such as 0.1 + 0.2. */
export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Escapes text before it is placed inside generated HTML (PDF reports). */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
