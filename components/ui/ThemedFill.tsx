import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../contexts/ThemeContext';

/**
 * Paints the chosen theme colour (solid or gradient) behind a button, chip or card.
 * Put it as the first child; the parent needs `overflow: 'hidden'` so its rounded
 * corners clip the fill.
 */
export function ThemedFill() {
  const { fill } = useTheme();
  return (
    <LinearGradient
      colors={fill}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}
