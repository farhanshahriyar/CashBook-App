export const COLORS = {
  primary: '#16A34A', // Vibrant green
  primaryLight: '#4ADE80',
  primaryDark: '#15803D',
  accent: '#10B981',
  background: '#F8FAFC',
  card: '#FFFFFF',
  text: '#0F172A',
  textSecondary: '#64748B',
  border: '#E2E8F0',
  income: '#16A34A', // Using primary green for income
  expense: '#EF4444',
  accentLight: '#EFF6FF',
  incomeLight: '#ECFDF5',
  expenseLight: '#FEF2F2',
  white: '#FFFFFF',
  overlay: 'rgba(255, 255, 255, 0.15)', // For glassmorphic overlays on green background
};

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

export const CATEGORY_BGS: Record<string, string> = {
  'Food & Drink': 'bg-amber-100',
  Transport: 'bg-blue-100',
  Entertainment: 'bg-pink-100',
  Shopping: 'bg-violet-100',
  Housing: 'bg-indigo-100',
  Health: 'bg-cyan-100',
  Education: 'bg-emerald-100',
  Other: 'bg-slate-100',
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

/** Brand palette extension for dark hero surfaces (Profile, feature headers). */
export const SURFACE = {
  navy: '#0F172A', // same as the splash background
  navySoft: '#1E293B',
  glass: 'rgba(255,255,255,0.08)',
  glassBorder: 'rgba(255,255,255,0.14)',
  glow: 'rgba(22,163,74,0.35)',
  mutedOnDark: 'rgba(255,255,255,0.65)',
};

export const GOAL_EMOJIS = [
  '🎯', '💰', '🏠', '🚗', '✈️', '📱', '💻', '🎓',
  '💍', '🏥', '👶', '🎁', '⭐', '🔥', '💎', '🏆',
];
