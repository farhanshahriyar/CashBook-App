import React, { useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, Alert, Switch } from 'react-native';
import { Text } from '../components/ui/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { usePlanner, type BillInput } from '../contexts/PlannerContext';
import { useNotifications } from '../contexts/NotificationContext';
import { describeRemind, formatReminderTime, REMIND_OPTIONS, remindDays } from '../lib/reminders';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { AppModal } from '../components/ui/Modal';
import { DateField } from '../components/ui/DateField';
import { TextField, ChipRow, PrimaryButton, EmptyState } from '../components/ui/FormBits';
import { CATEGORY_COLORS, CATEGORY_ICONS, COLORS, TRANSACTION_CATEGORIES, themed, badge, currentScheme, statusBarStyle } from '../lib/constants';
import { formatCurrency, formatDate, getLocalDateString } from '../lib/format';
import { amountError, parseAmount } from '../lib/money';
import {
  billStatus,
  billsDueWithin,
  daysBetween,
  sortBillsByDue,
  type Bill,
  type BillFrequency,
  type BillStatus,
} from '../lib/planner';
import { useTheme } from '../contexts/ThemeContext';
import { ThemedFill } from '../components/ui/ThemedFill';
import { currencyCode } from '../lib/currency';

const FREQUENCIES: { value: BillFrequency; label: string }[] = [
  { value: 'once', label: 'One time' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

const STATUS_STYLE: Record<BillStatus, { fg: string; bg: string; label: string }> = themed(() => ({
  overdue: { ...badge(COLORS.expense, '#FEE2E2', currentScheme()), label: 'Overdue' },
  'due-today': { ...badge(COLORS.warn, '#FEF3C7', currentScheme()), label: 'Due today' },
  'due-soon': { ...badge(COLORS.warn, '#FEF3C7', currentScheme()), label: 'Due soon' },
  upcoming: { ...badge('#2563EB', '#DBEAFE', currentScheme()), label: 'Upcoming' },
  paid: { ...badge(COLORS.income, '#DCFCE7', currentScheme()), label: 'Paid' },
}));

export default function BillsScreen() {
  const { bills, addBill, editBill, removeBill, payBill } = usePlanner();
  const { ensurePermission } = useNotifications();
  const { accent } = useTheme();
  const [editing, setEditing] = useState<Bill | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const today = getLocalDateString();
  const sorted = sortBillsByDue(bills);
  const active = sorted.filter((b) => b.isActive);
  const paid = sorted.filter((b) => !b.isActive);
  const overdue = active.filter((b) => billStatus(b, today) === 'overdue');
  const next7 = billsDueWithin(active, today, 7);

  const confirmPay = (bill: Bill) => {
    Alert.alert(
      'Mark as paid?',
      `This records ${formatCurrency(bill.amount)} as a ${bill.category} expense today` +
        (bill.frequency === 'once' ? '.' : ' and moves the bill to its next due date.'),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark paid',
          onPress: async () => {
            setBusyId(bill.id);
            try {
              await payBill(bill);
            } catch (err) {
              console.error('Pay bill failed:', err);
              Alert.alert('Not saved', 'Could not mark the bill as paid. Please try again.');
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const confirmDelete = (bill: Bill) => {
    Alert.alert('Delete bill', `Delete "${bill.title}"? Past payments stay in your transactions.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => removeBill(bill.id).catch(() => Alert.alert('Error', 'Could not delete the bill.')),
      },
    ]);
  };

  const handleSave = async (input: BillInput) => {
    try {
      if (remindDays(input.remind) > 0) {
        const granted = await ensurePermission();
        if (!granted) {
          Alert.alert('Reminders are off', 'The bill is saved, but CashBook cannot send reminders until notifications are allowed in your device settings.');
        }
      }
      if (editing === 'new') await addBill(input);
      else if (editing) await editBill({ ...editing, ...input });
      setEditing(null);
    } catch (err) {
      console.error('Save bill failed:', err);
      Alert.alert('Not saved', 'Could not save the bill. Please try again.');
    }
  };

  const renderBill = (bill: Bill) => {
    const status = billStatus(bill, today);
    const st = STATUS_STYLE[status];
    const days = daysBetween(today, bill.dueDate);
    const dueText = !bill.isActive
      ? `Paid ${bill.lastPaidDate ? formatDate(bill.lastPaidDate) : ''}`
      : status === 'overdue'
        ? `Was due ${formatDate(bill.dueDate)} (${-days} day${days === -1 ? '' : 's'} ago)`
        : status === 'due-today'
          ? 'Due today'
          : `Due ${formatDate(bill.dueDate)} · in ${days} day${days === 1 ? '' : 's'}`;
    const catColor = CATEGORY_COLORS[bill.category] || COLORS.textSecondary;

    return (
      <View key={bill.id} style={styles.card}>
        <View style={styles.cardTop}>
          <View style={[styles.icon, { backgroundColor: catColor + '1A' }]}>
            <Ionicons name={(CATEGORY_ICONS[bill.category] || 'receipt-outline') as any} size={20} color={catColor} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>{bill.title}</Text>
            <Text style={styles.sub}>
              {FREQUENCIES.find((f) => f.value === bill.frequency)?.label}
              {remindDays(bill.remind) > 0 && bill.isActive ? (
                <>
                  {'  ·  '}
                  <Ionicons name="notifications-outline" size={12} color={COLORS.textSecondary} />
                  {' ' + (REMIND_OPTIONS.find((o) => o.days === remindDays(bill.remind))?.label ?? `${remindDays(bill.remind)} days before`)}
                </>
              ) : null}
            </Text>
          </View>
          <Text style={styles.amount}>{formatCurrency(bill.amount)}</Text>
        </View>

        <View style={styles.dueRow}>
          <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
            <Text style={[styles.statusText, { color: st.fg }]}>{st.label}</Text>
          </View>
          <Text style={[styles.dueText, status === 'overdue' && { color: COLORS.expense }]} numberOfLines={1}>{dueText}</Text>
        </View>

        <View style={styles.actions}>
          {bill.isActive ? (
            <TouchableOpacity
              style={styles.payBtn}
              onPress={() => confirmPay(bill)}
              disabled={busyId === bill.id}
              accessibilityLabel={`Mark ${bill.title} as paid`}
            >
              <ThemedFill />
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
              <Text style={styles.payText}>{busyId === bill.id ? 'Saving…' : 'Mark paid'}</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <TouchableOpacity style={styles.iconBtn} onPress={() => setEditing(bill)} accessibilityLabel={`Edit ${bill.title}`}>
            <Ionicons name="pencil-outline" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => confirmDelete(bill)} accessibilityLabel={`Delete ${bill.title}`}>
            <Ionicons name="trash-outline" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style={statusBarStyle()} />
      <ScreenHeader title="Bills" subtitle="Recurring & upcoming payments" onAdd={() => setEditing('new')} addLabel="Add bill" />

      {bills.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title="No bills yet"
          body="Add rent, tuition, phone or subscription payments. CashBook reminds you before they're due and logs them when you pay."
          actionLabel="Add your first bill"
          onAction={() => setEditing('new')}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <View style={[styles.summaryTile, { backgroundColor: COLORS.infoLight }]}>
              <Text style={styles.summaryLabel}>Due in 7 days</Text>
              <Text style={[styles.summaryValue, { color: COLORS.info }]}>{formatCurrency(next7.total)}</Text>
              <Text style={styles.summarySub}>{next7.count} bill{next7.count === 1 ? '' : 's'}</Text>
            </View>
            <View style={[styles.summaryTile, { backgroundColor: overdue.length ? COLORS.expenseLight : COLORS.incomeLight }]}>
              <Text style={styles.summaryLabel}>Overdue</Text>
              <Text style={[styles.summaryValue, { color: overdue.length ? COLORS.expense : COLORS.text }]}>{overdue.length}</Text>
              <Text style={styles.summarySub}>{overdue.length ? 'Needs attention' : 'All caught up'}</Text>
            </View>
          </View>

          {active.length > 0 && <Text style={styles.section}>UPCOMING</Text>}
          {active.map(renderBill)}

          {paid.length > 0 && <Text style={styles.section}>PAID (ONE-TIME)</Text>}
          {paid.map(renderBill)}
        </ScrollView>
      )}

      <AppModal visible={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'New Bill' : 'Edit Bill'}>
        {editing !== null && (
          <BillForm key={editing === 'new' ? 'new' : editing.id} bill={editing === 'new' ? undefined : editing} onSubmit={handleSave} />
        )}
      </AppModal>
    </SafeAreaView>
  );
}

function BillForm({ bill, onSubmit }: { bill?: Bill; onSubmit: (input: BillInput) => Promise<void> }) {
  const [title, setTitle] = useState(bill?.title ?? '');
  const [amountText, setAmountText] = useState(bill ? String(bill.amount) : '');
  const [category, setCategory] = useState(bill?.category ?? 'Housing');
  const [dueDate, setDueDate] = useState<string | null>(bill?.dueDate ?? getLocalDateString());
  const [frequency, setFrequency] = useState<BillFrequency>(bill?.frequency ?? 'monthly');
  const [remind, setRemind] = useState(bill ? remindDays(bill.remind) > 0 : true);
  // Days before the due date to start reminding (kept in the existing `remind` column)
  const [remindBefore, setRemindBefore] = useState(bill && remindDays(bill.remind) > 0 ? remindDays(bill.remind) : 1);
  const { reminderTime } = useNotifications();
  const { accent } = useTheme();
  const [saving, setSaving] = useState(false);

  const amount = parseAmount(amountText);
  const amountMsg = amountText.length > 0 ? amountError(amountText) : null;
  const valid = title.trim().length > 0 && amount !== null && !!dueDate;

  const submit = async () => {
    if (!valid || amount === null || !dueDate) return;
    setSaving(true);
    try {
      await onSubmit({ title: title.trim(), amount, category, dueDate, frequency, remind: remind ? remindBefore : 0 });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <TextField label="BILL NAME" value={title} onChangeText={setTitle} placeholder="e.g. House rent, Tuition fee" maxLength={60} />
      <TextField label={`AMOUNT (${currencyCode()})`} value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" placeholder="0" error={amountMsg} />
      <DateField label={bill ? 'NEXT DUE DATE' : 'FIRST DUE DATE'} value={dueDate} onChange={setDueDate} />
      <ChipRow label="REPEATS" options={FREQUENCIES} value={frequency} onChange={setFrequency} />
      <ChipRow
        label="CATEGORY"
        options={TRANSACTION_CATEGORIES.map((c) => ({ value: c, label: c }))}
        value={category}
        onChange={setCategory}
        activeColor={CATEGORY_COLORS[category] || '#27272A'}
      />
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchTitle}>Remind me</Text>
          <Text style={styles.switchSub}>
            {remind ? `In your ${formatReminderTime(reminderTime)} reminder, ${describeRemind(remindBefore)}` : 'No reminder for this bill'}
          </Text>
        </View>
        <Switch value={remind} onValueChange={setRemind} trackColor={{ false: COLORS.track, true: accent }} thumbColor="#FFFFFF" />
      </View>
      {remind && (
        <ChipRow
          label="START REMINDING"
          options={REMIND_OPTIONS.map((o) => ({ value: String(o.days), label: o.label }))}
          value={String(remindBefore)}
          onChange={(v) => setRemindBefore(Number(v))}
        />
      )}
      <PrimaryButton title={bill ? 'Update Bill' : 'Add Bill'} onPress={submit} disabled={!valid} loading={saving} />
    </ScrollView>
  );
}

const styles = themed(() => StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { paddingHorizontal: 20, paddingBottom: 48 },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 4 },
  summaryTile: { flex: 1, borderRadius: 20, padding: 16 },
  summaryLabel: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
  summaryValue: { fontSize: 22, fontWeight: '800', marginTop: 6 },
  summarySub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  section: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 0.5, marginTop: 20, marginBottom: 10, marginLeft: 4 },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  sub: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
  amount: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginLeft: 8 },
  dueRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  statusText: { fontSize: 12, fontWeight: '700' },
  dueText: { flex: 1, fontSize: 13, color: COLORS.textSecondary },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 8 },
  payBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    overflow: 'hidden',
    borderRadius: 12,
    paddingVertical: 11,
  },
  payText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  iconBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: COLORS.soft, alignItems: 'center', justifyContent: 'center' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 24,
  },
  switchTitle: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  switchSub: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
}));
