import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { usePlanner, type BillInput } from '../contexts/PlannerContext';
import { useNotifications } from '../contexts/NotificationContext';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { AppModal } from '../components/ui/Modal';
import { DateField } from '../components/ui/DateField';
import { TextField, ChipRow, PrimaryButton, EmptyState } from '../components/ui/FormBits';
import { CATEGORY_COLORS, CATEGORY_ICONS, COLORS, TRANSACTION_CATEGORIES } from '../lib/constants';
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

const FREQUENCIES: { value: BillFrequency; label: string }[] = [
  { value: 'once', label: 'One time' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

const STATUS_STYLE: Record<BillStatus, { fg: string; bg: string; label: string }> = {
  overdue: { fg: '#DC2626', bg: '#FEE2E2', label: 'Overdue' },
  'due-today': { fg: '#B45309', bg: '#FEF3C7', label: 'Due today' },
  'due-soon': { fg: '#B45309', bg: '#FEF3C7', label: 'Due soon' },
  upcoming: { fg: '#2563EB', bg: '#DBEAFE', label: 'Upcoming' },
  paid: { fg: '#16A34A', bg: '#DCFCE7', label: 'Paid' },
};

export default function BillsScreen() {
  const { bills, addBill, editBill, removeBill, payBill } = usePlanner();
  const { ensurePermission } = useNotifications();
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
      if (input.remind) {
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
    const catColor = CATEGORY_COLORS[bill.category] || '#64748B';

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
              {bill.remind && bill.isActive ? '  ·  ' : ''}
              {bill.remind && bill.isActive ? <Ionicons name="notifications-outline" size={12} color={COLORS.textSecondary} /> : null}
            </Text>
          </View>
          <Text style={styles.amount}>{formatCurrency(bill.amount)}</Text>
        </View>

        <View style={styles.dueRow}>
          <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
            <Text style={[styles.statusText, { color: st.fg }]}>{st.label}</Text>
          </View>
          <Text style={[styles.dueText, status === 'overdue' && { color: '#DC2626' }]} numberOfLines={1}>{dueText}</Text>
        </View>

        <View style={styles.actions}>
          {bill.isActive ? (
            <TouchableOpacity
              style={styles.payBtn}
              onPress={() => confirmPay(bill)}
              disabled={busyId === bill.id}
              accessibilityLabel={`Mark ${bill.title} as paid`}
            >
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
      <StatusBar style="dark" />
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
            <View style={[styles.summaryTile, { backgroundColor: '#EFF6FF' }]}>
              <Text style={styles.summaryLabel}>Due in 7 days</Text>
              <Text style={[styles.summaryValue, { color: '#1D4ED8' }]}>{formatCurrency(next7.total)}</Text>
              <Text style={styles.summarySub}>{next7.count} bill{next7.count === 1 ? '' : 's'}</Text>
            </View>
            <View style={[styles.summaryTile, { backgroundColor: overdue.length ? '#FEF2F2' : '#F0FDF4' }]}>
              <Text style={styles.summaryLabel}>Overdue</Text>
              <Text style={[styles.summaryValue, { color: overdue.length ? '#DC2626' : COLORS.primary }]}>{overdue.length}</Text>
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
  const [remind, setRemind] = useState(bill ? !!bill.remind : true);
  const [saving, setSaving] = useState(false);

  const amount = parseAmount(amountText);
  const amountMsg = amountText.length > 0 ? amountError(amountText) : null;
  const valid = title.trim().length > 0 && amount !== null && !!dueDate;

  const submit = async () => {
    if (!valid || amount === null || !dueDate) return;
    setSaving(true);
    try {
      await onSubmit({ title: title.trim(), amount, category, dueDate, frequency, remind: remind ? 1 : 0 });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <TextField label="BILL NAME" value={title} onChangeText={setTitle} placeholder="e.g. House rent, Tuition fee" maxLength={60} />
      <TextField label="AMOUNT (BDT)" value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" placeholder="0" error={amountMsg} />
      <DateField label={bill ? 'NEXT DUE DATE' : 'FIRST DUE DATE'} value={dueDate} onChange={setDueDate} />
      <ChipRow label="REPEATS" options={FREQUENCIES} value={frequency} onChange={setFrequency} />
      <ChipRow
        label="CATEGORY"
        options={TRANSACTION_CATEGORIES.map((c) => ({ value: c, label: c }))}
        value={category}
        onChange={setCategory}
        activeColor={CATEGORY_COLORS[category] || '#1E293B'}
      />
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchTitle}>Remind me</Text>
          <Text style={styles.switchSub}>9 AM the day before it's due</Text>
        </View>
        <Switch value={remind} onValueChange={setRemind} trackColor={{ false: '#E2E8F0', true: COLORS.primary }} thumbColor="#FFFFFF" />
      </View>
      <PrimaryButton title={bill ? 'Update Bill' : 'Add Bill'} onPress={submit} disabled={!valid} loading={saving} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { paddingHorizontal: 20, paddingBottom: 48 },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 4 },
  summaryTile: { flex: 1, borderRadius: 20, padding: 16 },
  summaryLabel: { fontSize: 12.5, fontWeight: '600', color: '#475569' },
  summaryValue: { fontSize: 22, fontWeight: '800', marginTop: 6 },
  summarySub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  section: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 0.5, marginTop: 20, marginBottom: 10, marginLeft: 4 },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#F1F5F9', marginBottom: 12 },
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
    borderRadius: 12,
    paddingVertical: 11,
  },
  payText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  iconBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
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
});
