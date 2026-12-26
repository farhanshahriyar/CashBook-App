import React, { useState } from 'react';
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
import { GoalForm } from '../../components/goals/GoalForm';
import { ContributionForm } from '../../components/goals/ContributionForm';
import type { Goal } from '../../lib/db/queries';
import { formatCurrency } from '../../lib/format';
import tw from '../../lib/tw';
import { useTheme } from '../../contexts/ThemeContext';
import { ThemedFill } from '../../components/ui/ThemedFill';
import { statusBarStyle, COLORS } from '../../lib/constants';

enum ModalMode {
  NONE,
  CREATE,
  EDIT,
  CONTRIBUTE,
}

export default function GoalsScreen() {
  const { goals, addGoal, editGoal, removeGoal, contributeGoal } = useFinance();
  const { accent } = useTheme();
  const [mode, setMode] = useState<ModalMode>(ModalMode.NONE);
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(null);

  const totalSaved = goals.reduce((sum, g) => sum + g.savedAmount, 0);
  const totalTarget = goals.reduce((sum, g) => sum + g.targetAmount, 0);

  const openCreate = () => {
    setSelectedGoal(null);
    setMode(ModalMode.CREATE);
  };

  const openEdit = (goal: Goal) => {
    setSelectedGoal(goal);
    setMode(ModalMode.EDIT);
  };

  const openContribute = (goal: Goal) => {
    setSelectedGoal(goal);
    setMode(ModalMode.CONTRIBUTE);
  };

  const closeModal = () => {
    setSelectedGoal(null);
    setMode(ModalMode.NONE);
  };

  const confirmDelete = (goal: Goal) => {
    Alert.alert(
      'Delete Goal',
      `Are you sure you want to delete "${goal.title}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => removeGoal(goal.id).catch(() => Alert.alert('Error', 'Could not delete the goal. Please try again.')),
        },
      ]
    );
  };

  // BUG FIX: database calls were not awaited, so failures were silent.
  const handleGoalSubmit = async (data: { title: string; targetAmount: number; savedAmount: number; emoji: string; color: string }) => {
    try {
      if (mode === ModalMode.EDIT && selectedGoal) {
        await editGoal({ ...data, id: selectedGoal.id });
      } else {
        await addGoal(data);
      }
      closeModal();
    } catch (err) {
      console.error('Save goal failed:', err);
      Alert.alert('Not saved', 'Could not save the goal. Please try again.');
    }
  };

  const handleContributeSubmit = async (amount: number) => {
    if (!selectedGoal) return;
    try {
      await contributeGoal(selectedGoal.id, amount);
      closeModal();
    } catch (err) {
      console.error('Contribution failed:', err);
      Alert.alert('Not saved', 'Could not add the contribution. Please try again.');
    }
  };

  const modalTitle = mode === ModalMode.CREATE
    ? 'New Saving Goal'
    : mode === ModalMode.EDIT
    ? 'Edit Goal'
    : 'Add Contribution';

  return (
    <SafeAreaView style={tw`flex-1 bg-page`}>
      <StatusBar style={statusBarStyle()} />

      {/* Header */}
      <View style={tw`px-5 pt-4 pb-1`}>
        <View style={tw`flex-row justify-between items-center`}>
          <Text style={tw`text-3xl font-bold text-zinc-900`}>Saving Goals</Text>
          <TouchableOpacity
            onPress={openCreate}
            style={tw`w-10 h-10 bg-card border border-zinc-200 rounded-full items-center justify-center`}
            accessibilityLabel="New goal"
          >
            <Ionicons name="add" size={22} color={accent} />
          </TouchableOpacity>
        </View>
        <Text style={tw`text-zinc-500 text-sm mt-1`}>{goals.length} active {goals.length === 1 ? 'goal' : 'goals'}</Text>
      </View>

      {goals.length === 0 ? (
        /* Empty State */
        <View style={tw`flex-1 items-center justify-center px-10`}>
          <View style={tw`w-16 h-16 bg-zinc-100 rounded-full items-center justify-center mb-5`}>
            <Ionicons name="flag-outline" size={28} color={COLORS.muted} />
          </View>
          <Text style={tw`text-xl font-bold text-zinc-900 mb-2`}>No saving goals yet</Text>
          <Text style={tw`text-zinc-500 text-center text-sm mb-6`}>
            Set a goal to start saving
          </Text>
          <TouchableOpacity
            onPress={openCreate}
            style={tw`px-8 py-3.5 rounded-full overflow-hidden`}
          >
            <ThemedFill />
            <Text style={tw`text-white font-bold text-base`}>Create First Goal</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={tw`flex-1 px-5 mt-4`}
          contentContainerStyle={tw`pb-24`}
          showsVerticalScrollIndicator={false}
        >
          {/* Total Summary Card */}
          <View style={tw`bg-card rounded-[24px] p-6 mb-6 border border-zinc-100`}>
            <Text style={tw`text-zinc-500 text-[15px] mb-2 font-medium`}>Total Saved</Text>
            <View style={tw`flex-row items-baseline mb-5`}>
              <Text style={tw`text-[38px] font-black text-zinc-900 tracking-tight`}>{formatCurrency(totalSaved)}</Text>
              <Text style={tw`text-xl text-zinc-500 font-medium ml-2`}>/ {formatCurrency(totalTarget)}</Text>
            </View>
            <View style={tw`w-full bg-soft h-2.5 rounded-full mb-3 overflow-hidden`}>
              <View
                style={[
                  tw`h-full rounded-full`,
                  { backgroundColor: accent, width: `${Math.min(totalTarget > 0 ? (totalSaved / totalTarget) * 100 : 0, 100)}%` },
                ]}
              />
            </View>
            <Text style={tw`text-zinc-500 text-[13.5px] font-medium`}>
              {totalTarget > 0 ? ((totalSaved / totalTarget) * 100).toFixed(0) : 0}% of all goals reached
            </Text>
          </View>

          {/* Goal Cards */}
          {goals.map((goal) => {
            const progress = goal.targetAmount > 0 ? (goal.savedAmount / goal.targetAmount) * 100 : 0;
            const remaining = Math.max(goal.targetAmount - goal.savedAmount, 0);
            const goalColor = goal.color || accent;

            return (
              <View key={goal.id} style={tw`bg-card rounded-[24px] p-5 mb-4 border border-zinc-100`}>
                {/* Card Header */}
                <View style={tw`flex-row items-start justify-between mb-5`}>
                  <View style={tw`flex-row items-center flex-1`}>
                    <View style={[tw`w-12 h-12 rounded-full items-center justify-center`, { backgroundColor: goalColor + '18' }]}>
                      <Text style={tw`text-[22px]`}>{goal.emoji || '🎯'}</Text>
                    </View>
                    <View style={tw`ml-3 flex-1`}>
                      <Text style={tw`text-[17px] font-bold text-zinc-900 mb-[2px]`}>{goal.title}</Text>
                      <Text style={tw`text-[13px] font-medium text-zinc-500`}>Ongoing target</Text>
                    </View>
                  </View>

                  {/* Edit & Delete Actions */}
                  <View style={tw`flex-row gap-3 ml-2 pt-1`}>
                    <TouchableOpacity onPress={() => openEdit(goal)}>
                      <Ionicons name="pencil-outline" size={20} color={COLORS.muted} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => confirmDelete(goal)}>
                      <Ionicons name="trash-outline" size={20} color={COLORS.muted} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Progress Details */}
                <View style={tw`flex-row justify-between items-baseline mb-3`}>
                  <View style={tw`flex-row items-baseline`}>
                    <Text style={tw`text-[24px] font-bold text-zinc-900 tracking-tight`}>{formatCurrency(goal.savedAmount)}</Text>
                    <Text style={tw`text-[15px] font-medium text-zinc-400 ml-1.5`}>/ {formatCurrency(goal.targetAmount)}</Text>
                  </View>
                  <Text style={[tw`text-[16px] font-extrabold`, { color: goalColor }]}>{progress.toFixed(0)}%</Text>
                </View>

                {/* Progress Bar */}
                <View style={tw`w-full bg-soft h-2.5 rounded-full mb-4 overflow-hidden`}>
                  <View
                    style={[
                      tw`h-full rounded-full`,
                      { width: `${Math.min(progress, 100)}%`, backgroundColor: goalColor },
                    ]}
                  />
                </View>

                {/* Footer */}
                <View style={tw`flex-row justify-between items-center`}>
                  <Text style={tw`text-[14px] text-zinc-400 font-medium`}>
                    {formatCurrency(remaining)} to go
                  </Text>
                  {remaining > 0 ? (
                    <TouchableOpacity
                      onPress={() => openContribute(goal)}
                      style={[tw`px-4 py-2 rounded-full`, { backgroundColor: goalColor + '18' }]}
                    >
                      <Text style={[tw`font-bold text-[13.5px]`, { color: goalColor }]}>+ Add Funds</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={tw`px-4 py-2 rounded-full bg-green-50`}>
                      <Text style={tw`font-bold text-[13.5px] text-green-600`}>Goal Achieved</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Shared Modal */}
      <AppModal visible={mode !== ModalMode.NONE} onClose={closeModal} title={modalTitle}>
        {mode === ModalMode.CONTRIBUTE && selectedGoal ? (
          <ContributionForm goal={selectedGoal} onSubmit={handleContributeSubmit} />
        ) : (mode === ModalMode.CREATE || mode === ModalMode.EDIT) ? (
          <GoalForm
            key={mode === ModalMode.EDIT ? `edit-${selectedGoal?.id}` : 'create'}
            goal={mode === ModalMode.EDIT ? selectedGoal ?? undefined : undefined}
            onSubmit={handleGoalSubmit}
          />
        ) : null}
      </AppModal>
    </SafeAreaView>
  );
}
