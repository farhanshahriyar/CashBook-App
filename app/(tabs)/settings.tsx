import React, { useState, useCallback, useEffect, useMemo } from 'react';
// NOTE: tw (twrnc) removed from this file — it caused runtime crashes in production APK
// builds due to on-the-fly parsing of arbitrary-value classes. All styles are now in StyleSheet.
import {
  View,
  StyleSheet,
  Text,
  TextInput,
  Switch,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppLock } from '../../contexts/AppLockContext';
import { useFinance } from '../../contexts/FinanceContext';
import { useUser } from '../../contexts/UserContext';
import { useFont, FONT_OPTIONS, FONT_WEIGHT_MAPS, FontFamily } from '../../contexts/FontContext';
import { useNotifications } from '../../contexts/NotificationContext';
import { usePlanner } from '../../contexts/PlannerContext';
import { COLORS, SURFACE } from '../../lib/constants';
import { formatCurrency, getLocalDateString } from '../../lib/format';
import { clearAllData } from '../../lib/db/queries';
import { exportBackup, validateBackup, importBackup, readBackupFile, CashBookBackup } from '../../lib/backup';
import { buildReportHtml } from '../../lib/report';
import { cancelAllScheduledNotifications } from '../../lib/notifications';
import { billStatus, sortBillsByDue, daysBetween, debtSummary } from '../../lib/planner';
import { roundMoney } from '../../lib/money';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';

const HIDE_BALANCE_KEY = '@cashbook/hide_balance';
type IconName = keyof typeof Ionicons.glyphMap;

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isBiometricEnabled, setBiometricEnabled, isEnrolled } = useAppLock();
  const { balance, transactions, goals, monthlyIncome, monthlyExpense, refresh } = useFinance();
  const { profile, saveProfile, clearUserData } = useUser();
  const { selectedFont, setSelectedFont } = useFont();
  const {
    hasPermission,
    pushEnabled,
    setPushEnabled,
    weeklyEnabled,
    setWeeklyEnabled,
    resetNotificationState,
  } = useNotifications();
  const { bills, debts, budgetStatuses, refreshPlanner, resyncBillReminders } = usePlanner();
  const [exporting, setExporting] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showFontPicker, setShowFontPicker] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [importing, setImporting] = useState(false);
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<CashBookBackup | null>(null);
  const [hideBalance, setHideBalance] = useState(false);

  // Remember the "hide balance" choice between visits
  useEffect(() => {
    AsyncStorage.getItem(HIDE_BALANCE_KEY).then((v) => setHideBalance(v === 'true')).catch(() => undefined);
  }, []);
  const toggleHideBalance = useCallback(() => {
    setHideBalance((prev) => {
      AsyncStorage.setItem(HIDE_BALANCE_KEY, String(!prev)).catch(() => undefined);
      return !prev;
    });
  }, []);

  const handleClearData = useCallback(async () => {
    setClearing(true);
    try {
      // 1. Clear SQLite tables (transactions, goals, budgets, bills, lend & borrow)
      await clearAllData();
      await Promise.all([refresh(), refreshPlanner()]); // Sync contexts to the empty DB

      // 2. BUG FIX: scheduled reminders kept firing after Clear All Data
      await cancelAllScheduledNotifications().catch(() => undefined);
      resetNotificationState();

      // 3. Clear all AsyncStorage keys (profile, onboarding, biometric, font)
      await AsyncStorage.clear();

      // 4. Clear all in-memory contextual states
      clearUserData();
      await setBiometricEnabled(false);
      // Reset font if needed (optional)
      setSelectedFont('Inter');
      setHideBalance(false);

      // 5. Navigate back to welcome screen
      setShowClearConfirm(false);
      router.replace('/onboarding/welcome');
    } catch (err) {
      Alert.alert('Error', 'Could not clear data. Please try again.');
    } finally {
      setClearing(false);
    }
  }, [router, refresh, refreshPlanner, resetNotificationState, clearUserData, setBiometricEnabled, setSelectedFont]);

  // Edit profile form state
  const [editName, setEditName] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editOccupation, setEditOccupation] = useState('');

  // Toast state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  // ── Notification toggle handlers ──────────────────────────────────────────
  // The toggles now ask for permission themselves and report the result, so the
  // hint is based on the fresh answer instead of the (possibly stale) state.
  const handlePushToggle = useCallback(async (value: boolean) => {
    const granted = await setPushEnabled(value);
    if (value && !granted) {
      showToast('Please enable notifications for CashBook in your device Settings to receive daily reminders.');
    }
  }, [setPushEnabled, showToast]);

  const handleWeeklyToggle = useCallback(async (value: boolean) => {
    const granted = await setWeeklyEnabled(value);
    if (value && !granted) {
      showToast('Please enable notifications for CashBook in your device Settings to receive weekly reports.');
    }
  }, [setWeeklyEnabled, showToast]);

  const openEditProfile = () => {
    setEditName(profile?.fullName || '');
    setEditDesignation(profile?.designation || '');
    setEditOccupation(profile?.occupation || '');
    setShowEditProfile(true);
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Error', 'Full Name is required');
      return;
    }
    await saveProfile({
      fullName: editName.trim(),
      designation: editDesignation.trim(),
      occupation: editOccupation.trim(),
    });
    setShowEditProfile(false);
  };

  const handleFontSelect = async (font: FontFamily) => {
    await setSelectedFont(font);
    setShowFontPicker(false);
  };

  // Derived stats
  const totalTransactions = transactions.length;
  // BUG FIX: "Saved" showed the balance again (the old code said it was a placeholder).
  // It now shows what is actually saved toward goals.
  const savedAmount = useMemo(() => roundMoney(goals.reduce((s, g) => s + g.savedAmount, 0)), [goals]);
  const netThisMonth = roundMoney(monthlyIncome - monthlyExpense);
  const monthFlow = monthlyIncome + monthlyExpense;
  const expenseShare = monthFlow > 0 ? (monthlyExpense / monthFlow) * 100 : 0;

  const today = getLocalDateString();
  const nextBill = useMemo(() => sortBillsByDue(bills).find((b) => b.isActive), [bills]);
  const nextBillStatus = nextBill ? billStatus(nextBill, today) : null;
  const debtTotals = useMemo(() => debtSummary(debts), [debts]);
  const budgetsAttention = budgetStatuses.filter((b) => b.state !== 'ok').length;

  const masked = (value: string) => (hideBalance ? '••••••' : value);
  const initials = (profile?.fullName || 'Guest User')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  const handleExportPDF = useCallback(async () => {
    setExporting(true);
    try {
      // BUG FIX: user text is HTML-escaped and the profile name is no longer stale
      // (it was missing from this callback's dependency list).
      const html = buildReportHtml({
        userName: profile?.fullName || 'CashBook User',
        balance,
        monthlyIncome,
        monthlyExpense,
        transactions,
        generatedAt: new Date(),
      });

      if (Platform.OS === 'web') {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(html);
          printWindow.document.close();
          printWindow.print();
        }
        return;
      }

      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Share CashBook report' });
      } else {
        Alert.alert('Report created', 'Sharing is not available on this device.');
      }
    } catch (err) {
      Alert.alert('Export Failed', 'Could not generate PDF. Please try again.');
    } finally {
      setExporting(false);
    }
  }, [transactions, balance, monthlyIncome, monthlyExpense, profile]);

  // ── Backup Export ─────────────────────────────────────────────────────────
  const handleExportBackup = useCallback(async () => {
    setBackingUp(true);
    try {
      const fileUri = await exportBackup();
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'application/json',
          dialogTitle: 'Save CashBook Backup',
          UTI: 'public.json',
        });
      } else {
        Alert.alert('Sharing Unavailable', 'Sharing is not available on this device.');
      }
    } catch (err) {
      console.error('Export backup error:', err);
      Alert.alert('Export Failed', 'Could not create backup. Please try again.');
    } finally {
      setBackingUp(false);
    }
  }, []);

  // ── Backup Import ─────────────────────────────────────────────────────────
  const handlePickImportFile = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) return;

      const asset = result.assets[0];

      let parsed: unknown;
      try {
        parsed = await readBackupFile(asset.uri);
      } catch {
        Alert.alert('Invalid File', 'The selected file is not valid JSON.');
        return;
      }

      const backup = validateBackup(parsed);
      setPendingBackup(backup);
      setShowImportConfirm(true);
    } catch (err: any) {
      Alert.alert('Import Error', err?.message || 'Could not read the backup file.');
    }
  }, []);

  const handleConfirmImport = useCallback(async () => {
    if (!pendingBackup) return;
    setImporting(true);
    try {
      await importBackup(pendingBackup);
      await Promise.all([refresh(), refreshPlanner()]);

      // Reload user profile into context
      const prefs = pendingBackup.data.preferences;
      if (prefs.userProfile) {
        await saveProfile(prefs.userProfile);
      }
      // BUG FIX: restored preferences were written to storage but not applied until restart
      if (prefs.biometricEnabled !== isBiometricEnabled) await setBiometricEnabled(!!prefs.biometricEnabled);
      if (prefs.pushEnabled !== pushEnabled) await setPushEnabled(!!prefs.pushEnabled);
      if (prefs.weeklyEnabled !== weeklyEnabled) await setWeeklyEnabled(!!prefs.weeklyEnabled);
      // Restored bills need their reminders scheduled (found during device testing)
      await resyncBillReminders().catch(() => undefined);

      setShowImportConfirm(false);
      setPendingBackup(null);
      showToast('Backup restored successfully! 🎉');
    } catch (err) {
      console.error('Import backup error:', err);
      Alert.alert('Restore Failed', 'Could not restore backup. Your existing data was not changed.');
    } finally {
      setImporting(false);
    }
  }, [pendingBackup, refresh, refreshPlanner, resyncBillReminders, saveProfile, showToast, isBiometricEnabled, setBiometricEnabled, pushEnabled, setPushEnabled, weeklyEnabled, setWeeklyEnabled]);

  const renderSectionHeader = (title: string) => (
    <Text style={styles.sectionTitle}>{title}</Text>
  );

  const renderRow = (
    iconName: IconName,
    iconColor: string,
    iconBgColor: string,
    label: string,
    rightContent: React.ReactNode,
    onPress?: () => void,
    hideBorder: boolean = false,
    subtitle?: string
  ) => {
    const Component = onPress ? TouchableOpacity : View;
    return (
      <Component
        style={[styles.row, !hideBorder && styles.rowBorder]}
        onPress={onPress}
        activeOpacity={0.7}
        accessibilityLabel={label}
      >
        <View style={styles.rowLeft}>
          <View style={[styles.iconBox, { backgroundColor: iconBgColor }]}>
            <Ionicons name={iconName} size={18} color={iconColor} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, label === 'Clear All Data' && { color: COLORS.expense }]}>
              {label}
            </Text>
            {!!subtitle && <Text style={styles.rowSub} numberOfLines={1}>{subtitle}</Text>}
          </View>
        </View>
        <View style={styles.rowRight}>{rightContent}</View>
      </Component>
    );
  };

  const chevron = <Ionicons name="chevron-forward" size={16} color="#94A3B8" />;

  const quickActions: { label: string; icon: IconName; onPress: () => void; busy?: boolean }[] = [
    { label: 'Edit', icon: 'create-outline', onPress: openEditProfile },
    { label: exporting ? 'Creating…' : 'Report', icon: 'document-text-outline', onPress: handleExportPDF, busy: exporting },
    { label: backingUp ? 'Saving…' : 'Backup', icon: 'cloud-upload-outline', onPress: handleExportBackup, busy: backingUp },
    { label: 'Restore', icon: 'cloud-download-outline', onPress: handlePickImportFile },
  ];

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <ScrollView style={styles.scrollView} contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false}>

        {/* ── Hero (dark navy card with a green glow, inspired by the reference design) ── */}
        <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
          <View style={[styles.glow, styles.glowA]} />
          <View style={[styles.glow, styles.glowB]} />
          <View style={[styles.glow, styles.glowC]} />

          <View style={styles.heroTop}>
            <Text style={styles.heroTitle}>Profile</Text>
            <TouchableOpacity style={styles.glassIconBtn} onPress={openEditProfile} accessibilityLabel="Edit profile">
              <Ionicons name="create-outline" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.identity}>
            <View style={styles.avatarRing}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials || 'G'}</Text>
              </View>
            </View>
            <View style={styles.profileInfo}>
              <Text style={styles.profileName} numberOfLines={1}>{profile?.fullName || 'Guest User'}</Text>
              <Text style={styles.profileSubtitle} numberOfLines={1}>{profile?.designation || 'No designation'}</Text>
            </View>
          </View>

          <View style={styles.chipRow}>
            <View style={styles.glassChip}>
              <Ionicons name="briefcase-outline" size={13} color={SURFACE.mutedOnDark} />
              <Text style={styles.glassChipText} numberOfLines={1}>{profile?.occupation || 'No occupation'}</Text>
            </View>
            <View style={styles.glassChip}>
              <Ionicons name={isBiometricEnabled ? 'lock-closed-outline' : 'phone-portrait-outline'} size={13} color={SURFACE.mutedOnDark} />
              <Text style={styles.glassChipText}>{isBiometricEnabled ? 'Locked & offline' : 'Stored on device'}</Text>
            </View>
          </View>

          {/* Balance card */}
          <View style={styles.balanceCard}>
            <View style={styles.balanceTop}>
              <Text style={styles.balanceLabel}>Total balance</Text>
              <TouchableOpacity onPress={toggleHideBalance} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel={hideBalance ? 'Show amounts' : 'Hide amounts'}>
                <Ionicons name={hideBalance ? 'eye-off-outline' : 'eye-outline'} size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <Text style={styles.balanceValue} numberOfLines={1} adjustsFontSizeToFit>{masked(formatCurrency(balance))}</Text>
            <View style={styles.statsRow}>
              <View style={styles.statColumn}>
                <Text style={styles.statValue} numberOfLines={1}>{masked(formatCurrency(savedAmount))}</Text>
                <Text style={styles.statLabel}>Saved in goals</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statColumn}>
                <Text style={styles.statValue}>{totalTransactions}</Text>
                <Text style={styles.statLabel}>Transactions</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statColumn}>
                <Text style={[styles.statValue, { color: netThisMonth >= 0 ? '#86EFAC' : '#FCA5A5' }]} numberOfLines={1}>
                  {masked((netThisMonth >= 0 ? '+' : '-') + formatCurrency(Math.abs(netThisMonth)))}
                </Text>
                <Text style={styles.statLabel}>Net this month</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          {/* Quick actions */}
          <View style={styles.quickRow}>
            {quickActions.map((a) => (
              <TouchableOpacity key={a.icon} style={styles.quickItem} onPress={a.busy ? undefined : a.onPress} activeOpacity={0.75} accessibilityLabel={a.label}>
                <View style={styles.quickIcon}>
                  <Ionicons name={a.icon} size={22} color={COLORS.primary} />
                </View>
                <Text style={styles.quickLabel}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Two tiles: this month & upcoming (mirrors the reference's Expenditure / Upcoming Payment cards) */}
          <View style={styles.tileRow}>
            <View style={styles.tile}>
              <Text style={styles.tileTitle}>This Month</Text>
              <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{masked(formatCurrency(monthlyExpense))}</Text>
              <Text style={styles.tileSub} numberOfLines={1}>spent · {masked(formatCurrency(monthlyIncome))} in</Text>
              {monthFlow > 0 ? (
                <View style={styles.flowBar} accessibilityLabel={`Spent ${Math.round(expenseShare)} percent of this month's money flow`}>
                  <View style={[styles.flowExpense, { flex: Math.max(expenseShare, 4) }]} />
                  <View style={[styles.flowIncome, { flex: Math.max(100 - expenseShare, 4) }]} />
                </View>
              ) : (
                <View style={[styles.flowBar, { backgroundColor: '#F1F5F9' }]} />
              )}
            </View>
            <TouchableOpacity style={styles.tile} onPress={() => router.push('/bills')} activeOpacity={0.8} accessibilityLabel="Upcoming bills">
              <Text style={styles.tileTitle}>Upcoming</Text>
              {nextBill ? (
                <>
                  <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{masked(formatCurrency(nextBill.amount))}</Text>
                  <Text style={[styles.tileSub, nextBillStatus === 'overdue' && { color: COLORS.expense, fontWeight: '700' }]} numberOfLines={1}>
                    {nextBill.title} · {nextBillStatus === 'overdue' ? 'overdue' : nextBillStatus === 'due-today' ? 'today' : `in ${daysBetween(today, nextBill.dueDate)}d`}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={[styles.tileValue, { color: COLORS.primary, fontSize: 17 }]}>No dues yet</Text>
                  <Text style={styles.tileSub}>Tap to add a bill</Text>
                </>
              )}
              <Ionicons name="calendar-outline" size={42} color="#E2E8F0" style={styles.tileArt} />
            </TouchableOpacity>
          </View>

          {/* Planning tools (new features) */}
          {renderSectionHeader('PLANNING')}
          <View style={styles.cardGroup}>
            {renderRow('pie-chart-outline', '#7C3AED', '#EDE9FE', 'Budgets', chevron, () => router.push('/budgets'), false,
              budgetStatuses.length === 0 ? 'Set monthly limits per category' : budgetsAttention > 0 ? `${budgetsAttention} need attention` : `${budgetStatuses.length} on track`)}
            {renderRow('calendar-outline', '#2563EB', '#DBEAFE', 'Bills & Recurring', chevron, () => router.push('/bills'), false,
              bills.filter((b) => b.isActive).length ? `${bills.filter((b) => b.isActive).length} active` : 'Rent, tuition, subscriptions')}
            {renderRow('people-outline', '#D97706', '#FEF3C7', 'Lend & Borrow', chevron, () => router.push('/debts'), true,
              debtTotals.openCount ? `${formatCurrency(debtTotals.owedToMe)} to receive · ${formatCurrency(debtTotals.iOwe)} to pay` : 'Track money with friends')}
          </View>

          {/* Notifications */}
          {renderSectionHeader('NOTIFICATIONS')}

          {/* Permission-denied banner (only once the user has turned a reminder on) */}
          {!hasPermission && (pushEnabled || weeklyEnabled) && (
            <View style={styles.permissionBanner}>
              <View style={styles.permissionBannerIcon}>
                <Ionicons name="alert-circle" size={18} color="#D97706" />
              </View>
              <Text style={styles.permissionBannerText}>
                Notifications are disabled. Enable them in your{' '}
                <Text style={styles.permissionBannerLink}>device Settings → CashBook</Text> to
                receive reminders.
              </Text>
            </View>
          )}

          <View style={styles.cardGroup}>
            {renderRow(
              'notifications-outline', '#8B5CF6', '#F3E8FF',
              'Daily Reminder',
              <Switch
                value={pushEnabled}
                onValueChange={handlePushToggle}
                trackColor={{ false: '#E2E8F0', true: COLORS.primary }}
                thumbColor="#fff"
              />,
              undefined, false, '8 PM, to log the day\'s spending'
            )}
            {renderRow(
              'stats-chart-outline', COLORS.primary, '#DCFCE7',
              'Weekly Report',
              <Switch
                value={weeklyEnabled}
                onValueChange={handleWeeklyToggle}
                trackColor={{ false: '#E2E8F0', true: COLORS.primary }}
                thumbColor="#fff"
              />,
              undefined, true, 'Mondays at 9 AM'
            )}
          </View>

          {/* Preferences */}
          {renderSectionHeader('PREFERENCES')}
          <View style={styles.cardGroup}>
            {/* Display only: BDT is the only currency (the old row showed a chevron but did nothing) */}
            {renderRow('cash-outline', '#F59E0B', '#FEF3C7', 'Currency',
              <Text style={styles.rightValueText}>৳ BDT</Text>, undefined, false
            )}
            {/* The old "Budget Period" row did nothing; it now opens Budgets (monthly) */}
            {renderRow('calendar-number-outline', '#3B82F6', '#DBEAFE', 'Budget Period',
              <View style={styles.rightValueBox}>
                <Text style={styles.rightValueText}>Monthly</Text>
                {chevron}
              </View>, () => router.push('/budgets'), true
            )}
          </View>

          {/* Security */}
          {renderSectionHeader('SECURITY')}
          <View style={styles.cardGroup}>
            {renderRow('finger-print-outline', '#64748B', '#F1F5F9', 'Biometric Lock',
              <Switch value={isBiometricEnabled} onValueChange={setBiometricEnabled} trackColor={{ false: '#E2E8F0', true: COLORS.primary }} thumbColor="#fff" disabled={!isEnrolled} />,
              undefined, false, isEnrolled ? 'Locks again after 1 min in background' : 'Set up fingerprint or face unlock on your phone first'
            )}
            {renderRow('shield-checkmark-outline', '#64748B', '#F1F5F9', 'Privacy Policy',
              chevron, () => setShowPrivacyPolicy(true), true
            )}
          </View>

          {/* Data Management */}
          {renderSectionHeader('DATA MANAGEMENT')}
          <View style={styles.cardGroup}>
            {renderRow('cloud-upload-outline', COLORS.primary, '#DCFCE7', 'Export Backup',
              backingUp
                ? <Text style={styles.rightValueText}>Exporting…</Text>
                : chevron,
              backingUp ? undefined : handleExportBackup, false
            )}
            {renderRow('cloud-download-outline', '#3B82F6', '#DBEAFE', 'Import Backup',
              chevron,
              handlePickImportFile, false
            )}
            {renderRow('document-text-outline', '#8B5CF6', '#F3E8FF', 'Export PDF',
              exporting
                ? <Text style={styles.rightValueText}>Generating…</Text>
                : chevron,
              exporting ? undefined : handleExportPDF, false
            )}
            {renderRow('trash-outline', COLORS.expense, '#FEF2F2', 'Clear All Data',
              chevron, () => setShowClearConfirm(true), true
            )}
          </View>

          {/* About */}
          {renderSectionHeader('ABOUT')}
          <View style={styles.cardGroup}>
            {renderRow('sparkles-outline', '#64748B', '#F1F5F9', 'What\'s New',
              <View style={styles.rightValueBox}>
                <Text style={styles.rightValueText}>v0.1.0</Text>
                {chevron}
              </View>, () => setShowChangelog(true), true
            )}
          </View>

          <Text style={styles.footerText}>CashBook v0.1.0 · Your data stays on this device</Text>
        </View>
      </ScrollView>

      {/* What's New Modal */}
      {showChangelog && (
        <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowChangelog(false)} />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconBox}>
                <Ionicons name="layers-outline" size={32} color={COLORS.accent} />
              </View>
              <View style={styles.modalTitleBox}>
                <Text style={styles.modalTitle}>What's New</Text>
                <Text style={styles.modalSubtitle}>CashBook v0.1.0</Text>
              </View>
            </View>

            <View style={styles.modalFeatures}>
              <View style={styles.featureItem}>
                <Ionicons name="pie-chart-outline" size={24} color={'#7C3AED'} style={styles.featureIcon} />
                <View style={styles.featureTextContainer}>
                  <Text style={styles.featureTitle}>Budgets</Text>
                  <Text style={styles.featureDesc}>Monthly limits per category, with alerts at 80% and when you go over.</Text>
                </View>
              </View>

              <View style={styles.featureItem}>
                <Ionicons name="calendar-outline" size={24} color={'#2563EB'} style={styles.featureIcon} />
                <View style={styles.featureTextContainer}>
                  <Text style={styles.featureTitle}>Bills & Recurring Payments</Text>
                  <Text style={styles.featureDesc}>Reminders before rent, tuition or subscriptions are due; one tap logs the payment.</Text>
                </View>
              </View>

              <View style={styles.featureItem}>
                <Ionicons name="people-outline" size={24} color={'#D97706'} style={styles.featureIcon} />
                <View style={styles.featureTextContainer}>
                  <Text style={styles.featureTitle}>Lend & Borrow</Text>
                  <Text style={styles.featureDesc}>Track money with friends and colleagues, including partial repayments.</Text>
                </View>
              </View>

              <View style={styles.featureItem}>
                <Ionicons name="shield-checkmark-outline" size={24} color={COLORS.primary} style={styles.featureIcon} />
                <View style={styles.featureTextContainer}>
                  <Text style={styles.featureTitle}>Biometric Lock</Text>
                  <Text style={styles.featureDesc}>Now locks again when you return after a minute away.</Text>
                </View>
              </View>

              <View style={styles.featureItem}>
                <Ionicons name="document-text-outline" size={24} color={'#F59E0B'} style={styles.featureIcon} />
                <View style={styles.featureTextContainer}>
                  <Text style={styles.featureTitle}>PDF Export</Text>
                  <Text style={styles.featureDesc}>Reports now work offline and keep decimal amounts.</Text>
                </View>
              </View>
              {/* 
              <View style={styles.featureItem}>
                <Ionicons name="cloud-outline" size={24} color={'#06B6D4'} style={styles.featureIcon} />
                <View style={styles.featureTextContainer}>
                  <Text style={styles.featureTitle}>Cloud Edge Sync</Text>
                  <Text style={styles.featureDesc}>Your data instantly syncs securely across all devices through our storage.</Text>
                </View>
              </View> */}
            </View>

            <TouchableOpacity style={styles.modalButton} onPress={() => setShowChangelog(false)}>
              <Text style={styles.modalButtonText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Privacy Policy Modal */}
      {showPrivacyPolicy && (
        <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowPrivacyPolicy(false)} />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={[styles.modalIconBox, { backgroundColor: '#F1F5F9' }]}>
                <Ionicons name="shield-checkmark-outline" size={28} color="#64748B" />
              </View>
              <View style={styles.modalTitleBox}>
                <Text style={styles.modalTitle}>Privacy Policy</Text>
                <Text style={styles.modalSubtitle}>How we handle your data</Text>
              </View>
              <TouchableOpacity onPress={() => setShowPrivacyPolicy(false)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 400, marginBottom: 24 }} showsVerticalScrollIndicator={false}>
              <Text style={{ fontSize: 14, color: COLORS.text, lineHeight: 22, marginBottom: 12 }}>
                <Text style={{ fontWeight: 'bold' }}>1. Data Storage: </Text>
                All your financial data, including transactions, goals, budgets, bills and lend & borrow records, is stored locally on your device using SQLite. We do not transmit or store your financial data on external servers.
              </Text>
              <Text style={{ fontSize: 14, color: COLORS.text, lineHeight: 22, marginBottom: 12 }}>
                <Text style={{ fontWeight: 'bold' }}>2. Biometric Authentication: </Text>
                If enabled, we use your device's native FaceID or TouchID hardware to protect your data. Your biometric data never leaves your device and is not accessible to CashBook.
              </Text>
              <Text style={{ fontSize: 14, color: COLORS.text, lineHeight: 22, marginBottom: 12 }}>
                <Text style={{ fontWeight: 'bold' }}>3. Export features: </Text>
                When you export a PDF report or a backup file, it is generated locally. You have full control over where to share or save it.
              </Text>
              <Text style={{ fontSize: 14, color: COLORS.text, lineHeight: 22 }}>
                <Text style={{ fontWeight: 'bold' }}>4. Analytics: </Text>
                We do not integrate any third-party analytics trackers that monitor your specific financial inputs or behavior within the app.
              </Text>
            </ScrollView>

            <TouchableOpacity style={styles.modalButton} onPress={() => setShowPrivacyPolicy(false)}>
              <Text style={styles.modalButtonText}>I Understand</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Edit Profile Modal */}
      {showEditProfile && (
        <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowEditProfile(false)} />
          <KeyboardAvoidingView
            behavior="padding" // BUG FIX: on Android (edge-to-edge) the keyboard covered the Save button
            style={styles.modalContent}
          >
            <View style={styles.modalHeader}>
              <View style={[styles.modalIconBox, { backgroundColor: '#DCFCE7' }]}>
                <Ionicons name="person-outline" size={28} color={COLORS.primary} />
              </View>
              <View style={styles.modalTitleBox}>
                <Text style={styles.modalTitle}>Edit Profile</Text>
                <Text style={styles.modalSubtitle}>Update your personal information</Text>
              </View>
              <TouchableOpacity onPress={() => setShowEditProfile(false)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={{ marginBottom: 16 }}>
              <Text style={styles.editLabel}>FULL NAME</Text>
              <TextInput
                style={styles.editInput}
                value={editName}
                onChangeText={setEditName}
                placeholder="Enter your full name"
                placeholderTextColor="#94A3B8"
                autoCapitalize="words"
              />
            </View>

            <View style={{ marginBottom: 16 }}>
              <Text style={styles.editLabel}>DESIGNATION</Text>
              <TextInput
                style={styles.editInput}
                value={editDesignation}
                onChangeText={setEditDesignation}
                placeholder="e.g. Software Engineer"
                placeholderTextColor="#94A3B8"
                autoCapitalize="words"
              />
            </View>

            <View style={{ marginBottom: 24 }}>
              <Text style={styles.editLabel}>OCCUPATION</Text>
              <TextInput
                style={styles.editInput}
                value={editOccupation}
                onChangeText={setEditOccupation}
                placeholder="e.g. Full-time, Freelancer"
                placeholderTextColor="#94A3B8"
                autoCapitalize="words"
              />
            </View>

            <TouchableOpacity style={[styles.modalButton, { backgroundColor: COLORS.primary }]} onPress={handleSaveProfile}>
              <Text style={styles.modalButtonText}>Save Changes</Text>
            </TouchableOpacity>
          </KeyboardAvoidingView>
        </View>
      )}

      {/* Font Picker Modal */}
      {showFontPicker && (
        <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowFontPicker(false)} />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={[styles.modalIconBox, { backgroundColor: '#FCE7F3' }]}>
                <Ionicons name="text-outline" size={28} color="#EC4899" />
              </View>
              <View style={styles.modalTitleBox}>
                <Text style={styles.modalTitle}>Choose Font</Text>
                <Text style={styles.modalSubtitle}>Applied across the entire app</Text>
              </View>
              <TouchableOpacity onPress={() => setShowFontPicker(false)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            {FONT_OPTIONS.map((font, index) => (
              <TouchableOpacity
                key={font.key}
                style={[
                  styles.fontRow,
                  index < FONT_OPTIONS.length - 1 && { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
                ]}
                onPress={() => handleFontSelect(font.key)}
                activeOpacity={0.7}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[
                    styles.fontLabel,
                    { fontFamily: FONT_WEIGHT_MAPS[font.key]?.['400'] || font.key },
                    selectedFont === font.key && { color: COLORS.primary, fontWeight: '700', fontFamily: FONT_WEIGHT_MAPS[font.key]?.['700'] || font.key },
                  ]}>
                    {font.label}
                  </Text>
                  {selectedFont === font.key && (
                    <Text style={{ fontSize: 12, color: COLORS.primary, marginTop: 2, fontFamily: FONT_WEIGHT_MAPS[font.key]?.['400'] || font.key }}>Currently active</Text>
                  )}
                </View>
                {selectedFont === font.key && (
                  <View style={styles.fontCheck}>
                    <Ionicons name="checkmark" size={18} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Clear All Data Confirmation Modal */}
      {showClearConfirm && (
        <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowClearConfirm(false)} />
          <View style={styles.bottomSheet}>
            {/* Warning Icon */}
            <View style={styles.bsCenter}>
              <View style={[styles.bsIconCircle, { backgroundColor: '#FEF2F2' }]}>
                <Ionicons name="warning-outline" size={32} color={COLORS.expense} />
              </View>
              <Text style={styles.bsTitle}>Delete All Data?</Text>
              <Text style={styles.bsDescription}>
                This will permanently erase all your transactions, goals, budgets, bills, lend & borrow records, profile and preferences. Scheduled reminders are cancelled. This action cannot be undone.
              </Text>
            </View>

            {/* Summary of what gets deleted */}
            <View style={[styles.bsSummaryBox, { backgroundColor: '#FEF2F2' }]}>
              <View style={styles.bsSummaryRow}>
                <Ionicons name="receipt-outline" size={18} color={COLORS.expense} />
                <Text style={styles.bsSummaryText}>{transactions.length} transaction{transactions.length !== 1 ? 's' : ''}</Text>
              </View>
              <View style={styles.bsSummaryRow}>
                <Ionicons name="flag-outline" size={18} color={COLORS.expense} />
                <Text style={styles.bsSummaryText}>All goals, budgets, bills and lend & borrow records</Text>
              </View>
              <View style={[styles.bsSummaryRow, { marginBottom: 0 }]}>
                <Ionicons name="person-outline" size={18} color={COLORS.expense} />
                <Text style={styles.bsSummaryText}>Profile & preferences</Text>
              </View>
            </View>

            {/* Action Buttons */}
            <TouchableOpacity
              style={[styles.bsPrimaryBtn, { backgroundColor: '#EF4444' }]}
              activeOpacity={0.8}
              onPress={handleClearData}
              disabled={clearing}
            >
              <Text style={styles.bsPrimaryBtnText}>
                {clearing ? 'Deleting...' : 'Yes, Delete Everything'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.bsSecondaryBtn}
              activeOpacity={0.8}
              onPress={() => setShowClearConfirm(false)}
            >
              <Text style={styles.bsSecondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Import Backup Confirmation Modal */}
      {showImportConfirm && pendingBackup && (
        <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => { setShowImportConfirm(false); setPendingBackup(null); }} />
          <View style={styles.bottomSheet}>
            {/* Icon */}
            <View style={styles.bsCenter}>
              <View style={[styles.bsIconCircle, { backgroundColor: '#EFF6FF' }]}>
                <Ionicons name="cloud-download-outline" size={32} color="#3B82F6" />
              </View>
              <Text style={styles.bsTitle}>Restore from Backup?</Text>
              <Text style={styles.bsDescription}>
                This will replace all your current data with the backup from{' '}
                <Text style={{ fontWeight: 'bold', color: '#334155' }}>
                  {new Date(pendingBackup.exportedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </Text>
                . This action cannot be undone.
              </Text>
            </View>

            {/* Backup summary */}
            <View style={[styles.bsSummaryBox, { backgroundColor: '#EFF6FF' }]}>
              <View style={styles.bsSummaryRow}>
                <Ionicons name="receipt-outline" size={18} color="#3B82F6" />
                <Text style={styles.bsSummaryText}>
                  {pendingBackup.data.transactions.length} transaction{pendingBackup.data.transactions.length !== 1 ? 's' : ''}
                </Text>
              </View>
              <View style={styles.bsSummaryRow}>
                <Ionicons name="flag-outline" size={18} color="#3B82F6" />
                <Text style={styles.bsSummaryText}>
                  {pendingBackup.data.goals.length} saving goal{pendingBackup.data.goals.length !== 1 ? 's' : ''}
                </Text>
              </View>
              {((pendingBackup.data.bills?.length ?? 0) + (pendingBackup.data.budgets?.length ?? 0) + (pendingBackup.data.debts?.length ?? 0)) > 0 && (
                <View style={styles.bsSummaryRow}>
                  <Ionicons name="calendar-outline" size={18} color="#3B82F6" />
                  <Text style={styles.bsSummaryText}>
                    {pendingBackup.data.budgets?.length ?? 0} budgets, {pendingBackup.data.bills?.length ?? 0} bills, {pendingBackup.data.debts?.length ?? 0} lend & borrow records
                  </Text>
                </View>
              )}
              <View style={[styles.bsSummaryRow, { marginBottom: 0 }]}>
                <Ionicons name="person-outline" size={18} color="#3B82F6" />
                <Text style={styles.bsSummaryText}>
                  {pendingBackup.data.preferences.userProfile?.fullName || 'Guest User'}'s profile & preferences
                </Text>
              </View>
            </View>

            {/* Warning */}
            <View style={styles.bsWarningBox}>
              <Ionicons name="alert-circle" size={18} color="#D97706" style={{ marginTop: 1 }} />
              <Text style={styles.bsWarningText}>
                Your current transactions, goals, and preferences will be permanently replaced.
              </Text>
            </View>

            {/* Action Buttons */}
            <TouchableOpacity
              style={[styles.bsPrimaryBtn, { backgroundColor: '#3B82F6' }]}
              activeOpacity={0.8}
              onPress={handleConfirmImport}
              disabled={importing}
            >
              <Text style={styles.bsPrimaryBtnText}>
                {importing ? 'Restoring…' : 'Yes, Restore Backup'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.bsSecondaryBtn}
              activeOpacity={0.8}
              onPress={() => { setShowImportConfirm(false); setPendingBackup(null); }}
            >
              <Text style={styles.bsSecondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Toast */}
      {toastMessage && (
        <View style={styles.toastContainer}>
          <Ionicons name="information-circle" size={22} color="#38BDF8" />
          <Text style={styles.toastText}>
            {toastMessage}
          </Text>
        </View>
      )}
    </View>
  );
}


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollView: {
    flex: 1,
  },

  // ── Hero ──
  hero: {
    backgroundColor: SURFACE.navy,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  glow: { position: 'absolute', borderRadius: 999 },
  glowA: { width: 260, height: 260, top: -90, right: -80, backgroundColor: 'rgba(22,163,74,0.30)' },
  glowB: { width: 180, height: 180, top: -30, right: -20, backgroundColor: 'rgba(74,222,128,0.18)' },
  glowC: { width: 220, height: 220, bottom: -140, left: -70, backgroundColor: 'rgba(22,163,74,0.16)' },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  glassIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: SURFACE.glass,
    borderWidth: 1,
    borderColor: SURFACE.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: 'rgba(74,222,128,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: 'bold',
  },
  profileInfo: {
    flex: 1,
    marginLeft: 14,
  },
  profileName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  profileSubtitle: {
    fontSize: 13.5,
    color: SURFACE.mutedOnDark,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  glassChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: SURFACE.glass,
    borderWidth: 1,
    borderColor: SURFACE.glassBorder,
  },
  glassChipText: { fontSize: 12.5, fontWeight: '600', color: '#E2E8F0', flexShrink: 1 },
  balanceCard: {
    marginTop: 18,
    borderRadius: 22,
    padding: 18,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: SURFACE.glassBorder,
  },
  balanceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  balanceLabel: { fontSize: 13.5, color: SURFACE.mutedOnDark, fontWeight: '500' },
  balanceValue: { fontSize: 32, fontWeight: '800', color: '#FFFFFF', marginTop: 6, marginBottom: 16, letterSpacing: -0.5 },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  statValue: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 11.5,
    color: SURFACE.mutedOnDark,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },

  // ── Body ──
  body: { paddingHorizontal: 20, paddingTop: 18 },
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.card,
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  quickItem: { flex: 1, alignItems: 'center' },
  quickIcon: {
    width: 50,
    height: 50,
    borderRadius: 18,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickLabel: { fontSize: 12.5, fontWeight: '600', color: '#334155' },
  tileRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  tile: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 16,
    minHeight: 128,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    overflow: 'hidden',
  },
  tileTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  tileValue: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 10 },
  tileSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  tileArt: { position: 'absolute', right: 10, bottom: 8 },
  flowBar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14, gap: 3 },
  flowExpense: { backgroundColor: '#F87171', borderRadius: 4 },
  flowIncome: { backgroundColor: '#4ADE80', borderRadius: 4 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
    letterSpacing: 0.5,
    marginTop: 24,
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  cardGroup: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    minHeight: 60,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  rowSub: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rightValueBox: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rightValueText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginRight: 4,
  },
  footerText: {
    textAlign: 'center',
    fontSize: 12.5,
    color: '#94A3B8',
    marginTop: 28,
    marginBottom: 32,
  },
  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  permissionBannerIcon: {
    marginRight: 10,
    marginTop: 1,
  },
  permissionBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#92400E',
    lineHeight: 19,
  },
  permissionBannerLink: {
    fontWeight: '700',
    color: '#B45309',
  },
  modalOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalIconBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  modalTitleBox: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  modalSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  modalFeatures: {
    marginBottom: 24,
  },
  featureItem: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  featureIcon: {
    marginRight: 16,
    marginTop: 2,
  },
  featureTextContainer: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  featureDesc: {
    fontSize: 14,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  modalButton: {
    backgroundColor: '#3B82F6',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  editLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 4,
  },
  editInput: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  fontRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
  },
  fontLabel: {
    fontSize: 16,
    fontWeight: '500',
  },
  fontCheck: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // ── Bottom-sheet modal styles (replaced tw/twrnc to fix APK crash) ──────
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 24,
  },
  bsCenter: {
    alignItems: 'center',
    marginBottom: 24,
  },
  bsIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  bsTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  bsDescription: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 21,
    paddingHorizontal: 16,
  },
  bsSummaryBox: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  bsSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  bsSummaryText: {
    fontSize: 14,
    color: '#334155',
    marginLeft: 12,
  },
  bsWarningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    padding: 12,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  bsWarningText: {
    fontSize: 12,
    color: '#92400E',
    marginLeft: 8,
    flex: 1,
    lineHeight: 18,
  },
  bsPrimaryBtn: {
    width: '100%',
    paddingVertical: 16,
    borderRadius: 16,
    marginBottom: 12,
    alignItems: 'center',
  },
  bsPrimaryBtnText: {
    textAlign: 'center',
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
  bsSecondaryBtn: {
    width: '100%',
    backgroundColor: '#F1F5F9',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  bsSecondaryBtnText: {
    textAlign: 'center',
    color: '#334155',
    fontWeight: 'bold',
    fontSize: 16,
  },
  toastContainer: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    backgroundColor: '#1E293B',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 50,
  },
  toastText: {
    color: '#FFFFFF',
    flex: 1,
    flexWrap: 'wrap',
    fontSize: 13.5,
    marginLeft: 12,
    fontWeight: '500',
    lineHeight: 20,
  },
});
