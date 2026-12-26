import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../ui/Typography';
import { ThemedFill } from '../ui/ThemedFill';
import { Sheet } from './Sheet';
import { useTheme } from '../../contexts/ThemeContext';
import { COLORS, themed } from '../../lib/constants';
import { formatReminderTime, shiftReminderTime, type ReminderTime } from '../../lib/reminders';

const PRESETS: { label: string; time: ReminderTime }[] = [
  { label: 'Morning', time: { hour: 8, minute: 0 } },
  { label: 'Lunch', time: { hour: 13, minute: 0 } },
  { label: 'Evening', time: { hour: 20, minute: 0 } },
  { label: 'Night', time: { hour: 22, minute: 0 } },
];

/** Choose when the one daily notification arrives. */
export function ReminderTimeSheet({
  visible,
  value,
  onClose,
  onSave,
  onTest,
}: {
  visible: boolean;
  value: ReminderTime;
  onClose: () => void;
  onSave: (time: ReminderTime) => void;
  onTest: () => void;
}) {
  const { accent } = useTheme();
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);

  const [clock, period] = formatReminderTime(draft).split(' ');
  const stepper = (label: string, minus: number, plus: number) => (
    <View style={styles.stepper}>
      <TouchableOpacity style={styles.stepBtn} onPress={() => setDraft((t) => shiftReminderTime(t, minus))} accessibilityLabel={`Earlier by one ${label}`}>
        <Ionicons name="remove" size={20} color={COLORS.text} />
      </TouchableOpacity>
      <Text style={styles.stepLabel}>{label}</Text>
      <TouchableOpacity style={styles.stepBtn} onPress={() => setDraft((t) => shiftReminderTime(t, plus))} accessibilityLabel={`Later by one ${label}`}>
        <Ionicons name="add" size={20} color={COLORS.text} />
      </TouchableOpacity>
    </View>
  );

  return (
    <Sheet visible={visible} title="Reminder time" subtitle="One notification a day, with any bills and budgets that need you" onClose={onClose}>
      <View style={styles.clockBox}>
        <Text style={styles.clock}>{clock}</Text>
        <Text style={[styles.period, { color: accent }]}>{period}</Text>
      </View>
      <View style={styles.steppers}>
        {stepper('hour', -60, 60)}
        {stepper('5 min', -5, 5)}
      </View>

      <View style={styles.presets}>
        {PRESETS.map((p) => {
          const active = p.time.hour === draft.hour && p.time.minute === draft.minute;
          return (
            <TouchableOpacity
              key={p.label}
              style={[styles.preset, active && { borderColor: accent, backgroundColor: COLORS.soft }]}
              onPress={() => setDraft(p.time)}
              accessibilityLabel={`${p.label}, ${formatReminderTime(p.time)}`}
            >
              <Text style={styles.presetLabel}>{p.label}</Text>
              <Text style={styles.presetTime}>{formatReminderTime(p.time)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity style={styles.save} onPress={() => onSave(draft)} accessibilityLabel="Save reminder time">
        <ThemedFill />
        <Text style={styles.saveText}>Save</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.test} onPress={onTest} accessibilityLabel="Send a test notification">
        <Ionicons name="notifications-outline" size={16} color={COLORS.textSecondary} />
        <Text style={styles.testText}>Send a test notification</Text>
      </TouchableOpacity>
    </Sheet>
  );
}

const styles = themed(() => StyleSheet.create({
  clockBox: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 8 },
  clock: { fontSize: 52, fontWeight: '800', color: COLORS.text, letterSpacing: -1.5 },
  period: { fontSize: 20, fontWeight: '700', marginBottom: 10 },
  steppers: { flexDirection: 'row', gap: 12, marginTop: 14 },
  stepper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.soft,
    borderRadius: 16,
    padding: 6,
  },
  stepBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  stepLabel: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  presets: { flexDirection: 'row', gap: 8, marginTop: 16 },
  preset: { flex: 1, borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  presetLabel: { fontSize: 12.5, fontWeight: '700', color: COLORS.text },
  presetTime: { fontSize: 11.5, color: COLORS.textSecondary, marginTop: 2 },
  save: { marginTop: 18, height: 54, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  test: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14 },
  testText: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
}));
