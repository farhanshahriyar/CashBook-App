import React, { useMemo, useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { Text } from '../components/ui/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFinance } from '../contexts/FinanceContext';
import { usePlanner } from '../contexts/PlannerContext';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { AppModal } from '../components/ui/Modal';
import { TextField, PrimaryButton, ProgressBar } from '../components/ui/FormBits';
import { CATEGORY_ICONS, COLORS, TRANSACTION_CATEGORIES, themed, isDark, statusBarStyle } from '../lib/constants';
import { formatCurrency, formatMonth, getLocalDateString, getMonthKey } from '../lib/format';
import { amountError, parseAmount, roundMoney } from '../lib/money';
import { spendingByCategory, type BudgetState } from '../lib/planner';
import { useTheme } from '../contexts/ThemeContext';
import { currencyCode } from '../lib/currency';

const STATE_COLOR: Record<BudgetState, string> = themed(() => ({
  ok: COLORS.primary,
  warning: COLORS.warn,
  over: COLORS.expense,
}));

export default function BudgetsScreen() {
  const { transactions } = useFinance();
  const { budgetStatuses, setBudget, removeBudget } = usePlanner();
  const { accent } = useTheme();
  const [editing, setEditing] = useState<string | null>(null);
  const [limitText, setLimitText] = useState('');
  const [saving, setSaving] = useState(false);

  const monthKey = getMonthKey();
  const spent = useMemo(() => spendingByCategory(transactions, monthKey), [transactions, monthKey]);
  const budgeted = new Set(budgetStatuses.map((b) => b.category));
  const unbudgeted = TRANSACTION_CATEGORIES.filter((c) => !budgeted.has(c));

  const totalLimit = roundMoney(budgetStatuses.reduce((s, b) => s + b.limit, 0));
  const totalSpent = roundMoney(budgetStatuses.reduce((s, b) => s + b.spent, 0));
  const totalPct = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;

  // Days left in the month, for a "per day" spending guide
  const now = new Date();
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  const perDay = totalLimit > totalSpent ? (totalLimit - totalSpent) / daysLeft : 0;

  const openEditor = (category: string) => {
    const current = budgetStatuses.find((b) => b.category === category);
    setLimitText(current ? String(current.limit) : '');
    setEditing(category);
  };

  const parsedLimit = parseAmount(limitText);
  const limitMessage = limitText.length > 0 ? amountError(limitText) : null;

  const save = async () => {
    if (!editing || parsedLimit === null) return;
    setSaving(true);
    try {
      await setBudget(editing, parsedLimit);
      setEditing(null);
    } catch (err) {
      console.error('Save budget failed:', err);
      Alert.alert('Not saved', 'Could not save the budget. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!editing) return;
    const category = editing;
    Alert.alert('Remove budget', `Stop tracking a monthly limit for ${category}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeBudget(category);
            setEditing(null);
          } catch {
            Alert.alert('Error', 'Could not remove the budget. Please try again.');
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style={statusBarStyle()} />
      <ScreenHeader title="Budgets" subtitle={formatMonth(getLocalDateString())} />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Summary */}
        <View style={styles.summary}>
          <Text style={styles.summaryLabel}>Spent of budgeted</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryValue}>{formatCurrency(totalSpent)}</Text>
            <Text style={styles.summaryOf}> / {formatCurrency(totalLimit)}</Text>
          </View>
          <ProgressBar percent={totalPct} color={totalPct > 100 ? COLORS.expense : totalPct >= 80 ? COLORS.warn : accent} height={10} />
          <Text style={styles.summaryHint}>
            {budgetStatuses.length === 0
              ? 'Set a monthly limit for a category below to start.'
              : totalSpent > totalLimit
                ? `${formatCurrency(totalSpent - totalLimit)} over your total budget.`
                : `${formatCurrency(perDay)} per day keeps you on track for the next ${daysLeft} day${daysLeft === 1 ? '' : 's'}.`}
          </Text>
        </View>

        {/* Budgeted categories */}
        {budgetStatuses.length > 0 && <Text style={styles.section}>YOUR BUDGETS</Text>}
        {budgetStatuses.map((b) => {
          const color = STATE_COLOR[b.state];
          return (
            <TouchableOpacity key={b.category} style={styles.card} onPress={() => openEditor(b.category)} activeOpacity={0.8} accessibilityLabel={`${b.category} budget`}>
              <View style={styles.cardTop}>
                <View style={styles.catIcon}>
                  <Ionicons name={(CATEGORY_ICONS[b.category] || 'pricetag-outline') as any} size={20} color={COLORS.text} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.catName}>{b.category}</Text>
                  <Text style={styles.catSub}>
                    {formatCurrency(b.spent)} of {formatCurrency(b.limit)}
                  </Text>
                </View>
                <View style={[styles.pill, { backgroundColor: color + '1A' }]}>
                  <Text style={[styles.pillText, { color }]}>{Math.round(b.percent)}%</Text>
                </View>
              </View>
              <ProgressBar percent={b.percent} color={color} />
              <Text style={[styles.remaining, b.state === 'over' && { color: COLORS.expense }]}>
                {b.remaining >= 0 ? `${formatCurrency(b.remaining)} left` : `${formatCurrency(-b.remaining)} over budget`}
              </Text>
            </TouchableOpacity>
          );
        })}

        {/* Not yet budgeted */}
        {unbudgeted.length > 0 && <Text style={styles.section}>NOT BUDGETED</Text>}
        <View style={styles.listCard}>
          {unbudgeted.map((c, i) => (
            <TouchableOpacity
              key={c}
              style={[styles.listRow, i < unbudgeted.length - 1 && styles.listBorder]}
              onPress={() => openEditor(c)}
              activeOpacity={0.7}
              accessibilityLabel={`Set budget for ${c}`}
            >
              <View style={styles.catIconSm}>
                <Ionicons name={(CATEGORY_ICONS[c] || 'pricetag-outline') as any} size={16} color={COLORS.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.listName}>{c}</Text>
                <Text style={styles.catSub}>{formatCurrency(spent[c] ?? 0)} spent this month</Text>
              </View>
              <Text style={[styles.setLink, { color: accent }]}>Set limit</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <AppModal visible={editing !== null} onClose={() => setEditing(null)} title={editing ? `${editing} budget` : 'Budget'}>
        {editing && (
          <View style={styles.form}>
            <Text style={styles.formHint}>
              Spent this month: <Text style={{ fontWeight: '700', color: COLORS.text }}>{formatCurrency(spent[editing] ?? 0)}</Text>
            </Text>
            <TextField
              label={`MONTHLY LIMIT (${currencyCode()})`}
              value={limitText}
              onChangeText={setLimitText}
              keyboardType="decimal-pad"
              placeholder="e.g. 5000"
              error={limitMessage}
              autoFocus
            />
            <Text style={styles.formNote}>Your daily reminder mentions it once you pass 80% and if you go over.</Text>
            <PrimaryButton title="Save Budget" onPress={save} disabled={parsedLimit === null} loading={saving} />
            {budgeted.has(editing) && (
              <TouchableOpacity onPress={remove} style={styles.removeBtn}>
                <Ionicons name="trash-outline" size={18} color={COLORS.expense} />
                <Text style={styles.removeText}>Remove budget</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </AppModal>
    </SafeAreaView>
  );
}

const styles = themed(() => StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { paddingHorizontal: 20, paddingBottom: 48 },
  summary: {
    backgroundColor: COLORS.card,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  summaryLabel: { fontSize: 14, color: COLORS.textSecondary, fontWeight: '500', marginBottom: 6 },
  summaryRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 14 },
  summaryValue: { fontSize: 30, fontWeight: '800', color: COLORS.text },
  summaryOf: { fontSize: 16, color: COLORS.textSecondary, fontWeight: '500' },
  summaryHint: { fontSize: 13, color: COLORS.textSecondary, marginTop: 10, lineHeight: 19 },
  section: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 0.5, marginTop: 20, marginBottom: 10, marginLeft: 4 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  catIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.soft, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  catIconSm: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.soft, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  catName: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  catSub: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  pillText: { fontSize: 13, fontWeight: '800' },
  remaining: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 8, fontWeight: '500' },
  listCard: { backgroundColor: COLORS.card, borderRadius: 20, paddingHorizontal: 16, borderWidth: 1, borderColor: COLORS.border },
  listRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  listBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.soft },
  listName: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  setLink: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  form: { paddingHorizontal: 20 },
  formHint: { fontSize: 14, color: COLORS.textSecondary, marginBottom: 18 },
  formNote: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: -8, marginBottom: 20 },
  removeBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, marginTop: 8 },
  removeText: { fontSize: 15, fontWeight: '700', color: COLORS.expense },
}));
