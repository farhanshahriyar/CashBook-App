import React from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Text, TextInput } from './Typography';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, themed } from '../../lib/constants';
import { useTheme } from '../../contexts/ThemeContext';
import { ThemedFill } from './ThemedFill';

// Small, shared form building blocks so the Budgets, Bills and Lend & Borrow
// screens look and behave the same as the existing transaction/goal forms.

export function FieldLabel({ children }: { children: string }) {
  return <Text style={styles.label}>{children}</Text>;
}

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string | null;
}

export function TextField({ label, error, style, ...props }: TextFieldProps) {
  return (
    <View style={styles.field}>
      <FieldLabel>{label}</FieldLabel>
      <TextInput
        style={[styles.input, !!error && styles.inputError, style]}
        placeholderTextColor={COLORS.textSecondary}
        accessibilityLabel={label}
        {...props}
      />
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

interface ChipOption<T extends string> {
  value: T;
  label: string;
}

export function ChipRow<T extends string>({
  label,
  options,
  value,
  onChange,
  activeColor,
}: {
  label: string;
  options: ChipOption<T>[];
  value: T;
  onChange: (v: T) => void;
  activeColor?: string;
}) {
  const { accent } = useTheme();
  const tint = activeColor ?? accent;
  return (
    <View style={styles.field}>
      <FieldLabel>{label}</FieldLabel>
      <View style={styles.chipWrap}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <TouchableOpacity
              key={o.value}
              onPress={() => onChange(o.value)}
              style={[styles.chip, active && { backgroundColor: tint, borderColor: tint }]}
              activeOpacity={0.7}
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{o.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/** Two-option toggle in the same style as the Expense / Income switch. */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: (ChipOption<T> & { activeBg: string; activeFg: string })[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.toggle}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <TouchableOpacity
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.toggleBtn, active && { backgroundColor: o.activeBg }]}
            activeOpacity={0.7}
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.toggleText, active && { color: o.activeFg }]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  disabled,
  loading,
  color,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  color?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
}) {
  const off = disabled || loading;
  return (
    <TouchableOpacity
      style={[styles.primary, !!color && { backgroundColor: color }, off && styles.primaryDisabled, style]}
      onPress={onPress}
      disabled={off}
      activeOpacity={0.85}
      accessibilityRole="button"
    >
      {!color && <ThemedFill />}
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color="#FFFFFF" />}
          <Text style={styles.primaryText}>{title}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function ProgressBar({ percent, color, height = 8 }: { percent: number; color: string; height?: number }) {
  return (
    <View style={[styles.track, { height, borderRadius: height / 2 }]}>
      <View style={{ width: `${Math.max(0, Math.min(percent, 100))}%`, height: '100%', backgroundColor: color, borderRadius: height / 2 }} />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={COLORS.muted} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
      {actionLabel && onAction && (
        <PrimaryButton title={actionLabel} onPress={onAction} style={{ marginTop: 20, paddingHorizontal: 28 }} />
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  field: { marginBottom: 18 },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 1, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    backgroundColor: COLORS.card,
    fontSize: 15,
    color: COLORS.text,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  inputError: { borderColor: COLORS.expense },
  error: { fontSize: 13, color: COLORS.expense, marginTop: 6 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  chipText: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  toggle: { flexDirection: 'row', backgroundColor: COLORS.soft, borderRadius: 16, padding: 4, marginBottom: 20 },
  toggleBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 12 },
  toggleText: { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  primary: {
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryDisabled: { opacity: 0.4 },
  primaryText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  track: { width: '100%', backgroundColor: COLORS.soft, overflow: 'hidden' },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 6, textAlign: 'center' },
  emptyBody: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
}));
