import { paletteFor, type Scheme } from './palette';

/**
 * Minimal "ink on paper" palette, with a dark twin in lib/palette.ts.
 * COLORS and SURFACE are live objects: applyScheme() swaps their values in place, and
 * the root layout then remounts the screens so every style reads the new colours.
 * Green and red are kept only for meaning: income and spending.
 */
export const COLORS = { ...paletteFor('light').colors };

let activeScheme: Scheme = 'light';
let schemeVersion = 0;

/** Switch every colour in the app to the light or dark palette. */
export function applyScheme(scheme: Scheme) {
  if (scheme === activeScheme) return;
  activeScheme = scheme;
  schemeVersion++;
  const next = paletteFor(scheme);
  Object.assign(COLORS, next.colors);
  Object.assign(SURFACE, next.surface);
}

export function currentScheme(): Scheme {
  return activeScheme;
}

export const isDark = () => activeScheme === 'dark';

/** Status bar icons: dark icons on the light theme, light icons on the dark one. */
export const statusBarStyle = (): 'light' | 'dark' => (activeScheme === 'dark' ? 'light' : 'dark');

/**
 * Wrap a module-level StyleSheet so it follows the colour scheme:
 *   const styles = themed(() => StyleSheet.create({ ... COLORS.card ... }));
 * The factory runs again (once) after each scheme change, so styles built from COLORS
 * pick up the new values when the screens remount.
 */
export function themed<T extends object>(make: () => T): T {
  let built: T | null = null;
  let version = -1;
  const current = () => {
    if (!built || version !== schemeVersion) {
      built = make();
      version = schemeVersion;
    }
    return built;
  };
  return new Proxy({} as T, {
    get: (_target, key) => (current() as Record<string | symbol, unknown>)[key],
    has: (_target, key) => key in current(),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_target, key) => {
      const d = Object.getOwnPropertyDescriptor(current(), key);
      return d ? { ...d, configurable: true } : undefined;
    },
  });
}

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const TRANSACTION_CATEGORIES = [
  'Food & Drink',
  'Transport',
  'Entertainment',
  'Shopping',
  'Housing',
  'Health',
  'Education',
  'Other',
];

export const CATEGORY_COLORS: Record<string, string> = {
  'Food & Drink': '#F59E0B',
  Transport: '#3B82F6',
  Entertainment: '#EC4899',
  Shopping: '#8B5CF6',
  Housing: '#6366F1',
  Health: '#06B6D4',
  Education: '#10B981',
  Other: '#64748B',
};

// Icon tiles are neutral in the minimal theme; the icon shape tells the category apart.
export const CATEGORY_BGS: Record<string, string> = {
  'Food & Drink': 'bg-zinc-100',
  Transport: 'bg-zinc-100',
  Entertainment: 'bg-zinc-100',
  Shopping: 'bg-zinc-100',
  Housing: 'bg-zinc-100',
  Health: 'bg-zinc-100',
  Education: 'bg-zinc-100',
  Other: 'bg-zinc-100',
};

// Ionicons outline set, chosen so each icon reads as its category at a glance.
export const CATEGORY_ICONS: Record<string, string> = {
  'Food & Drink': 'restaurant-outline',
  Transport: 'bus-outline',
  Entertainment: 'film-outline',
  Shopping: 'bag-handle-outline',
  Housing: 'home-outline',
  Health: 'medkit-outline',
  Education: 'school-outline',
  Other: 'pricetag-outline',
};

/** Icon used for income rows and amounts. */
export const INCOME_ICON = 'trending-up-outline';

/** Dark surfaces: the balance cards on Overview and Profile. */
export const SURFACE = { ...paletteFor('light').surface };

export const GOAL_EMOJIS = [
  '🎯', '💰', '🏠', '🚗', '✈️', '📱', '💻', '🎓',
  '💍', '🏥', '👶', '🎁', '⭐', '🔥', '💎', '🏆',
];
export { badge } from './palette';
