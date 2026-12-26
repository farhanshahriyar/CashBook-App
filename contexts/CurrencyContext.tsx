import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_CURRENCY, findCurrency, setActiveCode, type Currency } from '../lib/currency';
import { setCurrencySymbol } from '../lib/money';

const CURRENCY_KEY = '@cashbook/currency';

interface CurrencyContextType {
  currency: Currency;
  setCurrency: (code: string) => void;
  /** True once the saved choice has been read. */
  isReady: boolean;
}

const CurrencyContext = createContext<CurrencyContextType | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setState] = useState<Currency>(DEFAULT_CURRENCY);
  const [isReady, setReady] = useState(false);

  // The formatter is updated before React re-renders, so every amount drawn next uses it
  const apply = useCallback((next: Currency) => {
    setCurrencySymbol(next.symbol);
    setActiveCode(next.code);
    setState(next);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(CURRENCY_KEY)
      .then((code) => apply(findCurrency(code)))
      .catch(() => undefined)
      .then(() => setReady(true));
  }, [apply]);

  const setCurrency = useCallback(
    (code: string) => {
      const next = findCurrency(code);
      apply(next);
      AsyncStorage.setItem(CURRENCY_KEY, next.code).catch(() => undefined);
    },
    [apply]
  );

  const value = useMemo(() => ({ currency, setCurrency, isReady }), [currency, setCurrency, isReady]);
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextType {
  const context = useContext(CurrencyContext);
  if (!context) throw new Error('useCurrency must be used within a CurrencyProvider');
  return context;
}
