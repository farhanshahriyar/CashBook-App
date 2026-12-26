import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text, TextInput } from '../ui/Typography';
import { COLORS, themed } from '../../lib/constants';
import { formatCurrency } from '../../lib/format';
import { amountError, parseAmount } from '../../lib/money';
import type { Goal } from '../../lib/db/queries';
import { ThemedFill } from '../ui/ThemedFill';
import { currencyCode } from '../../lib/currency';

interface ContributionFormProps {
  goal: Goal;
  onSubmit: (amount: number) => void;
}

export function ContributionForm({ goal, onSubmit }: ContributionFormProps) {
  const [amount, setAmount] = useState('');
  const remaining = Math.max(goal.targetAmount - goal.savedAmount, 0);
  const progress = goal.targetAmount > 0 ? (goal.savedAmount / goal.targetAmount) * 100 : 0;

  // BUG FIX: over-limit amounts silently disabled the button with no explanation.
  const parsed = parseAmount(amount);
  let error: string | null = null;
  if (amount.length > 0) {
    if (parsed === null) error = amountError(amount);
    else if (parsed > remaining) error = `Only ${formatCurrency(remaining)} is left to reach this goal`;
  }
  const isValid = parsed !== null && error === null;

  const handleSubmit = () => {
    if (!isValid || parsed === null) return;
    onSubmit(parsed);
  };

  return (
    <View style={styles.container}>
      {/* Goal Summary Card */}
      <View style={styles.goalInfo}>
        <View style={styles.goalHeaderRow}>
          <View style={styles.goalEmojiContainer}>
            <Text style={styles.goalEmoji}>{goal.emoji}</Text>
          </View>
          <View style={styles.goalTextContainer}>
            <Text style={styles.goalTitle}>{goal.title}</Text>
            <Text style={styles.goalProgressText}>
              {formatCurrency(goal.savedAmount)} saved of {formatCurrency(goal.targetAmount)}
            </Text>
          </View>
        </View>
        
        {/* Progress Bar inside summary */}
        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBarFill, { width: `${Math.min(progress, 100)}%` }]} />
        </View>
        <Text style={styles.remainingText}>{formatCurrency(remaining)} remaining to reach goal</Text>
      </View>

      {/* Amount Input */}
      <Text style={styles.fieldLabel}>CONTRIBUTION AMOUNT ({currencyCode()})</Text>
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.textInput}
          value={amount}
          onChangeText={setAmount}
          placeholder="0"
          placeholderTextColor={COLORS.textSecondary}
          keyboardType="decimal-pad"
          returnKeyType="done"
          accessibilityLabel="Contribution amount"
        />
      </View>
      {!!error && <Text style={styles.errorText}>{error}</Text>}

      {/* Submit Button */}
      <TouchableOpacity
        style={[
          styles.submitButton,
          !isValid && styles.submitButtonDisabled,
        ]}
        onPress={handleSubmit}
        disabled={!isValid}
        activeOpacity={0.8}
      >
        <ThemedFill />
        <Text style={styles.submitButtonText}>Add Funds</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  
  // Goal Summary Card
  goalInfo: {
    marginBottom: 24,
    padding: 16,
    backgroundColor: COLORS.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.soft,
  },
  goalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  goalEmojiContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  goalEmoji: {
    fontSize: 22,
  },
  goalTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  goalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  goalProgressText: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: COLORS.track,
    borderRadius: 3,
    marginBottom: 8,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 3,
  },
  remainingText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
    textAlign: 'right',
  },

  // Input Field
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 1,
    marginBottom: 10,
  },
  inputContainer: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    marginBottom: 24,
  },
  textInput: {
    fontSize: 18,
    color: COLORS.text,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontWeight: '500',
  },

  errorText: {
    fontSize: 13,
    color: COLORS.expense,
    marginTop: -14,
    marginBottom: 18,
  },

  // Submit Button
  submitButton: {
    overflow: 'hidden',
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.4,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
}));
