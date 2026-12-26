import React, { useMemo, useState } from 'react';
import { Modal, View, TouchableOpacity, StyleSheet, Pressable } from 'react-native';
import { Text } from './Typography';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, themed } from '../../lib/constants';
import { formatDate, getLocalDateString, parseLocalDate } from '../../lib/format';
import { useTheme } from '../../contexts/ThemeContext';

interface DateFieldProps {
  label: string;
  value: string | null; // YYYY-MM-DD
  onChange: (value: string | null) => void;
  /** Latest selectable date (e.g. today for transactions). */
  maxDate?: string;
  minDate?: string;
  /** Shows a "No date" option. */
  optional?: boolean;
  placeholder?: string;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * A field that opens a small month calendar. Pure JS, so no extra native
 * dependency (and no new app build) is needed.
 */
export function DateField({ label, value, onChange, maxDate, minDate, optional, placeholder = 'Select a date' }: DateFieldProps) {
  const { accent } = useTheme();
  const [open, setOpen] = useState(false);
  const initial = value ? parseLocalDate(value) : new Date();
  const [view, setView] = useState({ y: initial.getFullYear(), m: initial.getMonth() });

  const today = getLocalDateString();

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1).getDay();
    const days = new Date(view.y, view.m + 1, 0).getDate();
    const list: (string | null)[] = Array(first).fill(null);
    for (let d = 1; d <= days; d++) list.push(getLocalDateString(new Date(view.y, view.m, d)));
    return list;
  }, [view]);

  const openPicker = () => {
    const d = value ? parseLocalDate(value) : new Date();
    setView({ y: d.getFullYear(), m: d.getMonth() });
    setOpen(true);
  };

  const shift = (delta: number) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  const disabled = (d: string) => (maxDate !== undefined && d > maxDate) || (minDate !== undefined && d < minDate);
  const monthTitle = new Date(view.y, view.m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={styles.input} onPress={openPicker} activeOpacity={0.7} accessibilityLabel={`${label}: ${value ? formatDate(value) : 'not set'}`}>
        <Ionicons name="calendar-outline" size={18} color={COLORS.textSecondary} />
        <Text style={[styles.inputText, !value && styles.placeholder]}>
          {value ? (value === today ? `Today, ${formatDate(value)}` : formatDate(value)) : placeholder}
        </Text>
        <Ionicons name="chevron-down" size={16} color={COLORS.textSecondary} />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.monthRow}>
              <TouchableOpacity onPress={() => shift(-1)} style={styles.navBtn} accessibilityLabel="Previous month">
                <Ionicons name="chevron-back" size={20} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.monthTitle}>{monthTitle}</Text>
              <TouchableOpacity onPress={() => shift(1)} style={styles.navBtn} accessibilityLabel="Next month">
                <Ionicons name="chevron-forward" size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.grid}>
              {WEEKDAYS.map((w, i) => (
                <Text key={`w${i}`} style={[styles.cell, styles.weekday]}>{w}</Text>
              ))}
              {cells.map((d, i) => {
                if (!d) return <View key={`e${i}`} style={styles.cell} />;
                const isSel = d === value;
                const isOff = disabled(d);
                return (
                  <TouchableOpacity
                    key={d}
                    disabled={isOff}
                    onPress={() => { onChange(d); setOpen(false); }}
                    style={styles.cell}
                    accessibilityLabel={formatDate(d)}
                  >
                    <View style={[styles.day, isSel && { backgroundColor: accent }, d === today && !isSel && [styles.dayToday, { borderColor: accent }]]}>
                      <Text style={[styles.dayText, isSel && styles.dayTextSelected, isOff && styles.dayTextOff]}>
                        {Number(d.slice(8))}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.footer}>
              {optional && (
                <TouchableOpacity onPress={() => { onChange(null); setOpen(false); }} style={styles.footerBtn}>
                  <Text style={styles.footerBtnText}>No date</Text>
                </TouchableOpacity>
              )}
              {!disabled(today) && (
                <TouchableOpacity onPress={() => { onChange(today); setOpen(false); }} style={styles.footerBtn}>
                  <Text style={[styles.footerBtnText, { color: accent }]}>Today</Text>
                </TouchableOpacity>
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  field: { marginBottom: 18 },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 1, marginBottom: 8 },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    backgroundColor: COLORS.card,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  inputText: { flex: 1, fontSize: 15, color: COLORS.text },
  placeholder: { color: COLORS.textSecondary },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: COLORS.card, borderRadius: 24, padding: 16 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  navBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.soft },
  monthTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // 14.28% (not 100/7 %): the exact value rounds up on some devices and the
  // 7th column wrapped onto a new row, shifting every date by one weekday.
  cell: { width: '14.28%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  weekday: { fontSize: 12, fontWeight: '700', color: COLORS.muted, textAlign: 'center', textAlignVertical: 'center' },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dayToday: { borderWidth: 1 },
  dayText: { fontSize: 15, color: COLORS.text, fontWeight: '500' },
  dayTextSelected: { color: '#FFFFFF', fontWeight: '700' },
  dayTextOff: { color: COLORS.faint },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
  footerBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
  footerBtnText: { fontSize: 15, fontWeight: '700', color: COLORS.textSecondary },
}));
