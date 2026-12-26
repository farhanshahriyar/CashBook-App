import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Text } from '../../components/ui/Typography';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFinance } from '../../contexts/FinanceContext';
import { useUser } from '../../contexts/UserContext';
import { usePlanner } from '../../contexts/PlannerContext';
import { BalanceCard } from '../../components/finance/BalanceCard';
import { CashFlowCard } from '../../components/finance/CashFlowCard';
import { AppModal } from '../../components/ui/Modal';
import { TransactionDetails } from '../../components/finance/TransactionDetails';
import { COLORS, CATEGORY_ICONS, INCOME_ICON, themed, badge, currentScheme, statusBarStyle } from '../../lib/constants';
import { formatCurrency, formatDate, getLocalDateString } from '../../lib/format';
import { billStatus, daysBetween, sortBillsByDue, type BillStatus } from '../../lib/planner';
import type { Transaction } from '../../lib/db/queries';
import { useTheme } from '../../contexts/ThemeContext';
import { AvatarContent } from '../../components/profile/Avatar';

export default function DashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { balance, monthlyIncome, monthlyExpense, transactions, goals, loading } = useFinance();
  const { profile } = useUser();
  const { accent } = useTheme();
  const { bills, budgetStatuses } = usePlanner();
  const recentTransactions = transactions.slice(0, 5);
  const activeGoals = goals.slice(0, 3);
  const [viewTx, setViewTx] = useState<Transaction | null>(null);

  const today = getLocalDateString();
  const upcomingBills = sortBillsByDue(bills).filter((b) => b.isActive).slice(0, 3);
  const overBudget = budgetStatuses.filter((b) => b.state === 'over').length;
  const nearBudget = budgetStatuses.filter((b) => b.state === 'warning').length;

  // "Add" lives in the floating + button of the nav bar, so it is not repeated here.
  const quickActions: { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void }[] = [
    { key: 'budgets', label: 'Budgets', icon: 'pie-chart-outline', onPress: () => router.push('/budgets') },
    { key: 'bills', label: 'Bills', icon: 'calendar-outline', onPress: () => router.push('/bills') },
    { key: 'debts', label: 'Lend & Borrow', icon: 'people-outline', onPress: () => router.push('/debts') },
  ];

  const billLabel = (status: BillStatus, dueDate: string) => {
    const days = daysBetween(today, dueDate);
    if (status === 'overdue') return 'Overdue by ' + -days + (days === -1 ? ' day' : ' days');
    if (status === 'due-today') return 'Due today';
    return 'Due ' + formatDate(dueDate);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <Text style={styles.loading}>Loading...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style={statusBarStyle()} />

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>

        {/* Header: greeting + dark balance card */}
        <View style={styles.headerBackground}>
          <SafeAreaView edges={['top']}>
            <View style={styles.headerTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.welcomeText}>{greeting()}</Text>
                <Text style={styles.nameText} numberOfLines={1}>{profile?.fullName || 'Guest User'}</Text>
              </View>
              <TouchableOpacity style={styles.avatarContainer} onPress={() => router.push('/(tabs)/settings')} accessibilityLabel="Open profile">
                <AvatarContent initials={profile?.fullName ? profile.fullName.charAt(0).toUpperCase() : 'G'} textStyle={styles.avatarText} />
              </TouchableOpacity>
            </View>

            <View style={styles.balanceSection}>
              <BalanceCard
                balance={balance}
                monthlyIncome={monthlyIncome}
                monthlyExpense={monthlyExpense}
              />
            </View>
          </SafeAreaView>
        </View>

        {/* Bottom Content Section */}
        <View style={styles.contentSection}>
          
          {/* Quick Actions */}
          <View style={styles.quickRow}>
            {quickActions.map((a) => (
              <TouchableOpacity key={a.key} style={styles.quickItem} onPress={a.onPress} activeOpacity={0.75} accessibilityLabel={a.label}>
                <View style={styles.quickIcon}>
                  <Ionicons name={a.icon} size={20} color={COLORS.text} />
                </View>
                <Text style={styles.quickLabel} numberOfLines={1}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Budget attention banner */}
          {(overBudget > 0 || nearBudget > 0) && (
            <TouchableOpacity style={styles.alertBanner} onPress={() => router.push('/budgets')} activeOpacity={0.8}>
              <Ionicons name="warning-outline" size={18} color={COLORS.warn} />
              <Text style={styles.alertText}>
                {overBudget > 0
                  ? overBudget + (overBudget === 1 ? ' budget' : ' budgets') + ' exceeded this month'
                  : nearBudget + (nearBudget === 1 ? ' budget is' : ' budgets are') + ' above 80% this month'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.warn} />
            </TouchableOpacity>
          )}

          {/* Weekly in/out and running balance */}
          <CashFlowCard transactions={transactions} bills={bills} today={today} accent={accent} />

          {/* Upcoming Bills */}
          {upcomingBills.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Upcoming Bills</Text>
                <TouchableOpacity onPress={() => router.push('/bills')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.sectionLink}>See all</Text>
                </TouchableOpacity>
              </View>
              <View style={[styles.txCard, { marginBottom: 24 }]}>
                {upcomingBills.map((bill, index) => {
                  const status = billStatus(bill, today);
                  return (
                    <TouchableOpacity key={bill.id} activeOpacity={0.7} onPress={() => router.push('/bills')}>
                      {index > 0 && <View style={styles.txDivider} />}
                      <View style={styles.txRow}>
                        <View style={[styles.txIcon, { backgroundColor: BILL_TONE[status].bg }]}>
                          <Ionicons name="receipt-outline" size={18} color={BILL_TONE[status].fg} />
                        </View>
                        <View style={styles.txInfo}>
                          <Text style={styles.txTitle} numberOfLines={1}>{bill.title}</Text>
                          <Text style={[styles.txCategory, { color: BILL_TONE[status].fg }]}>
                            {billLabel(status, bill.dueDate)}
                          </Text>
                        </View>
                        <Text style={[styles.txAmount, { color: COLORS.text }]}>{formatCurrency(bill.amount)}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {/* Active Goals */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Active Goals</Text>
            {activeGoals.length > 0 && (
              <Text style={styles.sectionCount}>{goals.length} total</Text>
            )}
          </View>

          {activeGoals.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="flag-outline" size={24} color={COLORS.muted} />
              <Text style={styles.emptyCardText}>No active goals yet</Text>
            </View>
          ) : (
            <View style={styles.goalsCard}>
              {activeGoals.map((goal, index) => {
                const progress = goal.targetAmount > 0
                  ? Math.min((goal.savedAmount / goal.targetAmount) * 100, 100)
                  : 0;
                const goalColor = goal.color || accent;

                return (
                  <React.Fragment key={goal.id}>
                    {index > 0 && <View style={styles.goalDivider} />}
                    <View style={styles.goalRow}>
                      <View style={[styles.goalIcon, { backgroundColor: goalColor + '18' }]}>
                        <Text style={styles.goalEmoji}>{goal.emoji || '🎯'}</Text>
                      </View>
                      <View style={styles.goalInfo}>
                        <Text style={styles.goalTitle} numberOfLines={1}>{goal.title}</Text>
                        <View style={styles.goalBarTrack}>
                          <View
                            style={[
                              styles.goalBarFill,
                              {
                                width: `${progress}%`,
                                backgroundColor: goalColor,
                              },
                            ]}
                          />
                        </View>
                      </View>
                      <View style={styles.goalAmounts}>
                        <Text style={styles.goalSaved}>{formatCurrency(goal.savedAmount)}</Text>
                        <Text style={styles.goalTarget}>of {formatCurrency(goal.targetAmount)}</Text>
                      </View>
                    </View>
                  </React.Fragment>
                );
              })}
            </View>
          )}

          {/* Recent Transactions */}
          <View style={[styles.sectionHeader, { marginTop: 24 }]}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            {recentTransactions.length > 0 && (
              <Text style={styles.sectionCount}>{transactions.length} total</Text>
            )}
          </View>

          {recentTransactions.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="receipt-outline" size={24} color={COLORS.muted} />
              <Text style={styles.emptyCardText}>No transactions yet</Text>
            </View>
          ) : (
            <View style={styles.txCard}>
              {recentTransactions.map((tx, index) => {
                const isIncome = tx.type === 'income';
                const icon = isIncome
                  ? INCOME_ICON
                  : (CATEGORY_ICONS[tx.category] || 'ellipsis-horizontal-outline');
                const iconColor = isIncome ? COLORS.income : COLORS.text;
                const iconBg = isIncome ? COLORS.incomeLight : COLORS.soft;

                return (
                  <TouchableOpacity key={tx.id} activeOpacity={0.7} onPress={() => setViewTx(tx)}>
                    {index > 0 && <View style={styles.txDivider} />}
                    <View style={styles.txRow}>
                      <View style={[styles.txIcon, { backgroundColor: iconBg }]}>
                        <Ionicons name={icon as any} size={18} color={iconColor} />
                      </View>
                      <View style={styles.txInfo}>
                        <Text style={styles.txTitle} numberOfLines={1}>
                          {tx.note?.split('\n')[0] || tx.category}
                        </Text>
                        <Text style={styles.txCategory}>
                          {isIncome ? 'Income' : tx.category}
                        </Text>
                      </View>
                      <Text style={[styles.txAmount, { color: isIncome ? COLORS.income : COLORS.expense }]}>
                        {isIncome ? '+' : '-'}{formatCurrency(tx.amount)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={{ height: 44 }} />
        </View>
      </ScrollView>
      {/* Keeps scrolled content from running under the status bar */}
      <View style={[styles.statusCover, { height: insets.top }]} pointerEvents="none" />

      {/* View Modal */}
      <AppModal visible={!!viewTx} onClose={() => setViewTx(null)} title="Transaction Details">
        {viewTx && <TransactionDetails tx={viewTx} />}
      </AppModal>
    </View>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const BILL_TONE: Record<BillStatus, { fg: string; bg: string }> = themed(() => ({
  overdue: badge(COLORS.expense, '#FEE2E2', currentScheme()),
  'due-today': badge(COLORS.warn, '#FEF3C7', currentScheme()),
  'due-soon': badge(COLORS.warn, '#FEF3C7', currentScheme()),
  upcoming: badge('#2563EB', '#DBEAFE', currentScheme()),
  paid: badge(COLORS.income, '#DCFCE7', currentScheme()),
}));

const CARD = themed(() => ({
  backgroundColor: COLORS.card,
  borderRadius: 24,
  borderWidth: 1,
  borderColor: COLORS.border,
} as const));

const styles = themed(() => StyleSheet.create({
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  quickItem: {
    ...CARD,
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 20,
  },
  quickIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickLabel: { fontSize: 12.5, fontWeight: '600', color: COLORS.text },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.warnBg,
    borderWidth: 1,
    borderColor: COLORS.warnBorder,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  alertText: { flex: 1, fontSize: 13, fontWeight: '600', color: COLORS.warnText },
  sectionLink: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center' },
  loading: { fontSize: 16, color: COLORS.textSecondary },
  scrollView: { flex: 1 },
  statusCover: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: COLORS.background },

  // Header
  headerBackground: { paddingHorizontal: 20 },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
  },
  welcomeText: { fontSize: 14, color: COLORS.textSecondary, marginBottom: 2 },
  nameText: { fontSize: 22, fontWeight: '700', color: COLORS.text, letterSpacing: -0.3 },
  avatarContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
    overflow: 'hidden',
  },
  avatarText: { fontSize: 17, fontWeight: '700', color: COLORS.text },
  balanceSection: { marginTop: 18 },

  // Content
  contentSection: { paddingHorizontal: 20, paddingTop: 16 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text },
  sectionCount: { fontSize: 13, fontWeight: '500', color: COLORS.muted },

  // Empty State
  emptyCard: { ...CARD, paddingVertical: 32, alignItems: 'center', justifyContent: 'center' },
  emptyCardText: { fontSize: 14, color: COLORS.muted, marginTop: 8 },

  // Goals
  goalsCard: { ...CARD, paddingHorizontal: 16, paddingVertical: 6 },
  goalRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  goalDivider: { height: 1, backgroundColor: COLORS.border },
  goalIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  goalEmoji: { fontSize: 19 },
  goalInfo: { flex: 1, marginRight: 14 },
  goalTitle: { fontSize: 15, fontWeight: '600', color: COLORS.text, marginBottom: 8 },
  goalBarTrack: { height: 5, backgroundColor: COLORS.soft, borderRadius: 3, overflow: 'hidden' },
  goalBarFill: { height: '100%', borderRadius: 3 },
  goalAmounts: { alignItems: 'flex-end', minWidth: 70 },
  goalSaved: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  goalTarget: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },

  // Transactions
  txCard: { ...CARD, paddingHorizontal: 16, paddingVertical: 6 },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  txDivider: { height: 1, backgroundColor: COLORS.border },
  txIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  txInfo: { flex: 1 },
  txTitle: { fontSize: 15, fontWeight: '600', color: COLORS.text, marginBottom: 2 },
  txCategory: { fontSize: 12.5, color: COLORS.muted },
  txAmount: { fontSize: 15, fontWeight: '700' },
}));
