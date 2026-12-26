import React, { useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, Alert, Switch } from 'react-native';
import { Text } from '../components/ui/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { usePlanner, type DebtInput } from '../contexts/PlannerContext';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { AppModal } from '../components/ui/Modal';
import { DateField } from '../components/ui/DateField';
import { TextField, PrimaryButton, ProgressBar, SegmentedToggle, EmptyState } from '../components/ui/FormBits';
import { COLORS, themed, badge, currentScheme, statusBarStyle } from '../lib/constants';
import { formatCurrency, formatDate, getLocalDateString } from '../lib/format';
import { amountError, parseAmount } from '../lib/money';
import {
  daysBetween,
  debtSummary,
  isSettled,
  outstanding,
  repaymentError,
  type Debt,
  type DebtDirection,
} from '../lib/planner';
import { useTheme } from '../contexts/ThemeContext';
import { currencyCode } from '../lib/currency';

const LENT = themed(() => badge(COLORS.income, '#DCFCE7', currentScheme()));
const BORROWED = themed(() => badge(COLORS.expense, '#FEE2E2', currentScheme()));

type Mode = { kind: 'new' } | { kind: 'edit'; debt: Debt } | { kind: 'repay'; debt: Debt } | null;

export default function DebtsScreen() {
  const { debts, addDebt, editDebt, removeDebt, recordRepayment } = usePlanner();
  const { accent } = useTheme();
  const [tab, setTab] = useState<'open' | 'settled'>('open');
  const [mode, setMode] = useState<Mode>(null);

  const today = getLocalDateString();
  const summary = debtSummary(debts);
  const open = debts.filter((d) => !isSettled(d));
  const settled = debts.filter((d) => isSettled(d));
  const list = tab === 'open' ? open : settled;

  const confirmDelete = (debt: Debt) => {
    Alert.alert(
      'Delete record',
      `Delete the record with ${debt.person}? Transactions already added to your cash book are kept.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => removeDebt(debt.id).catch(() => Alert.alert('Error', 'Could not delete the record.')) },
      ]
    );
  };

  const modalTitle =
    mode?.kind === 'new' ? 'New Record' : mode?.kind === 'edit' ? 'Edit Record' : mode?.kind === 'repay' ? 'Record Repayment' : '';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style={statusBarStyle()} />
      <ScreenHeader title="Lend & Borrow" subtitle="Money between you and others" onAdd={() => setMode({ kind: 'new' })} addLabel="Add record" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Summary tiles */}
        <View style={styles.summaryRow}>
          <View style={[styles.tile, { backgroundColor: COLORS.incomeLight }]}>
            <View style={styles.tileHead}>
              <Ionicons name="arrow-down-circle-outline" size={18} color={LENT.fg} />
              <Text style={styles.tileLabel}>You'll receive</Text>
            </View>
            <Text style={[styles.tileValue, { color: LENT.fg }]}>{formatCurrency(summary.owedToMe)}</Text>
          </View>
          <View style={[styles.tile, { backgroundColor: COLORS.expenseLight }]}>
            <View style={styles.tileHead}>
              <Ionicons name="arrow-up-circle-outline" size={18} color={BORROWED.fg} />
              <Text style={styles.tileLabel}>You owe</Text>
            </View>
            <Text style={[styles.tileValue, { color: BORROWED.fg }]}>{formatCurrency(summary.iOwe)}</Text>
          </View>
        </View>
        <Text style={styles.net}>
          Net position:{' '}
          <Text style={{ fontWeight: '800', color: summary.net >= 0 ? LENT.fg : BORROWED.fg }}>
            {summary.net >= 0 ? '+' : '-'}{formatCurrency(Math.abs(summary.net))}
          </Text>
        </Text>

        <SegmentedToggle
          options={[
            { value: 'open', label: `Open (${open.length})`, activeBg: COLORS.card, activeFg: COLORS.text },
            { value: 'settled', label: `Settled (${settled.length})`, activeBg: COLORS.card, activeFg: COLORS.text },
          ]}
          value={tab}
          onChange={setTab}
        />

        {list.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title={tab === 'open' ? 'Nothing outstanding' : 'No settled records'}
            body={tab === 'open'
              ? 'Track money you lend to friends or borrow, and record repayments as they happen.'
              : 'Records move here once they are fully repaid.'}
            actionLabel={tab === 'open' ? 'Add a record' : undefined}
            onAction={tab === 'open' ? () => setMode({ kind: 'new' }) : undefined}
          />
        ) : (
          list.map((d) => {
            const tone = d.direction === 'lent' ? LENT : BORROWED;
            const left = outstanding(d);
            const pct = d.amount > 0 ? (d.settledAmount / d.amount) * 100 : 0;
            const overdue = !!d.dueDate && left > 0 && daysBetween(today, d.dueDate) < 0;
            return (
              <View key={d.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={[styles.avatar, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.avatarText, { color: tone.fg }]}>{d.person.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.person} numberOfLines={1}>{d.person}</Text>
                    <Text style={styles.sub} numberOfLines={1}>
                      {d.direction === 'lent' ? 'Owes you' : 'You owe'} · since {formatDate(d.date)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.left, { color: left === 0 ? COLORS.textSecondary : tone.fg }]}>{formatCurrency(left)}</Text>
                    <Text style={styles.sub}>of {formatCurrency(d.amount)}</Text>
                  </View>
                </View>

                <View style={{ marginTop: 14 }}>
                  <ProgressBar percent={pct} color={tone.fg} height={6} />
                </View>

                {(!!d.note || !!d.dueDate) && (
                  <View style={styles.metaRow}>
                    {!!d.dueDate && left > 0 && (
                      <Text style={[styles.meta, overdue && { color: COLORS.expense, fontWeight: '700' }]}>
                        {overdue ? 'Overdue · was due ' : 'Due '}{formatDate(d.dueDate)}
                      </Text>
                    )}
                    {!!d.note && <Text style={styles.meta} numberOfLines={2}>{d.note}</Text>}
                  </View>
                )}

                <View style={styles.actions}>
                  {left > 0 ? (
                    <TouchableOpacity style={[styles.repayBtn, { backgroundColor: tone.fg }]} onPress={() => setMode({ kind: 'repay', debt: d })} accessibilityLabel={`Record repayment for ${d.person}`}>
                      <Ionicons name="cash-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.repayText}>{d.direction === 'lent' ? 'Received payment' : 'Paid back'}</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={[styles.settledPill]}>
                      <Ionicons name="checkmark-circle" size={16} color={accent} />
                      <Text style={[styles.settledText, { color: accent }]}>Settled</Text>
                    </View>
                  )}
                  <TouchableOpacity style={styles.iconBtn} onPress={() => setMode({ kind: 'edit', debt: d })} accessibilityLabel={`Edit record for ${d.person}`}>
                    <Ionicons name="pencil-outline" size={18} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => confirmDelete(d)} accessibilityLabel={`Delete record for ${d.person}`}>
                    <Ionicons name="trash-outline" size={18} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <AppModal visible={mode !== null} onClose={() => setMode(null)} title={modalTitle}>
        {mode?.kind === 'repay' && (
          <RepayForm
            debt={mode.debt}
            onSubmit={async (amount, record) => {
              await recordRepayment(mode.debt, amount, record);
              setMode(null);
            }}
          />
        )}
        {(mode?.kind === 'new' || mode?.kind === 'edit') && (
          <DebtForm
            key={mode.kind === 'edit' ? mode.debt.id : 'new'}
            debt={mode.kind === 'edit' ? mode.debt : undefined}
            onSubmit={async (input, record) => {
              if (mode.kind === 'edit') await editDebt({ ...mode.debt, ...input });
              else await addDebt(input, record);
              setMode(null);
            }}
          />
        )}
      </AppModal>
    </SafeAreaView>
  );
}

function RecordSwitch({ value, onChange, text }: { value: boolean; onChange: (v: boolean) => void; text: string }) {
  const { accent } = useTheme();
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.switchTitle}>Add to cash book</Text>
        <Text style={styles.switchSub}>{text}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ false: COLORS.track, true: accent }} thumbColor="#FFFFFF" />
    </View>
  );
}

function DebtForm({ debt, onSubmit }: { debt?: Debt; onSubmit: (input: DebtInput, record: boolean) => Promise<void> }) {
  const [direction, setDirection] = useState<DebtDirection>(debt?.direction ?? 'lent');
  const [person, setPerson] = useState(debt?.person ?? '');
  const [amountText, setAmountText] = useState(debt ? String(debt.amount) : '');
  const [date, setDate] = useState<string | null>(debt?.date ?? getLocalDateString());
  const [dueDate, setDueDate] = useState<string | null>(debt?.dueDate ?? null);
  const [note, setNote] = useState(debt?.note ?? '');
  const [record, setRecord] = useState(!debt);
  const [saving, setSaving] = useState(false);

  const amount = parseAmount(amountText);
  let amountMsg = amountText.length > 0 ? amountError(amountText) : null;
  if (!amountMsg && debt && amount !== null && amount < debt.settledAmount) {
    amountMsg = `Can't be less than the ${formatCurrency(debt.settledAmount)} already repaid`;
  }
  const dueMsg = dueDate && date && dueDate < date ? 'Due date is before the start date' : null;
  const valid = person.trim().length > 0 && amount !== null && !amountMsg && !!date && !dueMsg;

  const submit = async () => {
    if (!valid || amount === null || !date) return;
    setSaving(true);
    try {
      await onSubmit({ person: person.trim(), direction, amount, date, dueDate, note: note.trim() }, record);
    } catch (err) {
      console.error('Save debt failed:', err);
      Alert.alert('Not saved', 'Could not save the record. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <SegmentedToggle
        options={[
          { value: 'lent', label: 'I lent', activeBg: LENT.bg, activeFg: LENT.fg },
          { value: 'borrowed', label: 'I borrowed', activeBg: BORROWED.bg, activeFg: BORROWED.fg },
        ]}
        value={direction}
        onChange={setDirection}
      />
      <TextField label={direction === 'lent' ? 'LENT TO' : 'BORROWED FROM'} value={person} onChangeText={setPerson} placeholder="Name" maxLength={50} autoCapitalize="words" />
      <TextField label={`AMOUNT (${currencyCode()})`} value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" placeholder="0" error={amountMsg} />
      <DateField label="DATE" value={date} onChange={setDate} maxDate={getLocalDateString()} />
      <DateField label="DUE DATE (OPTIONAL)" value={dueDate} onChange={setDueDate} optional placeholder="No due date" minDate={date ?? undefined} />
      {!!dueMsg && <Text style={styles.error}>{dueMsg}</Text>}
      <TextField label="NOTE (OPTIONAL)" value={note} onChangeText={setNote} placeholder="e.g. Lunch, books, rent share" maxLength={120} />
      {!debt && (
        <RecordSwitch
          value={record}
          onChange={setRecord}
          text={direction === 'lent' ? 'Log this as an expense today (cash going out)' : 'Log this as income today (cash coming in)'}
        />
      )}
      <PrimaryButton title={debt ? 'Update Record' : 'Save Record'} onPress={submit} disabled={!valid} loading={saving} />
    </ScrollView>
  );
}

function RepayForm({ debt, onSubmit }: { debt: Debt; onSubmit: (amount: number, record: boolean) => Promise<void> }) {
  const left = outstanding(debt);
  const [amountText, setAmountText] = useState(String(left));
  const [record, setRecord] = useState(true);
  const [saving, setSaving] = useState(false);
  const amount = parseAmount(amountText);
  const error = amountText.length === 0 ? null : amount === null ? amountError(amountText) : repaymentError(debt, amount);

  const submit = async () => {
    if (amount === null || error) return;
    setSaving(true);
    try {
      await onSubmit(amount, record);
    } catch (err) {
      console.error('Repayment failed:', err);
      Alert.alert('Not saved', 'Could not record the repayment. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ paddingHorizontal: 20 }}>
      <View style={styles.repaySummary}>
        <Text style={styles.repayPerson}>{debt.person}</Text>
        <Text style={styles.sub}>
          {formatCurrency(left)} outstanding of {formatCurrency(debt.amount)}
        </Text>
      </View>
      <TextField label={`AMOUNT (${currencyCode()})`} value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" error={error} />
      <RecordSwitch
        value={record}
        onChange={setRecord}
        text={debt.direction === 'lent' ? 'Log this as income today (money received)' : 'Log this as an expense today (money paid)'}
      />
      <PrimaryButton title="Save Repayment" onPress={submit} disabled={amount === null || !!error} loading={saving} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { paddingHorizontal: 20, paddingBottom: 48 },
  summaryRow: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, borderRadius: 20, padding: 16 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
  tileValue: { fontSize: 22, fontWeight: '800', marginTop: 8 },
  net: { fontSize: 13, color: COLORS.textSecondary, marginTop: 12, marginBottom: 16, marginLeft: 4 },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { fontSize: 18, fontWeight: '800' },
  person: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  sub: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
  left: { fontSize: 16, fontWeight: '800' },
  metaRow: { marginTop: 10, gap: 4 },
  meta: { fontSize: 12.5, color: COLORS.textSecondary },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  repayBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, paddingVertical: 11 },
  repayText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  settledPill: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 11 },
  settledText: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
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
  error: { fontSize: 13, color: COLORS.expense, marginTop: -10, marginBottom: 14 },
  repaySummary: { backgroundColor: COLORS.background, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border, marginBottom: 20 },
  repayPerson: { fontSize: 17, fontWeight: '700', color: COLORS.text },
}));
