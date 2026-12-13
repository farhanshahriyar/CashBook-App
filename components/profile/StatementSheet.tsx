import React, { useMemo, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../ui/Typography';
import { ThemedFill } from '../ui/ThemedFill';
import { Sheet } from './Sheet';
import { useTheme } from '../../contexts/ThemeContext';
import { COLORS, themed } from '../../lib/constants';
import { STATEMENT_PERIODS, statementPeriod, summarizeStatement, type ReportTx, type StatementPeriodKind } from '../../lib/report';
import { formatTaka } from '../../lib/money';

/** Pick the period for the PDF statement, with a live count of what it will contain. */
export function StatementSheet({
  visible,
  transactions,
  busy,
  onClose,
  onCreate,
}: {
  visible: boolean;
  transactions: ReportTx[];
  busy: boolean;
  onClose: () => void;
  onCreate: (kind: StatementPeriodKind) => void;
}) {
  const { accent } = useTheme();
  const [kind, setKind] = useState<StatementPeriodKind>('this-month');
  const preview = useMemo(() => {
    if (!visible) return null;
    const s = summarizeStatement(transactions, statementPeriod(kind, new Date()));
    return { count: s.rows.length, moneyIn: s.moneyIn, moneyOut: s.moneyOut };
  }, [visible, transactions, kind]);

  return (
    <Sheet visible={visible} title="Statement" subtitle="A clean PDF of your money in and out" onClose={onClose}>
      <View style={styles.list}>
        {STATEMENT_PERIODS.map((p) => {
          const active = p.kind === kind;
          return (
            <TouchableOpacity
              key={p.kind}
              style={[styles.option, active && { borderColor: accent, backgroundColor: COLORS.soft }]}
              onPress={() => setKind(p.kind)}
              accessibilityState={{ selected: active }}
              accessibilityLabel={p.label}
            >
              <Text style={[styles.optionText, active && { fontWeight: '700' }]}>{p.label}</Text>
              <Text style={styles.optionSub}>{p.kind === 'all' ? 'Everything recorded' : statementPeriod(p.kind, new Date()).label}</Text>
              <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={20} color={active ? accent : COLORS.muted} />
            </TouchableOpacity>
          );
        })}
      </View>

      {preview && (
        <Text style={styles.preview}>
          {preview.count} {preview.count === 1 ? 'entry' : 'entries'} · in {formatTaka(preview.moneyIn)} · out {formatTaka(preview.moneyOut)}
        </Text>
      )}

      <TouchableOpacity style={styles.create} onPress={() => onCreate(kind)} disabled={busy} accessibilityLabel="Create PDF statement">
        <ThemedFill />
        {busy ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <Ionicons name="document-text-outline" size={18} color="#FFFFFF" />
            <Text style={styles.createText}>Create PDF</Text>
          </>
        )}
      </TouchableOpacity>
    </Sheet>
  );
}

const styles = themed(() => StyleSheet.create({
  list: { gap: 8 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  optionText: { fontSize: 15, fontWeight: '500', color: COLORS.text, width: 116 },
  optionSub: { flex: 1, fontSize: 12.5, color: COLORS.textSecondary },
  preview: { textAlign: 'center', fontSize: 12.5, color: COLORS.textSecondary, marginTop: 14 },
  create: {
    marginTop: 14,
    height: 54,
    borderRadius: 16,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  createText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
}));
