import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from './Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { ErrorBoundaryProps } from 'expo-router';
import { COLORS, themed } from '../../lib/constants';

/**
 * Shown by Expo Router's ErrorBoundary when a screen throws while rendering.
 * Previously any render error closed the whole app with no explanation.
 */
export function ScreenErrorFallback({ error, retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.iconCircle}>
        <Ionicons name="alert-circle-outline" size={40} color={COLORS.expense} />
      </View>
      <Text style={styles.title}>Something went wrong</Text>
      <Text style={styles.body}>
        This screen could not be shown. Your data is safe on this device.
      </Text>
      <Text style={styles.detail} numberOfLines={3}>
        {error?.message}
      </Text>
      <TouchableOpacity style={styles.button} onPress={retry} activeOpacity={0.85}>
        <Ionicons name="refresh-outline" size={18} color="#FFFFFF" />
        <Text style={styles.buttonText}>Try again</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = themed(() => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.expenseLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  body: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 21 },
  detail: { fontSize: 12, color: COLORS.muted, textAlign: 'center', marginTop: 12 },
  button: {
    marginTop: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 14,
  },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
}));
