import React, { useRef, useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, KeyboardAvoidingView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, TextInput } from '../components/ui/Typography';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { ThemedFill } from '../components/ui/ThemedFill';
import { useTheme } from '../contexts/ThemeContext';
import { COLORS, themed, statusBarStyle } from '../lib/constants';
import { SCHEME_OPTIONS } from '../lib/palette';
import { CUSTOM_SWATCHES, GRADIENT_PRESETS, SOLID_PRESETS, normalizeHex, readable, type ThemeMode } from '../lib/theme';
import { formatTaka } from '../lib/money';

const SEGMENTS: { mode: ThemeMode; label: string }[] = [
  { mode: 'solid', label: 'Solid' },
  { mode: 'gradient', label: 'Gradient' },
];

export default function AppearanceScreen() {
  const { theme, updateTheme, resetTheme, schemePref, setSchemePref } = useTheme();
  const [stop, setStop] = useState<0 | 1>(0); // which gradient colour the swatches change
  const [hex, setHex] = useState('');
  const scroll = useRef<ScrollView>(null);
  const isGradient = theme.mode === 'gradient';
  const current = isGradient ? theme.gradient[stop] : theme.solid;
  const typed = normalizeHex(hex);

  const pickColor = (color: string) => {
    if (!isGradient) return updateTheme({ solid: color });
    const next: [string, string] = [...theme.gradient];
    next[stop] = color;
    updateTheme({ gradient: next });
  };

  const applyHex = () => {
    if (!typed) return;
    pickColor(typed);
    setHex('');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style={statusBarStyle()} />
      <ScreenHeader title="Appearance" subtitle="Make CashBook yours" />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView ref={scroll} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* Light / Dark / follow the phone */}
          <Text style={[styles.section, { marginTop: 4 }]}>Mode</Text>
          <View style={styles.modeRow}>
            {SCHEME_OPTIONS.map((o) => {
              const active = schemePref === o.key;
              return (
                <TouchableOpacity
                  key={o.key}
                  style={[styles.modeBtn, active && { borderColor: COLORS.text }]}
                  onPress={() => setSchemePref(o.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${o.label} mode`}
                >
                  <Ionicons name={o.icon as keyof typeof Ionicons.glyphMap} size={22} color={active ? COLORS.text : COLORS.textSecondary} />
                  <Text style={[styles.modeText, active && { color: COLORS.text, fontWeight: '700' }]}>{o.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.note}>
            {schemePref === 'system' ? 'Switches between light and dark with your phone’s setting.' : `Always ${schemePref}, whatever your phone uses.`}
          </Text>

          <Text style={styles.section}>Theme color</Text>
          {/* Live preview */}
          <View style={styles.preview}>
            <ThemedFill />
            <Text style={styles.previewLabel}>Preview</Text>
            <Text style={styles.previewValue}>{formatTaka(12500)}</Text>
          </View>

          {/* Solid / Gradient */}
          <View style={styles.segment}>
            {SEGMENTS.map((s) => {
              const active = theme.mode === s.mode;
              return (
                <TouchableOpacity
                  key={s.mode}
                  style={[styles.segmentBtn, active && styles.segmentActive]}
                  onPress={() => updateTheme({ mode: s.mode })}
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={s.label}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{s.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.section}>Presets</Text>
          <View style={[styles.card, styles.presets]}>
            {isGradient
              ? GRADIENT_PRESETS.map((p) => {
                  const selected = theme.gradient[0] === p.colors[0] && theme.gradient[1] === p.colors[1];
                  return (
                    <TouchableOpacity key={p.name} style={styles.preset} onPress={() => updateTheme({ gradient: p.colors })} accessibilityLabel={`${p.name} gradient`}>
                      <LinearGradient colors={p.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.dot}>
                        {selected && <Ionicons name="checkmark" size={20} color="#FFFFFF" />}
                      </LinearGradient>
                      <Text style={styles.presetName}>{p.name}</Text>
                    </TouchableOpacity>
                  );
                })
              : SOLID_PRESETS.map((p) => (
                  <TouchableOpacity key={p.name} style={styles.preset} onPress={() => updateTheme({ solid: p.color })} accessibilityLabel={`${p.name} color`}>
                    <View style={[styles.dot, { backgroundColor: p.color }]}>
                      {theme.solid === p.color && <Ionicons name="checkmark" size={20} color="#FFFFFF" />}
                    </View>
                    <Text style={styles.presetName}>{p.name}</Text>
                  </TouchableOpacity>
                ))}
          </View>

          <Text style={styles.section}>Choose your own</Text>
          <View style={styles.card}>
            {isGradient && (
              <View style={styles.stops}>
                {([0, 1] as const).map((i) => (
                  <TouchableOpacity key={i} style={[styles.stop, stop === i && styles.stopActive]} onPress={() => setStop(i)} accessibilityLabel={i === 0 ? 'Start color' : 'End color'}>
                    <View style={[styles.stopDot, { backgroundColor: readable(theme.gradient[i]) }]} />
                    <Text style={styles.stopText}>{i === 0 ? 'Start color' : 'End color'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {CUSTOM_SWATCHES.map((row, r) => (
              <View key={r} style={styles.swatchRow}>
                {row.map((c) => (
                  <TouchableOpacity key={c} style={[styles.swatch, { backgroundColor: c }]} onPress={() => pickColor(c)} accessibilityLabel={`Color ${c}`}>
                    {current === c && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                  </TouchableOpacity>
                ))}
              </View>
            ))}

            <View style={styles.hexRow}>
              <TextInput
                style={styles.hexInput}
                value={hex}
                onChangeText={setHex}
                placeholder="Hex code, e.g. #0EA5E9"
                placeholderTextColor={COLORS.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={7}
                returnKeyType="done"
                onSubmitEditing={applyHex}
              // The field sits near the bottom: lift it clear of the keyboard once it has opened
              onFocus={() => setTimeout(() => scroll.current?.scrollToEnd(), 300)}
              />
              <TouchableOpacity
                style={[styles.apply, !typed && { opacity: 0.4 }]}
                disabled={!typed}
                onPress={applyHex}
                accessibilityLabel="Apply hex color"
              >
                <ThemedFill />
                <Text style={styles.applyText}>Apply</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.note}>Very light colors are darkened a little so text stays readable.</Text>
          </View>

          <TouchableOpacity style={styles.reset} onPress={resetTheme}>
            <Text style={styles.resetText}>Reset to default</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themed(() => StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { paddingHorizontal: 20, paddingBottom: 40 },
  modeRow: { flexDirection: 'row', gap: 10 },
  modeBtn: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: 18, borderWidth: 2, borderColor: COLORS.border, backgroundColor: COLORS.card },
  modeText: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  preview: { borderRadius: 28, overflow: 'hidden', alignItems: 'center', paddingVertical: 28 },
  previewLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '500' },
  previewValue: { color: '#FFFFFF', fontSize: 34, fontWeight: '800', marginTop: 4 },
  segment: { flexDirection: 'row', backgroundColor: COLORS.soft, borderRadius: 16, padding: 4, marginTop: 18 },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12 },
  segmentActive: { backgroundColor: COLORS.card },
  segmentText: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  segmentTextActive: { color: COLORS.text },
  section: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary, marginTop: 24, marginBottom: 8, paddingHorizontal: 6 },
  card: { backgroundColor: COLORS.card, borderRadius: 24, borderWidth: 1, borderColor: COLORS.border, padding: 16 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  preset: { width: '25%', alignItems: 'center' },
  dot: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border },
  presetName: { fontSize: 12, color: COLORS.textSecondary, marginTop: 6 },
  stops: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  stop: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, borderRadius: 14, borderWidth: 2, borderColor: COLORS.border },
  stopActive: { borderColor: COLORS.text },
  stopDot: { width: 18, height: 18, borderRadius: 9 },
  stopText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  swatchRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  swatch: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  hexRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  hexInput: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, color: COLORS.text },
  apply: { borderRadius: 14, overflow: 'hidden', paddingHorizontal: 20, justifyContent: 'center' },
  applyText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  note: { fontSize: 12, color: COLORS.muted, marginTop: 10 },
  reset: { alignItems: 'center', paddingVertical: 18 },
  resetText: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
}));
