import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME,
  GRADIENT_PRESETS,
  SOLID_PRESETS,
  CUSTOM_SWATCHES,
  contrastWithWhite,
  normalizeHex,
  parseTheme,
  readable,
} from '../lib/theme';

test('normalizeHex accepts short and long forms and rejects junk', () => {
  assert.equal(normalizeHex('#abc'), '#AABBCC');
  assert.equal(normalizeHex(' 2563eb '), '#2563EB');
  for (const bad of ['', '#12', '#1234', 'blue', '#GGGGGG', '#2563EB00']) {
    assert.equal(normalizeHex(bad), null, bad);
  }
});

test('readable darkens pale colours until white text is legible', () => {
  assert.ok(contrastWithWhite(readable('#FFFFFF')) >= 3);
  assert.ok(contrastWithWhite(readable('#FDE047')) >= 3);
  assert.equal(readable('#18181B'), '#18181B');
});

test('every preset is already readable and valid', () => {
  const all = [
    ...SOLID_PRESETS.map((p) => p.color),
    ...GRADIENT_PRESETS.flatMap((p) => [...p.colors]),
    ...CUSTOM_SWATCHES.flat(),
  ];
  for (const color of all) assert.equal(normalizeHex(color), color, color);
  for (const preset of SOLID_PRESETS) assert.equal(readable(preset.color), preset.color, preset.name);
});

test('parseTheme falls back to the default for missing or damaged data', () => {
  assert.deepEqual(parseTheme(null), DEFAULT_THEME);
  assert.deepEqual(parseTheme('not json'), DEFAULT_THEME);
  assert.deepEqual(parseTheme('null'), DEFAULT_THEME);
  assert.deepEqual(parseTheme('{"mode":"rainbow","solid":"red","gradient":["#fff"]}'), DEFAULT_THEME);
});

test('parseTheme keeps a saved choice', () => {
  const saved = { mode: 'gradient' as const, solid: '#2563EB', gradient: ['#DB2777', '#F59E0B'] as [string, string] };
  assert.deepEqual(parseTheme(JSON.stringify(saved)), saved);
});
