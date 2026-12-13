import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DARK_COLORS, LIGHT_COLORS, DARK_SURFACE, LIGHT_SURFACE, badge, paletteFor, parseSchemePref, resolveScheme } from '../lib/palette';
import { contrast, liftForDark } from '../lib/theme';

test('light and dark palettes have exactly the same colour names', () => {
  assert.deepEqual(Object.keys(DARK_COLORS).sort(), Object.keys(LIGHT_COLORS).sort());
  assert.deepEqual(Object.keys(DARK_SURFACE).sort(), Object.keys(LIGHT_SURFACE).sort());
});

test('dark mode text is readable on dark cards and the page', () => {
  for (const bg of [DARK_COLORS.card, DARK_COLORS.background]) {
    assert.ok(contrast(DARK_COLORS.text, bg) >= 7, 'body text');
    assert.ok(contrast(DARK_COLORS.textSecondary, bg) >= 4.5, 'secondary text');
    assert.ok(contrast(DARK_COLORS.income, bg) >= 4.5, 'income amounts');
    assert.ok(contrast(DARK_COLORS.expense, bg) >= 4.5, 'expense amounts');
    assert.ok(contrast(DARK_COLORS.primary, bg) >= 3, 'ink buttons and links');
  }
  // White button text still reads on the lifted ink fill
  assert.ok(contrast('#FFFFFF', DARK_COLORS.primary) >= 3);
});

test('light palette keeps the original ink-on-paper values', () => {
  assert.equal(LIGHT_COLORS.card, '#FFFFFF');
  assert.equal(LIGHT_COLORS.text, '#18181B');
  assert.equal(LIGHT_COLORS.expense, '#DC2626');
  assert.equal(paletteFor('light').colors, LIGHT_COLORS);
  assert.equal(paletteFor('dark').colors, DARK_COLORS);
});

test('System follows the phone; Light and Dark ignore it', () => {
  assert.equal(resolveScheme('system', 'dark'), 'dark');
  assert.equal(resolveScheme('system', 'light'), 'light');
  assert.equal(resolveScheme('system', null), 'light');
  assert.equal(resolveScheme('light', 'dark'), 'light');
  assert.equal(resolveScheme('dark', 'light'), 'dark');
  assert.equal(parseSchemePref('dark'), 'dark');
  assert.equal(parseSchemePref('purple'), 'system');
  assert.equal(parseSchemePref(null), 'system');
});

test('liftForDark only brightens colours that would vanish', () => {
  assert.equal(liftForDark('#2563EB', DARK_COLORS.card), '#2563EB'); // blue already stands out
  const ink = liftForDark('#18181B', DARK_COLORS.card);
  assert.ok(contrast(ink, DARK_COLORS.card) >= 3);
  assert.ok(contrast('#FFFFFF', ink) >= 3);
});

test('status badges use a see-through tint in dark mode', () => {
  assert.deepEqual(badge('#DC2626', '#FEE2E2', 'light'), { fg: '#DC2626', bg: '#FEE2E2' });
  const dark = badge('#DC2626', '#FEE2E2', 'dark');
  assert.ok(contrast(dark.fg, DARK_COLORS.card) >= 4.5);
  assert.match(dark.bg, /^#[0-9A-F]{6}26$/);
});
