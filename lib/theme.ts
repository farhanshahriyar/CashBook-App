/**
 * User-selectable theme colour: a solid colour or a two-colour gradient.
 * Pure functions only (no React, no storage) so they can be unit tested.
 */

export type ThemeMode = 'solid' | 'gradient';

export interface ThemeChoice {
  mode: ThemeMode;
  solid: string;
  gradient: [string, string];
}

export const DEFAULT_THEME: ThemeChoice = {
  mode: 'solid',
  solid: '#18181B',
  gradient: ['#2563EB', '#7C3AED'],
};

export const SOLID_PRESETS: { name: string; color: string }[] = [
  { name: 'Ink', color: '#18181B' },
  { name: 'Blue', color: '#2563EB' },
  { name: 'Indigo', color: '#4F46E5' },
  { name: 'Violet', color: '#7C3AED' },
  { name: 'Teal', color: '#0F766E' },
  { name: 'Green', color: '#15803D' },
  { name: 'Rose', color: '#E11D48' },
  { name: 'Orange', color: '#C2410C' },
];

export const GRADIENT_PRESETS: { name: string; colors: [string, string] }[] = [
  { name: 'Ocean', colors: ['#1D4ED8', '#0891B2'] },
  { name: 'Grape', colors: ['#7C3AED', '#2563EB'] },
  { name: 'Berry', colors: ['#BE185D', '#7C3AED'] },
  { name: 'Sunset', colors: ['#EA580C', '#DB2777'] },
  { name: 'Forest', colors: ['#047857', '#4D7C0F'] },
  { name: 'Lagoon', colors: ['#0F766E', '#1D4ED8'] },
  { name: 'Ember', colors: ['#B91C1C', '#EA580C'] },
  { name: 'Midnight', colors: ['#0F172A', '#4338CA'] },
];

/** Swatches for picking your own colour: columns are hues, rows go from light to dark. */
export const CUSTOM_SWATCHES: string[][] = [
  ['#EF4444', '#F97316', '#F59E0B', '#22C55E', '#14B8A6', '#06B6D4', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899'],
  ['#DC2626', '#EA580C', '#D97706', '#16A34A', '#0D9488', '#0891B2', '#2563EB', '#4F46E5', '#7C3AED', '#DB2777'],
  ['#B91C1C', '#C2410C', '#B45309', '#15803D', '#0F766E', '#0E7490', '#1D4ED8', '#4338CA', '#6D28D9', '#BE185D'],
  ['#7F1D1D', '#7C2D12', '#78350F', '#14532D', '#134E4A', '#164E63', '#1E3A8A', '#312E81', '#4C1D95', '#831843'],
];

/** Accepts "#abc", "abc", "#aabbcc"; returns "#AABBCC", or null when it is not a colour. */
export function normalizeHex(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const raw = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(raw)) return '#' + raw.split('').map((c) => c + c).join('').toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(raw)) return '#' + raw.toUpperCase();
  return null;
}

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of a colour against white (1 = invisible, 21 = black). */
export function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}

/**
 * White text sits on the theme colour, and the colour is also used for icons on white.
 * A colour that is too pale for either is darkened just enough to stay readable.
 */
export function readable(hex: string, minRatio = 3): string {
  let color = normalizeHex(hex) ?? DEFAULT_THEME.solid;
  while (contrastWithWhite(color) < minRatio) {
    color = '#' + channels(color).map((c) => Math.floor(c * 0.92).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  return color;
}

/** Restores a saved choice, falling back to the default for anything invalid. */
export function parseTheme(json: string | null | undefined): ThemeChoice {
  if (!json) return DEFAULT_THEME;
  try {
    const data = JSON.parse(json);
    const start = normalizeHex(data?.gradient?.[0]);
    const end = normalizeHex(data?.gradient?.[1]);
    return {
      mode: data?.mode === 'gradient' ? 'gradient' : 'solid',
      solid: normalizeHex(data?.solid) ?? DEFAULT_THEME.solid,
      gradient: start && end ? [start, end] : DEFAULT_THEME.gradient,
    };
  } catch {
    return DEFAULT_THEME;
  }
}

/** WCAG contrast ratio between two colours (1 = identical, 21 = black on white). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * In dark mode the theme colour sits on dark cards. A dark colour (the default Ink,
 * Midnight…) would vanish there, so it is mixed toward white just until it stands out
 * (3:1 against the card). Colours that already stand out are returned unchanged.
 */
export function liftForDark(hex: string, card: string, minRatio = 3): string {
  let color = normalizeHex(hex) ?? DEFAULT_THEME.solid;
  for (let i = 0; i < 40 && contrast(color, card) < minRatio; i++) {
    color = '#' + channels(color).map((c) => Math.min(255, Math.round(c + (255 - c) * 0.06)).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  return color;
}
