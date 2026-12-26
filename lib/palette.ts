/**
 * Light and dark colour palettes. Pure data and functions (no React) so they can be
 * unit tested. Both palettes have the same keys, so every screen works in either mode.
 */
import { liftForDark } from './theme';

export type SchemePref = 'system' | 'light' | 'dark';
export type Scheme = 'light' | 'dark';

export const SCHEME_OPTIONS: { key: SchemePref; label: string; icon: string }[] = [
  { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { key: 'light', label: 'Light', icon: 'sunny-outline' },
  { key: 'dark', label: 'Dark', icon: 'moon-outline' },
];

export const LIGHT_COLORS = {
  primary: '#18181B', // ink
  primaryLight: '#3F3F46',
  primaryDark: '#09090B',
  accent: '#18181B',
  background: '#F6F6F7',
  card: '#FFFFFF',
  soft: '#F1F1F3', // chips, icon tiles, the active tab
  text: '#18181B',
  textSecondary: '#71717A',
  muted: '#A1A1AA',
  border: '#ECECEF',
  income: '#16A34A',
  expense: '#DC2626', // readable red for spending amounts (4.8:1 on white)
  accentLight: '#F1F1F3',
  incomeLight: '#ECFDF5',
  expenseLight: '#FEF2F2',
  white: '#FFFFFF',
  overlay: 'rgba(255, 255, 255, 0.10)', // subtle panels on the dark balance card
  track: '#E4E4E7', // switch tracks, sheet handles, empty bars
  faint: '#D4D4D8', // placeholders and days outside the month
  warn: '#D97706',
  warnText: '#92400E',
  warnBg: '#FFFBEB',
  warnBorder: '#FDE68A',
  info: '#1D4ED8',
  infoLight: '#EFF6FF',
};

export type Palette = typeof LIGHT_COLORS;

const DARK_CARD = '#18181B';

export const DARK_COLORS: Palette = {
  // Ink buttons and links would vanish on dark cards, so they become a lifted grey
  primary: liftForDark('#18181B', DARK_CARD),
  primaryLight: '#A1A1AA',
  primaryDark: '#D4D4D8',
  accent: liftForDark('#18181B', DARK_CARD),
  background: '#0C0C0E',
  card: DARK_CARD,
  soft: '#26262A',
  text: '#F4F4F5',
  textSecondary: '#A1A1AA',
  muted: '#71717A',
  border: '#27272A',
  income: '#22C55E',
  expense: '#F87171',
  accentLight: '#26262A',
  incomeLight: '#12281A',
  expenseLight: '#2C1517',
  white: '#FFFFFF', // text on coloured fills stays white in both modes
  overlay: 'rgba(255, 255, 255, 0.10)',
  track: '#3F3F46',
  faint: '#52525B',
  warn: '#FBBF24',
  warnText: '#FCD34D',
  warnBg: '#271F0E',
  warnBorder: '#4A3A12',
  info: '#93C5FD',
  infoLight: '#14213A',
};

export const LIGHT_SURFACE = {
  ink: '#18181B',
  inkSoft: '#27272A',
  lineOnDark: 'rgba(255,255,255,0.10)',
  mutedOnDark: 'rgba(255,255,255,0.60)',
  incomeOnDark: '#86EFAC',
  expenseOnDark: '#FCA5A5',
};

export type Surface = typeof LIGHT_SURFACE;

/** The balance card is already dark; in dark mode it is lifted a step above the page. */
export const DARK_SURFACE: Surface = {
  ...LIGHT_SURFACE,
  ink: '#232327',
  inkSoft: '#2E2E33',
};

export function paletteFor(scheme: Scheme): { colors: Palette; surface: Surface } {
  return scheme === 'dark'
    ? { colors: DARK_COLORS, surface: DARK_SURFACE }
    : { colors: LIGHT_COLORS, surface: LIGHT_SURFACE };
}

/** Restores a saved preference; anything unknown means "follow the phone". */
export function parseSchemePref(value: string | null | undefined): SchemePref {
  return value === 'light' || value === 'dark' ? value : 'system';
}

/** The mode to show: the user's choice, or the phone's setting when they chose System. */
export function resolveScheme(pref: SchemePref, system: string | null | undefined): Scheme {
  if (pref === 'system') return system === 'dark' ? 'dark' : 'light';
  return pref;
}

/**
 * Status badges (bill due, lent/borrowed…) are a strong colour on a pale tint of it.
 * On dark cards the pale tint would glare, so dark mode uses a see-through tint of the
 * colour instead, and lifts the colour itself so it stays readable (4.5:1).
 */
export function badge(fg: string, lightBg: string, scheme: Scheme): { fg: string; bg: string } {
  if (scheme === 'light') return { fg, bg: lightBg };
  const lifted = liftForDark(fg, DARK_COLORS.card, 4.5);
  return { fg: lifted, bg: lifted + '26' };
}
