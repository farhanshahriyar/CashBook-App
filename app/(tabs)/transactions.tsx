import React, { useState, useMemo } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Text } from '../../components/ui/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFinance } from '../../contexts/FinanceContext';
import { AppModal } from '../../components/ui/Modal';
import { TransactionForm } from '../../components/finance/TransactionForm';
import { TransactionDetails } from '../../components/finance/TransactionDetails';
import { CATEGORY_BGS, CATEGORY_COLORS, CATEGORY_ICONS, COLORS, INCOME_ICON, statusBarStyle } from '../../lib/constants';
import { formatCurrency } from '../../lib/format';
import { parseLocalDate } from '../../lib/format';
import type { Transaction } from '../../lib/db/queries';
import tw from '../../lib/tw';
import { useTheme } from '../../contexts/ThemeContext';

type FilterType = 'All' | 'Income' | 'Expense';

enum ModalMode {
  NONE,
  CREATE,
  EDIT,
  VIEW,
}

export default function TransactionsScreen() {
  const { transactions, addTransaction, editTransaction, removeTransaction } = useFinance();
  const { accent } = useTheme();
  const [filter, setFilter] = useState<FilterType>('All');
  const [mode, setMode] = useState<ModalMode>(ModalMode.NONE);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  // Group transactions by date
  const groupedTransactions = useMemo(() => {
    const filtered = transactions.filter(tx => {
      if (filter === 'Income') return tx.type === 'income';
      if (filter === 'Expense') return tx.type === 'expense';
      return true;
    });

    // BUG FIX: groups were keyed by weekday + month/day only, so the same date in
    // different years merged into one group. Key by the date itself; show the
    // year in the label when it is not the current year.
    const currentYear = new Date().getFullYear();
    const groups: { [key: string]: { label: string; transactions: typeof transactions } } = {};
    filtered.forEach(tx => {
      if (!groups[tx.date]) {
        const dateObj = parseLocalDate(tx.date);
        const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
        const monthDay = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
        const year = dateObj.getFullYear() !== currentYear ? ` ${dateObj.getFullYear()}` : '';
        groups[tx.date] = { label: `${dayName}, ${monthDay}${year}`, transactions: [] };
      }
      groups[tx.date].transactions.push(tx);
    });

    return Object.entries(groups)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([, value]) => [value.label, value.transactions] as [string, typeof transactions]);
  }, [transactions, filter]);

  const totalIncome = transactions.filter(t => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = transactions.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);

  const openEdit = (tx: Transaction) => {
    setSelectedTx(tx);
    setMode(ModalMode.EDIT);
  };

  const closeModal = () => {
    setSelectedTx(null);
    setMode(ModalMode.NONE);
  };

  const confirmDelete = (tx: Transaction) => {
    const txTitle = tx.note?.split('\n')[0] || tx.category;
    Alert.alert(
      'Delete Transaction',
      `Are you sure you want to delete "${txTitle}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => removeTransaction(tx.id).catch(() => Alert.alert('Error', 'Could not delete the transaction. Please try again.')),
        },
      ]
    );
  };

  // BUG FIX: the database call was not awaited, so a failed save closed the form
  // and lost the entry without telling the user.
  const handleSubmit = async (data: { type: 'income' | 'expense'; amount: number; category: string; note: string; date: string }) => {
    try {
      if (mode === ModalMode.EDIT && selectedTx) {
        await editTransaction({ ...data, id: selectedTx.id });
      } else {
        await addTransaction(data);
      }
      closeModal();
    } catch (err) {
      console.error('Save transaction failed:', err);
      Alert.alert('Not saved', 'Could not save the transaction. Please try again.');
    }
  };

  const getCategoryConfig = (category: string) => {
    const icon = CATEGORY_ICONS[category] || 'ellipsis-horizontal-outline';
    const color = CATEGORY_COLORS[category] || COLORS.textSecondary;
    const bg = CATEGORY_BGS[category] || 'bg-zinc-100';
    return { icon, color, bg };
  };

  const modalTitle = mode === ModalMode.CREATE ? 'Add Transaction' : mode === ModalMode.EDIT ? 'Edit Transaction' : 'Transaction Details';

  return (
    <SafeAreaView style={tw`flex-1 bg-page`}>
      <StatusBar style={statusBarStyle()} />

      {/* Header */}
      <View style={tw`flex-row justify-between items-center px-5 pt-4 pb-3`}>
        {/* Adding a transaction is done with the black + button in the nav bar */}
        <Text style={tw`text-3xl font-bold text-zinc-900`}>Activity</Text>
      </View>

      {/* Summary Pills */}
      <View style={tw`flex-row px-5 mb-3`}>
        <View style={tw`bg-green-100 px-3 py-1.5 rounded-xl flex-row items-center mr-3`}>
          <Ionicons name="arrow-down" size={14} color={COLORS.income} />
          <Text style={tw`text-green-700 font-semibold ml-1 text-sm`}>+{formatCurrency(totalIncome)}</Text>
        </View>
        <View style={tw`bg-red-100 px-3 py-1.5 rounded-xl flex-row items-center`}>
          <Ionicons name="arrow-up" size={14} color={COLORS.expense} />
          <Text style={tw`text-red-700 font-semibold ml-1 text-sm`}>-{formatCurrency(totalExpense)}</Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={tw`flex-row px-5 mb-4`}>
        {(['All', 'Income', 'Expense'] as FilterType[]).map((tab) => (
          <TouchableOpacity
            key={tab}
            onPress={() => setFilter(tab)}
            style={[tw`px-5 py-2 rounded-full mr-3 ${filter === tab ? '' : 'bg-card border border-zinc-200'}`, filter === tab && { backgroundColor: tab === 'Income' ? COLORS.income : tab === 'Expense' ? COLORS.expense : accent }]}
          >
            <Text style={tw`font-semibold ${filter === tab ? 'text-white' : 'text-zinc-600'}`}>
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Transactions List */}
      <ScrollView style={tw`flex-1 px-5`} contentContainerStyle={tw`pb-24`} showsVerticalScrollIndicator={false}>
        {groupedTransactions.map(([dateKey, dayTransactions]) => (
          <View key={dateKey} style={tw`mb-6`}>
            <Text style={tw`text-zinc-500 font-bold text-xs mb-3 tracking-wider uppercase`}>
              {dateKey}
            </Text>
            <View style={tw`bg-card rounded-3xl pt-1 pb-1 pl-3 pr-3 border border-zinc-100`}>
              {dayTransactions.map((tx, index) => {
                const isIncome = tx.type === 'income';
                const conf = getCategoryConfig(tx.category);
                return (
                  <TouchableOpacity
                    key={tx.id}
                    activeOpacity={0.7}
                    onPress={() => {
                      setSelectedTx(tx);
                      setMode(ModalMode.VIEW);
                    }}
                    style={tw`flex-row items-center py-3 ${index !== dayTransactions.length - 1 ? 'border-b border-zinc-100' : ''}`}
                  >
                    <View style={tw`w-11 h-11 rounded-full items-center justify-center ${isIncome ? 'bg-green-50' : 'bg-zinc-100'}`}>
                      <Ionicons
                        name={(isIncome ? INCOME_ICON : conf.icon) as any}
                        size={20}
                        color={isIncome ? COLORS.income : COLORS.text}
                      />
                    </View>

                    <View style={tw`flex-1 ml-4 justify-center`}>
                      <Text style={tw`text-[16px] font-semibold text-zinc-900 pb-0.5`}>
                        {tx.note?.split('\n')[0] || tx.category}
                      </Text>
                      <Text style={tw`text-[13px] text-zinc-500`}>
                        {isIncome ? 'Income' : tx.category}
                      </Text>
                    </View>

                    {/* Edit & Delete Actions */}
                    <View style={tw`flex-row items-center gap-3 mr-3`}>
                      <TouchableOpacity onPress={() => openEdit(tx)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={`Edit ${tx.note?.split('\n')[0] || tx.category}`}>
                        <Ionicons name="pencil-outline" size={18} color={COLORS.muted} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => confirmDelete(tx)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={`Delete ${tx.note?.split('\n')[0] || tx.category}`}>
                        <Ionicons name="trash-outline" size={18} color={COLORS.muted} />
                      </TouchableOpacity>
                    </View>

                    <Text style={[tw`text-[16px] font-bold`, { color: isIncome ? COLORS.income : COLORS.expense }]}>
                      {isIncome ? '+' : '-'}{formatCurrency(tx.amount)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ))}
        {groupedTransactions.length === 0 && (
          <View style={tw`items-center justify-center py-20`}>
            <Text style={tw`text-zinc-400 text-base`}>No transactions found.</Text>
          </View>
        )}
      </ScrollView>

      {/* Modal */}
      <AppModal visible={mode !== ModalMode.NONE} onClose={closeModal} title={modalTitle}>
        {mode === ModalMode.VIEW && selectedTx ? (
          <TransactionDetails tx={selectedTx} />
        ) : (mode === ModalMode.CREATE || mode === ModalMode.EDIT) ? (
          <TransactionForm
            key={mode === ModalMode.EDIT ? `edit-${selectedTx?.id}` : 'create'}
            transaction={mode === ModalMode.EDIT ? selectedTx ?? undefined : undefined}
            onSubmit={handleSubmit}
          />
        ) : null}
      </AppModal>
    </SafeAreaView>
  );
}
