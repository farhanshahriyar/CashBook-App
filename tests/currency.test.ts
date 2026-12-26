import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURRENCIES, DEFAULT_CURRENCY, findCurrency } from '../lib/currency';
import { formatTaka, getCurrencySymbol, setCurrencySymbol } from '../lib/money';

test('Taka is the default and unknown codes fall back to it', () => {
  assert.equal(DEFAULT_CURRENCY.code, 'BDT');
  assert.equal(findCurrency(null).code, 'BDT');
  assert.equal(findCurrency('XXX').code, 'BDT');
  assert.equal(findCurrency('EUR').symbol, '€');
  assert.equal(new Set(CURRENCIES.map((c) => c.code)).size, CURRENCIES.length);
});

test('every amount uses the chosen sign without changing the number', () => {
  const before = getCurrencySymbol();
  try {
    setCurrencySymbol('$');
    assert.equal(formatTaka(1234.5), '$1,234.50');
    assert.equal(formatTaka(-80), '-$80');
    setCurrencySymbol(findCurrency('SAR').symbol);
    assert.equal(formatTaka(5000), 'SAR 5,000');
    setCurrencySymbol(findCurrency('RUB').symbol);
    assert.equal(formatTaka(1500), '₽1,500');
  } finally {
    setCurrencySymbol(before);
  }
});
