import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Modal, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from '../ui/Typography';
import { COLORS, themed } from '../../lib/constants';

const CONFIRM_WORD = 'DELETE';

const ERASED: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string }[] = [
  { icon: 'receipt-outline', label: 'Transactions, goals, budgets, bills, and lend & borrow' },
  { icon: 'person-outline', label: 'Your name, details and profile picture' },
  { icon: 'settings-outline', label: 'Settings, app lock and reminders' },
];

/** Last step before everything is erased: the user has to type the word DELETE. */
export function DeleteAccountSheet({
  visible,
  busy,
  onClose,
  onDelete,
}: {
  visible: boolean;
  busy: boolean;
  onClose: () => void;
  onDelete: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (visible) setTyped('');
  }, [visible]);

  if (!visible) return null;
  const confirmed = typed.trim().toUpperCase() === CONFIRM_WORD;
  // Closing half way through would hide the result
  const close = busy ? () => undefined : onClose;

  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" style={styles.wrap}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={close} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 20 + insets.bottom }}
          >
            <View style={styles.iconCircle}>
              <Ionicons name="person-remove-outline" size={28} color={COLORS.expense} />
            </View>
            <Text style={styles.title}>Delete your account?</Text>
            <Text style={styles.body}>
              This erases everything CashBook keeps on this phone and takes you back to the start. It cannot be undone.
            </Text>

            <View style={styles.list}>
              {ERASED.map((item) => (
                <View key={item.label} style={styles.listRow}>
                  <Ionicons name={item.icon} size={18} color={COLORS.expense} />
                  <Text style={styles.listText}>{item.label}</Text>
                </View>
              ))}
            </View>

            <Text style={styles.hint}>
              Want to keep your records? Export a backup first. Backups you have already saved or shared are not deleted.
            </Text>

            <Text style={styles.label}>Type {CONFIRM_WORD} to confirm</Text>
            <TextInput
              style={styles.input}
              value={typed}
              onChangeText={setTyped}
              placeholder={CONFIRM_WORD}
              placeholderTextColor={COLORS.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!busy}
              accessibilityLabel="Confirmation word"
            />

            <TouchableOpacity
              style={[styles.delete, (!confirmed || busy) && { opacity: 0.4 }]}
              activeOpacity={0.8}
              disabled={!confirmed || busy}
              onPress={onDelete}
              accessibilityRole="button"
            >
              <Text style={styles.deleteText}>{busy ? 'Deleting…' : 'Delete my account'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancel} activeOpacity={0.8} disabled={busy} onPress={close} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(9,9,11,0.45)' },
  sheet: {
    flexShrink: 1,
    marginTop: 48,
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 24,
  },
  iconCircle: {
    alignSelf: 'center',
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.expenseLight,
    marginBottom: 14,
  },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.text, textAlign: 'center', marginBottom: 6 },
  body: { fontSize: 14, lineHeight: 21, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 18 },
  list: { backgroundColor: COLORS.expenseLight, borderRadius: 16, padding: 16, gap: 12, marginBottom: 14 },
  listRow: { flexDirection: 'row', alignItems: 'center' },
  listText: { flex: 1, fontSize: 14, color: COLORS.text, marginLeft: 12 },
  hint: { fontSize: 13, lineHeight: 19, color: COLORS.textSecondary, marginBottom: 18 },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.text, marginBottom: 8 },
  input: {
    backgroundColor: COLORS.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: COLORS.text,
    marginBottom: 16,
  },
  delete: { backgroundColor: '#DC2626', borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginBottom: 10 },
  deleteText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  cancel: { backgroundColor: COLORS.soft, borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  cancelText: { fontSize: 16, fontWeight: '700', color: COLORS.text },
}));
