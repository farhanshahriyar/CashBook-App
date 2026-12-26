import React, { createContext, useContext, useCallback, useState, useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';

const LOCK_ENABLED_KEY = 'cashbook_biometric_enabled';
/** Time in the background after which the app locks again. */
const RELOCK_AFTER_MS = 60 * 1000;

type BiometricTypeString = 'fingerprint' | 'face' | 'unknown' | 'none';

interface AppLockState {
  isLocked: boolean;
  isBiometricEnabled: boolean;
  biometricType: BiometricTypeString;
  isEnrolled: boolean;
  isReady: boolean;
}

interface AppLockContextType extends AppLockState {
  authenticate: (promptMessage?: string) => Promise<boolean>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
}

const AppLockContext = createContext<AppLockContextType | null>(null);

function authTypeToString(type: LocalAuthentication.AuthenticationType): BiometricTypeString {
  if (type === LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) return 'face';
  if (type === LocalAuthentication.AuthenticationType.FINGERPRINT) return 'fingerprint';
  if (type === LocalAuthentication.AuthenticationType.IRIS) return 'fingerprint';
  return 'none';
}

export function AppLockProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppLockState>({
    isLocked: false, // Start unlocked — we'll lock if needed after checking
    isBiometricEnabled: false,
    biometricType: 'none',
    isEnrolled: false,
    isReady: false,
  });

  const authenticate = useCallback(async (promptMessage = 'Unlock CashBook'): Promise<boolean> => {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use Passcode',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false, // Allow PIN/passcode fallback to prevent permanent lockout
    });
    if (result.success) {
      setState((prev) => ({ ...prev, isLocked: false }));
    }
    return result.success;
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await initLock();
      } catch (err) {
        // Never leave the app half-initialised: fall back to unlocked + lock unavailable
        console.warn('App lock initialisation failed:', err);
        setState((prev) => ({ ...prev, isLocked: false, isReady: true }));
      }
    })();

    async function initLock() {
      // 1. Check hardware & enrollment
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
      const isEnrolled = enrolled && types.length > 0;
      const biometricType = isEnrolled ? authTypeToString(types[0]) : 'none';

      // 2. Check if user previously enabled biometric lock
      const stored = await AsyncStorage.getItem(LOCK_ENABLED_KEY);
      const biometricEnabled = stored === 'true';

      if (biometricEnabled && isEnrolled) {
        // Lock the app and prompt for auth
        setState({
          isLocked: true,
          isBiometricEnabled: true,
          biometricType,
          isEnrolled,
          isReady: true,
        });
        // Auto-prompt authentication
        const result = await authenticate();
        if (!result) {
          // Stay locked — user can tap "Unlock" button later
          setState((prev) => ({ ...prev, isLocked: true }));
        }
      } else if (biometricEnabled && !isEnrolled) {
        // Edge case: user had biometric enabled but removed enrollment from device settings.
        // Auto-disable the lock and let them in — they can re-enable after re-enrolling.
        await AsyncStorage.setItem(LOCK_ENABLED_KEY, 'false');
        setState({
          isLocked: false,
          isBiometricEnabled: false,
          biometricType,
          isEnrolled,
          isReady: true,
        });
      } else {
        // No lock needed
        setState({
          isLocked: false,
          isBiometricEnabled: biometricEnabled,
          biometricType,
          isEnrolled,
          isReady: true,
        });
      }
    }
  }, [authenticate]);

  // BUG FIX: the lock only applied on a cold start, so anyone could reopen the
  // app from the recent-apps list without authenticating. Re-lock when the app
  // returns after spending RELOCK_AFTER_MS or more in the background.
  const stateRef = useRef(state);
  stateRef.current = state;

  const refreshEnrollment = useCallback(async () => {
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const nowEnrolled = enrolled && types.length > 0;
    setState((prev) =>
      prev.isEnrolled === nowEnrolled
        ? prev
        : { ...prev, isEnrolled: nowEnrolled, biometricType: nowEnrolled ? authTypeToString(types[0]) : 'none' }
    );
  }, []);
  useEffect(() => {
    let backgroundedAt: number | null = null;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        backgroundedAt = Date.now();
        return;
      }
      if (next === 'active') {
        // BUG FIX (found on device): enrollment was only read at start-up, so after
        // adding a fingerprint in phone settings the Biometric Lock switch stayed
        // disabled until the app was restarted.
        refreshEnrollment().catch(() => undefined);
      }
      if (next !== 'active' || backgroundedAt === null) return;
      const away = Date.now() - backgroundedAt;
      backgroundedAt = null;
      const s = stateRef.current;
      if (s.isReady && s.isBiometricEnabled && s.isEnrolled && !s.isLocked && away >= RELOCK_AFTER_MS) {
        setState((prev) => ({ ...prev, isLocked: true }));
        authenticate().catch(() => undefined);
      }
    });
    return () => sub.remove();
  }, [authenticate, refreshEnrollment]);

  const setBiometricEnabled = useCallback(async (enabled: boolean) => {
    if (enabled) {
      // Re-check enrollment at toggle time — user may have removed biometrics
      // from device settings while the app was open
      const currentlyEnrolled = await LocalAuthentication.isEnrolledAsync();
      const currentTypes = await LocalAuthentication.supportedAuthenticationTypesAsync();
      const nowEnrolled = currentlyEnrolled && currentTypes.length > 0;

      // Update state with fresh enrollment info
      setState((prev) => ({
        ...prev,
        isEnrolled: nowEnrolled,
        biometricType: nowEnrolled ? authTypeToString(currentTypes[0]) : 'none',
      }));

      if (!nowEnrolled) {
        Alert.alert(
          'Biometrics Not Set Up',
          'Please enroll your fingerprints or face in your device settings to enable this feature.'
        );
        return;
      }
    }

    await AsyncStorage.setItem(LOCK_ENABLED_KEY, String(enabled));
    setState((prev) => ({ ...prev, isBiometricEnabled: enabled }));
    if (!enabled) {
      setState((prev) => ({ ...prev, isLocked: false }));
    }
  }, []);

  return (
    <AppLockContext.Provider
      value={{
        ...state,
        authenticate,
        setBiometricEnabled,
      }}
    >
      {children}
    </AppLockContext.Provider>
  );
}

export function useAppLock(): AppLockContextType {
  const context = useContext(AppLockContext);
  if (!context) {
    throw new Error('useAppLock must be used within AppLockProvider');
  }
  return context;
}
