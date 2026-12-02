import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFinance } from '../../contexts/FinanceContext';
import { useUser } from '../../contexts/UserContext';
import { usePlanner } from '../../contexts/PlannerContext';
import { TransactionForm } from '../../components/finance/TransactionForm';
import { BalanceCard } from '../../components/finance/BalanceCard';
import { AppModal } from '../../components/ui/Modal';
import { TransactionDetails } from '../../components/finance/TransactionDetails';
import { COLORS, CATEGORY_ICONS, CATEGORY_COLORS, INCOME_ICON } from '../../lib/constants';
import { formatCurrency, formatDate, getLocalDateString } from '../../lib/format';
import { billStatus, daysBetween, sortBillsByDue, type BillStatus } from '../../lib/planner';
import type { Transaction } from '../../lib/db/queries';

export default function DashboardScreen() {
  const router = useRouter();
  const { balance, monthlyIncome, monthlyExpense, transactions, goals, loading, addTransaction } = useFinance();
  const { profile } = useUser();
  const { bills, budgetStatuses } = usePlanner();
  const recentTransactions = transactions.slice(0, 5);
  const activeGoals = goals.slice(0, 3);
  const [viewTx, setViewTx] = useState<Transaction | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const today = getLocalDateString();
  const upcomingBills = sortBillsByDue(bills).filter((b) => b.isActive).slice(0, 3);
  const overBudget = budgetStatuses.filter((b) => b.state === 'over').length;
  const nearBudget = budgetStatuses.filter((b) => b.state === 'warning').length;

  const handleAdd = async (data: { type: 'income' | 'expense'; amount: number; category: string; note: string; date: string }) => {
    try {
      await addTransaction(data);
      setShowAdd(false);
    } catch (err) {
      console.error('Save transaction failed:', err);
      Alert.alert('Not saved', 'Could not save the transaction. Please try again.');
    }
  };

  const quickActions: { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; tint: string; bg: string; onPress: () => void }[] = [
    { key: 'add', label: 'Add', icon: 'add-circle-outline', tint: COLORS.primary, bg: '#DCFCE7', onPress: () => setShowAdd(true) },
    { key: 'budgets', label: 'Budgets', icon: 'pie-chart-outline', tint: '#7C3AED', bg: '#EDE9FE', onPress: () => router.push('/budgets') },
    { key: 'bills', label: 'Bills', icon: 'calendar-outline', tint: '#2563EB', bg: '#DBEAFE', onPress: () => router.push('/bills') },
    { key: 'debts', label: 'Lend/Borrow', icon: 'people-outline', tint: '#D97706', bg: '#FEF3C7', onPress: () => router.push('/debts') },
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
      <StatusBar style="light" translucent={true} />
      
      <ScrollView bounces={false} style={styles.scrollView} showsVerticalScrollIndicator={false}>
        
        {/* Top Header Section (Green Background) — UNTOUCHED */}
        <View style={styles.headerBackground}>
          <SafeAreaView>
            <View style={styles.headerTop}>
              <View>
                <Text style={styles.welcomeText}>Welcome,</Text>
                <Text style={styles.nameText}>{profile?.fullName || 'Guest User'} 👋</Text>
              </View>
              <View style={styles.avatarContainer}>
                <Text style={styles.avatarText}>
                  {profile?.fullName ? profile.fullName.charAt(0).toUpperCase() : 'G'}
                </Text>
              </View>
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
                <View style={[styles.quickIcon, { backgroundColor: a.bg }]}>
                  <Ionicons name={a.icon} size={22} color={a.tint} />
                </View>
                <Text style={styles.quickLabel} numberOfLines={1}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Budget attention banner */}
          {(overBudget > 0 || nearBudget > 0) && (
            <TouchableOpacity style={styles.alertBanner} onPress={() => router.push('/budgets')} activeOpacity={0.8}>
              <Ionicons name="warning-outline" size={18} color="#B45309" />
              <Text style={styles.alertText}>
                {overBudget > 0
                  ? overBudget + (overBudget === 1 ? ' budget' : ' budgets') + ' exceeded this month'
                  : nearBudget + (nearBudget === 1 ? ' budget is' : ' budgets are') + ' above 80% this month'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color="#B45309" />
            </TouchableOpacity>
          )}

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
              <Ionicons name="flag-outline" size={24} color="#94A3B8" />
              <Text style={styles.emptyCardText}>No active goals yet</Text>
            </View>
          ) : (
            <View style={styles.goalsCard}>
              {activeGoals.map((goal, index) => {
                const progress = goal.targetAmount > 0
                  ? Math.min((goal.savedAmount / goal.targetAmount) * 100, 100)
                  : 0;
                const goalColor = goal.color || '#16A34A';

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
              <Ionicons name="receipt-outline" size={24} color="#94A3B8" />
              <Text style={styles.emptyCardText}>No transactions yet</Text>
            </View>
          ) : (
            <View style={styles.txCard}>
              {recentTransactions.map((tx, index) => {
                const isIncome = tx.type === 'income';
                const icon = isIncome
                  ? INCOME_ICON
                  : (CATEGORY_ICONS[tx.category] || 'ellipsis-horizontal-outline');
                const iconColor = isIncome
                  ? '#16A34A'
                  : (CATEGORY_COLORS[tx.category] || '#64748B');
                const iconBg = isIncome ? '#DCFCE7' : '#F8FAFC';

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
                      <Text style={[styles.txAmount, { color: isIncome ? '#16A34A' : '#EF4444' }]}>
                        {isIncome ? '+' : '-'}{formatCurrency(tx.amount)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Bottom spacer for tab bar */}
          <View style={{ height: 100 }} />
        </View>
      </ScrollView>

      {/* View Modal */}
      <AppModal visible={!!viewTx} onClose={() => setViewTx(null)} title="Transaction Details">
        {viewTx && <TransactionDetails tx={viewTx} />}
      </AppModal>

      {/* Quick add */}
      <AppModal visible={showAdd} onClose={() => setShowAdd(false)} title="Add Transaction">
        {showAdd && <TransactionForm onSubmit={handleAdd} />}
      </AppModal>
    </View>
  );
}

const BILL_TONE: Record<BillStatus, { fg: string; bg: string }> = {
  overdue: { fg: '#DC2626', bg: '#FEE2E2' },
  'due-today': { fg: '#D97706', bg: '#FEF3C7' },
  'due-soon': { fg: '#D97706', bg: '#FEF3C7' },
  upcoming: { fg: '#2563EB', bg: '#DBEAFE' },
  paid: { fg: '#16A34A', bg: '#DCFCE7' },
};

const styles = StyleSheet.create({
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 16,
  },
  quickItem: { flex: 1, alignItems: 'center' },
  quickIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickLabel: { fontSize: 12, fontWeight: '600', color: '#334155' },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  alertText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#92400E' },
  sectionLink: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  center: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loading: {
    fontSize: 16,
    color: COLORS.textSecondary,
  },
  scrollView: {
    flex: 1,
  },

  // Header — UNTOUCHED
  headerBackground: {
    backgroundColor: COLORS.primary,
    paddingBottom: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  welcomeText: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    marginBottom: 4,
  },
  nameText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  avatarContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  balanceSection: {
    paddingHorizontal: 20,
    marginTop: 16,
  },

  // Content
  contentSection: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  sectionCount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#94A3B8',
  },

  // Empty State
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  emptyCardText: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 8,
  },

  // Goals
  goalsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  goalDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  goalIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  goalEmoji: {
    fontSize: 20,
  },
  goalInfo: {
    flex: 1,
    marginRight: 14,
  },
  goalTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 8,
  },
  goalBarTrack: {
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
  },
  goalBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  goalAmounts: {
    alignItems: 'flex-end',
    minWidth: 70,
  },
  goalSaved: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  goalTarget: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },

  // Transactions
  txCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  txDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  txIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  txInfo: {
    flex: 1,
  },
  txTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 3,
  },
  txCategory: {
    fontSize: 12,
    color: '#94A3B8',
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '700',
  },
});
