import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '../ui/Typography';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SURFACE, themed } from '../../lib/constants';
import { formatCurrency } from '../../lib/format';
import { ThemedFill } from '../ui/ThemedFill';

interface BalanceCardProps {
  balance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthLabel?: string;
}

/** Dark ink card: the one strong element on the Overview screen. */
export function BalanceCard({ balance, monthlyIncome, monthlyExpense, monthLabel }: BalanceCardProps) {
  return (
    <View style={styles.card}>
      <ThemedFill />
      <Text style={styles.label}>Total balance</Text>
      <Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>
        {formatCurrency(balance)}
      </Text>

      <View style={styles.row}>
        <View style={styles.stat}>
          <View style={[styles.statIcon, styles.incomeIcon]}>
            <Ionicons name="arrow-down" size={14} color={SURFACE.incomeOnDark} />
          </View>
          <View style={styles.statText}>
            <Text style={styles.statLabel}>Income{monthLabel ? ` · ${monthLabel}` : ''}</Text>
            <Text style={styles.statValue} numberOfLines={1}>{formatCurrency(monthlyIncome)}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.stat}>
          <View style={[styles.statIcon, styles.expenseIcon]}>
            <Ionicons name="arrow-up" size={14} color={SURFACE.expenseOnDark} />
          </View>
          <View style={styles.statText}>
            <Text style={styles.statLabel}>Expenses{monthLabel ? ` · ${monthLabel}` : ''}</Text>
            <Text style={styles.statValue} numberOfLines={1}>{formatCurrency(monthlyExpense)}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  card: {
    backgroundColor: SURFACE.ink,
    borderRadius: 28,
    padding: 22,
    overflow: 'hidden',
  },
  label: { fontSize: 13.5, color: 'rgba(255,255,255,0.82)', fontWeight: '500', textAlign: 'center' },
  balance: {
    fontSize: 40,
    fontWeight: '800',
    color: COLORS.white,
    marginTop: 6,
    marginBottom: 22,
    letterSpacing: -1,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: SURFACE.lineOnDark,
  },
  // Each half is centred under the centred balance
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  statText: { flexShrink: 1 },
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  // Green / red keep their meaning on every theme color
  incomeIcon: { backgroundColor: 'rgba(134,239,172,0.18)' },
  expenseIcon: { backgroundColor: 'rgba(252,165,165,0.18)' },
  statLabel: { fontSize: 12, color: 'rgba(255,255,255,0.82)', marginBottom: 2 },
  statValue: { fontSize: 16, fontWeight: '700', color: COLORS.white },
  divider: { width: 1, height: 32, backgroundColor: SURFACE.lineOnDark, marginHorizontal: 12 },
}));
