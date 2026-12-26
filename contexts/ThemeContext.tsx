import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_THEME, liftForDark, parseTheme, readable, type ThemeChoice } from '../lib/theme';
import { DARK_COLORS, parseSchemePref, resolveScheme, type Scheme, type SchemePref } from '../lib/palette';

const THEME_KEY = '@cashbook/theme';
const SCHEME_KEY = '@cashbook/color_scheme';

interface ThemeContextType {
  theme: ThemeChoice;
  /** Single colour for icons, switches, links and outlines. */
  accent: string;
  /** Two stops for filled surfaces (identical when the mode is solid). */
  fill: [string, string];
  updateTheme: (changes: Partial<ThemeChoice>) => void;
  resetTheme: () => void;
  /** What the user picked: follow the phone, or always light / dark. */
  schemePref: SchemePref;
  /** The mode on screen right now. */
  scheme: Scheme;
  setSchemePref: (pref: SchemePref) => void;
  /** True once the saved colour and light/dark choice have been read. */
  isReady: boolean;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeChoice>(DEFAULT_THEME);
  const [schemePref, setPref] = useState<SchemePref>('system');
  const [isReady, setReady] = useState(false);
  const system = useColorScheme();
  const scheme = resolveScheme(schemePref, system);

  useEffect(() => {
    const loadTheme = AsyncStorage.getItem(THEME_KEY)
      .then((json) => setTheme(parseTheme(json)))
      .catch(() => undefined);
    const loadScheme = AsyncStorage.getItem(SCHEME_KEY)
      .then((value) => setPref(parseSchemePref(value)))
      .catch(() => undefined);
    Promise.all([loadTheme, loadScheme]).then(() => setReady(true));
  }, []);

  const setSchemePref = useCallback((pref: SchemePref) => {
    setPref(pref);
    AsyncStorage.setItem(SCHEME_KEY, pref).catch(() => undefined);
  }, []);

  const updateTheme = useCallback((changes: Partial<ThemeChoice>) => {
    setTheme((prev) => {
      const next = { ...prev, ...changes };
      AsyncStorage.setItem(THEME_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const resetTheme = useCallback(() => {
    setTheme(DEFAULT_THEME);
    setPref('system');
    AsyncStorage.multiRemove([THEME_KEY, SCHEME_KEY]).catch(() => undefined);
  }, []);

  const value = useMemo<ThemeContextType>(() => {
    let fill: [string, string] =
      theme.mode === 'gradient'
        ? [readable(theme.gradient[0]), readable(theme.gradient[1])]
        : [readable(theme.solid), readable(theme.solid)];
    let accent = fill[0];
    if (scheme === 'dark') {
      // Keep filled buttons visible on dark cards, and icons/links clearly readable
      fill = [liftForDark(fill[0], DARK_COLORS.card, 1.6), liftForDark(fill[1], DARK_COLORS.card, 1.6)];
      accent = liftForDark(accent, DARK_COLORS.card, 3);
    }
    return { theme, accent, fill, updateTheme, resetTheme, schemePref, scheme, setSchemePref, isReady };
  }, [theme, updateTheme, resetTheme, schemePref, scheme, setSchemePref, isReady]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
}
