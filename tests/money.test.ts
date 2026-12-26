import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amountError, escapeHtml, formatTaka, MAX_AMOUNT, parseAmount, roundMoney } from '../lib/money';

test('parseAmount accepts plain, decimal and grouped numbers', () => {
  assert.equal(parseAmount('1500'), 1500);
  assert.equal(parseAmount('1500.5'), 1500.5);
  assert.equal(parseAmount('0.01'), 0.01);
  assert.equal(parseAmount(' 250 '), 250);
  assert.equal(parseAmount('1,234.50'), 1234.5);
  assert.equal(parseAmount('1,234'), 1234);
});

test('parseAmount accepts a comma decimal separator (Android decimal pads)', () => {
  assert.equal(parseAmount('12,5'), 12.5);
  assert.equal(parseAmount('12,50'), 12.5);
});

test('parseAmount rejects what parseFloat used to accept silently', () => {
  // The old forms used parseFloat: "12abc" -> 12, "1.2.3" -> 1.2
  for (const bad of ['12abc', '1.2.3', 'abc', '', '   ', '-5', '0', '0.00', '1e5', '12.345', '.', 'NaN', 'Infinity']) {
    assert.equal(parseAmount(bad), null, `expected "${bad}" to be rejected`);
  }
});

test('parseAmount enforces the maximum amount', () => {
  assert.equal(parseAmount(String(MAX_AMOUNT)), MAX_AMOUNT);
  assert.equal(parseAmount(String(MAX_AMOUNT + 1)), null);
});

test('amountError explains each rejection', () => {
  assert.equal(amountError('100'), null);
  assert.equal(amountError(''), 'Enter an amount');
  assert.equal(amountError('0'), 'Amount must be greater than 0');
  assert.equal(amountError('-3'), 'Amount must be greater than 0');
  assert.equal(amountError('99999999999999'), 'Amount is too large');
  assert.equal(amountError('12abc'), 'Use numbers only, with up to 2 decimals');
});

test('roundMoney removes floating point noise', () => {
  assert.equal(roundMoney(0.1 + 0.2), 0.3);
  assert.equal(roundMoney(1.005), 1.01);
  assert.equal(roundMoney(-2.499), -2.5);
});

test('escapeHtml neutralises markup', () => {
  assert.equal(escapeHtml('<img src="http://x">'), '&lt;img src=&quot;http://x&quot;&gt;');
  assert.equal(escapeHtml("Tom & Jerry's"), 'Tom &amp; Jerry&#39;s');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(42), '42');
});

test('formatTaka groups thousands without Intl', () => {
  assert.equal(formatTaka(1234567.891), '৳1,234,567.89');
  assert.equal(formatTaka(-1000), '-৳1,000');
  assert.equal(formatTaka(0.1 + 0.2), '৳0.30');
  assert.equal(formatTaka(-0.001), '৳0');
  assert.equal(formatTaka(999), '৳999');
});
