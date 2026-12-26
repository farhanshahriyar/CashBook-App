/**
 * Currencies the user can pick. This only changes the sign shown next to amounts;
 * nothing is converted (the app is offline and stores plain numbers).
 * Where a sign is missing from common fonts, the usual letter code is used.
 */
export interface Currency {
  code: string;
  symbol: string;
  name: string;
}

export const CURRENCIES: Currency[] = [
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'PKR', symbol: 'Rs ', name: 'Pakistani Rupee' },
  { code: 'SAR', symbol: 'SAR ', name: 'Saudi Riyal' },
  { code: 'AED', symbol: 'AED ', name: 'UAE Dirham' },
  { code: 'MYR', symbol: 'RM ', name: 'Malaysian Ringgit' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
  { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'RUB', symbol: '₽', name: 'Russian Ruble' },
];

export const DEFAULT_CURRENCY = CURRENCIES[0];

// The code of the chosen currency, for field labels such as "AMOUNT (USD)"
let activeCode = DEFAULT_CURRENCY.code;
export const currencyCode = () => activeCode;
export const setActiveCode = (code: string) => {
  activeCode = code;
};

/** Restores a saved code, falling back to Taka for anything unknown. */
export function findCurrency(code: string | null | undefined): Currency {
  return CURRENCIES.find((c) => c.code === code) ?? DEFAULT_CURRENCY;
}
