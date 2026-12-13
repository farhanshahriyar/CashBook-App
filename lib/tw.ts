import { create, type TailwindFn } from 'twrnc';
import { currentScheme } from './constants';
import { DARK_COLORS } from './palette';

// Custom tw instances with the Inter font family. Screens use named surfaces
// (bg-card, bg-page, bg-soft, bg-field, bg-ink) so they follow light/dark mode;
// in dark mode the zinc scale is flipped, so text-zinc-900 becomes light text.
const fontFamily = {
  sans: 'Inter-Regular',
  light: 'Inter-Light',
  medium: 'Inter-Medium',
  semibold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
  extrabold: 'Inter-ExtraBold',
  black: 'Inter-Black',
};

const light = create({
  theme: {
    fontFamily,
    extend: {
      colors: { card: '#FFFFFF', page: '#F6F6F7', soft: '#F1F1F3', field: '#F3F4F6', ink: '#18181B', disabled: '#D1D5DB' },
    },
  },
});

const dark = create({
  theme: {
    fontFamily,
    extend: {
      colors: {
        card: DARK_COLORS.card,
        page: DARK_COLORS.background,
        soft: DARK_COLORS.soft,
        field: DARK_COLORS.soft,
        ink: DARK_COLORS.primary,
        disabled: '#3F3F46',
        // Pale money tints become dark tints; their text becomes the bright dark-mode green/red
        green: { 50: DARK_COLORS.incomeLight, 100: '#163322', 600: '#4ADE80', 700: '#4ADE80' },
        red: { 50: DARK_COLORS.expenseLight, 100: '#3A1A1C', 600: '#F87171', 700: '#F87171' },
        zinc: {
          50: '#1C1C1F',
          100: '#26262A',
          200: '#323238',
          300: '#3F3F46',
          400: '#71717A',
          500: '#A1A1AA',
          600: '#C4C4CC',
          700: '#D4D4D8',
          800: '#E4E4E7',
          900: '#F4F4F5',
        },
      },
    },
  },
});

const tw = ((...args: Parameters<TailwindFn>) => (currentScheme() === 'dark' ? dark : light)(...args)) as TailwindFn;

export default tw;
