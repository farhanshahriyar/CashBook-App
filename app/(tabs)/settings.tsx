import React, { useState, useCallback, useEffect, useMemo } from 'react';
// NOTE: tw (twrnc) removed from this file — it caused runtime crashes in production APK
// builds due to on-the-fly parsing of arbitrary-value classes. All styles are now in StyleSheet.
import {
  View,
  StyleSheet,
  Switch,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  KeyboardAvoidingView,
  Modal,
} from 'react-native';
import { Text, TextInput } from '../../components/ui/Typography';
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
import { COLORS, SURFACE, themed, statusBarStyle, badge, currentScheme } from '../../lib/constants';
import { SCHEME_OPTIONS } from '../../lib/palette';
import Constants from 'expo-constants';
import * as Font from 'expo-font';
import { useCurrency } from '../../contexts/CurrencyContext';
import { CURRENCIES } from '../../lib/currency';
import { ALL_FONT_FILES } from '../../lib/fonts';
import { formatCurrency, getLocalDateString } from '../../lib/format';
import { clearAllData } from '../../lib/db/queries';
import { exportBackup, validateBackup, importBackup, readBackupFile, getLastBackupAt, removeCachedExports, CashBookBackup } from '../../lib/backup';
import { buildStatementHtml, statementPeriod, type StatementPeriodKind } from '../../lib/report';
import { cancelAllScheduledNotifications, sendTestNotification } from '../../lib/notifications';
import { formatReminderTime, isValidReminderTime, type ReminderTime } from '../../lib/reminders';
import { parseTheme } from '../../lib/theme';
import { File, Paths } from 'expo-file-system';
import { StatementSheet } from '../../components/profile/StatementSheet';
import { DeleteAccountSheet } from '../../components/profile/DeleteAccountSheet';
import { ReminderTimeSheet } from '../../components/profile/ReminderTimeSheet';
import { billStatus, sortBillsByDue, daysBetween, debtSummary } from '../../lib/planner';
import { roundMoney } from '../../lib/money';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { useTheme } from '../../contexts/ThemeContext';
import { ThemedFill } from '../../components/ui/ThemedFill';
import { AvatarContent } from '../../components/profile/Avatar';

const HIDE_BALANCE_KEY = '@cashbook/hide_balance';
type IconName = keyof typeof Ionicons.glyphMap;

/** Rejects with Error('timeout') if `promise` has not settled within `ms`. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

/** Version shown in the app, read from app.json so it never drifts. */
const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

type NoteItem = { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; desc: string };

/** What's New for this version, grouped the way release notes usually are. */
const RELEASE_NOTES: { title: string; items: NoteItem[] }[] = [
  {
    title: 'NEW',
    items: [
      { icon: 'person-remove-outline', title: 'Delete Account', desc: 'Erase your records, profile and settings from this phone and start over. Find it in Profile, under Data.' },
      { icon: 'bar-chart-outline', title: 'Daily and monthly spending', desc: 'Switch the Home chart to Daily or Monthly and compare with the period before.' },
      { icon: 'camera-outline', title: 'Profile picture', desc: 'Add your own photo. Tap the picture on the Profile tab.' },
      { icon: 'cash-outline', title: 'Currency', desc: 'Show amounts in Taka, Dollar, Euro, Rupee, Ruble and more. Find it in Profile.' },
      { icon: 'contrast-outline', title: 'Dark mode', desc: 'Choose Light, Dark, or System to follow your phone. Find it in Appearance.' },
      { icon: 'text-outline', title: 'Fonts', desc: 'Pick the font for the whole app, including classic serifs like Georgia, Times New Roman and Lora.' },
      { icon: 'color-palette-outline', title: 'Theme color', desc: 'Make CashBook yours with a solid color, a gradient, or any color you like.' },
      { icon: 'bar-chart-outline', title: 'Cash flow charts', desc: 'See money in and out week by week, and touch the balance line to check any day.' },
      { icon: 'notifications-outline', title: 'One daily reminder', desc: 'A single notification at the time you choose, covering bills due and budgets running low.' },
      { icon: 'document-text-outline', title: 'PDF statements', desc: 'Pick a period and share a clean statement with totals and every entry.' },
    ],
  },
  {
    title: 'IMPROVED',
    items: [
      { icon: 'images-outline', title: 'Welcome screen', desc: 'New pictures that match the current design, in light and dark.' },
      { icon: 'rocket-outline', title: 'Opens faster', desc: 'No more waiting on the opening screen.' },
      { icon: 'alarm-outline', title: 'Bill reminders', desc: 'Choose when reminding starts, from 1 day to 1 week before the due date.' },
      { icon: 'cloud-upload-outline', title: 'Backup & restore', desc: 'Safer export and import, and Profile shows when you last backed up.' },
      { icon: 'flash-outline', title: 'Faster statements', desc: 'Statements for long histories are now created in a fraction of the time.' },
      { icon: 'shield-checkmark-outline', title: 'More reliable', desc: 'Creating a PDF can no longer hang, and amounts with letters or extra dots are rejected.' },
    ],
  },
  {
    title: 'CHANGED',
    items: [
      { icon: 'trash-outline', title: 'Clear All Data', desc: 'Now erases your records only and keeps your profile and settings.' },
      { icon: 'swap-vertical-outline', title: 'Red and green', desc: 'Spending is red and income is green everywhere, so you can tell them apart at a glance.' },
      { icon: 'apps-outline', title: 'New look', desc: 'A redesigned Profile tab and bottom bar with a quick Add button.' },
      { icon: 'flag-outline', title: 'Simpler goals', desc: 'Goals no longer ask for a deadline; just set a target and add funds.' },
    ],
  },
];

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isBiometricEnabled, setBiometricEnabled, isEnrolled, authenticate } = useAppLock();
  const { balance, transactions, goals, monthlyIncome, monthlyExpense, refresh } = useFinance();
  const { profile, photo, setPhoto, removePhoto, saveProfile, clearUserData } = useUser();
  const { selectedFont, setSelectedFont } = useFont();
  const { theme, accent, fill, updateTheme, resetTheme, schemePref } = useTheme();
  const {
    hasPermission,
    pushEnabled,
    setPushEnabled,
    reminderTime,
    setReminderTime,
    resetNotificationState,
  } = useNotifications();
  const { bills, debts, budgetStatuses, refreshPlanner } = usePlanner();
  const [showStatement, setShowStatement] = useState(false);
  const [showTimeSheet, setShowTimeSheet] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  useEffect(() => {
    getLastBackupAt().then(setLastBackupAt).catch(() => undefined);
  }, []);
  const [exporting, setExporting] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const { currency, setCurrency } = useCurrency();
  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);
  const [showFontPicker, setShowFontPicker] = useState(false);
  const [previewsReady, setPreviewsReady] = useState(false);
  // The list shows each name in its own font, so load them all when it is opened
  useEffect(() => {
    if (!showFontPicker || previewsReady) return;
    Font.loadAsync(ALL_FONT_FILES)
      .catch(() => undefined)
      .finally(() => setPreviewsReady(true));
  }, [showFontPicker, previewsReady]);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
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

  // Toast state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  // Erases the records only; the profile and settings stay
  const handleClearData = useCallback(async () => {
    setClearing(true);
    try {
      await clearAllData();
      removeCachedExports();
      // Reminders re-plan themselves from the now empty lists (components/ReminderSync.tsx)
      await Promise.all([refresh(), refreshPlanner()]);
      setShowClearConfirm(false);
      showToast('All records were erased');
    } catch (err) {
      Alert.alert('Error', 'Could not clear data. Please try again.');
    } finally {
      setClearing(false);
    }
  }, [refresh, refreshPlanner, showToast]);

  // Erases the records, profile, picture, settings and reminders, then starts over
  const handleDeleteAccount = useCallback(async () => {
    setDeletingAccount(true);
    try {
      // With the app lock on, only the owner can delete
      if (isBiometricEnabled && isEnrolled && !(await authenticate('Confirm to delete your account'))) return;

      await clearAllData();
      removeCachedExports();
      await Promise.all([refresh(), refreshPlanner()]);

      // Reminders already scheduled would keep arriving after the account is gone
      await cancelAllScheduledNotifications().catch(() => undefined);
      resetNotificationState();

      await AsyncStorage.clear();
      clearUserData();
      await setBiometricEnabled(false);
      setSelectedFont('Inter');
      setCurrency('BDT');
      setHideBalance(false);
      resetTheme();
      setLastBackupAt(null);

      setShowDeleteAccount(false);
      router.replace('/onboarding/welcome');
    } catch (err) {
      Alert.alert('Error', 'Could not delete your account. Please try again.');
    } finally {
      setDeletingAccount(false);
    }
  }, [router, refresh, refreshPlanner, resetNotificationState, clearUserData, isBiometricEnabled, isEnrolled, authenticate, setBiometricEnabled, setSelectedFont, setCurrency, resetTheme]);

  // Edit profile form state
  const [editName, setEditName] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editOccupation, setEditOccupation] = useState('');

  // ── Notification toggle handlers ──────────────────────────────────────────
  // The toggles now ask for permission themselves and report the result, so the
  // hint is based on the fresh answer instead of the (possibly stale) state.
  const handlePushToggle = useCallback(async (value: boolean) => {
    const granted = await setPushEnabled(value);
    if (value && !granted) {
      showToast('Please enable notifications for CashBook in your device Settings to receive daily reminders.');
    }
  }, [setPushEnabled, showToast]);

  const handleSaveReminderTime = useCallback((time: ReminderTime) => {
    setReminderTime(time);
    setShowTimeSheet(false);
    showToast(`Daily reminder set for ${formatReminderTime(time)}`);
  }, [setReminderTime, showToast]);

  const handleTestNotification = useCallback(async () => {
    const sent = await sendTestNotification('This is how your daily reminder looks. Bills due soon and budgets running low appear here too.').catch(() => false);
    if (!sent) {
      Alert.alert('Notifications are blocked', 'Allow notifications for CashBook in your device Settings, then try again.');
    }
  }, []);

  const pickPhoto = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      await setPhoto(asset.uri, asset.name);
    } catch (err: any) {
      Alert.alert('Picture not added', err?.message || 'Could not use that picture.');
    }
  };

  const handlePhotoPress = () => {
    if (!photo) {
      pickPhoto();
      return;
    }
    Alert.alert('Profile picture', undefined, [
      { text: 'Remove', style: 'destructive', onPress: () => { removePhoto(); } },
      { text: 'Cancel', style: 'cancel' },
      { text: 'Change', onPress: () => { pickPhoto(); } },
    ]);
  };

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

  const handleCreateStatement = useCallback(async (kind: StatementPeriodKind) => {
    setExporting(true);
    try {
      const period = statementPeriod(kind, new Date());
      const html = buildStatementHtml({
        userName: profile?.fullName || 'CashBook user',
        subtitle: Array.from(new Set([profile?.designation, profile?.occupation].map((p) => (p || '').trim()).filter(Boolean))).join(' · '),
        period,
        transactions,
        generatedAt: new Date(),
        colors: fill,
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

      // A4 in points
      // BUG FIX: if Android's WebView renderer crashes, printToFileAsync never settles and the
      // button spun forever. Give up after 30 s with a clear message instead.
      const { uri } = await withTimeout(Print.printToFileAsync({ html, width: 595, height: 842 }), 30_000);
      // Give the file a readable name, e.g. CashBook-statement-December-2026.pdf
      let shareUri = uri;
      try {
        const named = new File(Paths.cache, `CashBook-statement-${period.label.replace(/[^A-Za-z0-9]+/g, '-').replace(/-+$/, '')}.pdf`);
        if (named.exists) named.delete();
        new File(uri).copy(named);
        shareUri = named.uri;
      } catch {
        shareUri = uri;
      }
      setShowStatement(false);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(shareUri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Share CashBook statement' });
      } else {
        Alert.alert('Statement created', 'Sharing is not available on this device.');
      }
    } catch (err) {
      console.error('Statement export error:', err);
      Alert.alert(
        'Export Failed',
        err instanceof Error && err.message === 'timeout'
          ? 'Creating the PDF took too long. Please try again; if it keeps happening, restart the app.'
          : 'Could not create the PDF statement. Please try again.'
      );
    } finally {
      setExporting(false);
    }
  }, [transactions, profile, fill]);

  // ── Backup Export ─────────────────────────────────────────────────────────
  const handleExportBackup = useCallback(async () => {
    setBackingUp(true);
    try {
      const fileUri = await exportBackup();
      setLastBackupAt(new Date().toISOString());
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
      // Any file type: backups saved through WhatsApp, Drive or email often lose
      // the JSON type and could not be picked. The content is checked instead.
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) return;

      const asset = result.assets[0];

      let parsed: unknown;
      try {
        parsed = await readBackupFile(asset.uri);
      } catch {
        Alert.alert('Not a backup file', 'This file is not a CashBook backup. Pick the .json file made by Export Backup.');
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
      // Apply restored settings now instead of after a restart. The biometric
      // lock is left as it is on this phone (it may have no fingerprint set up).
      const remind = !!prefs.pushEnabled || !!prefs.weeklyEnabled;
      if (remind !== pushEnabled) await setPushEnabled(remind);
      if (isValidReminderTime(prefs.reminderTime)) setReminderTime(prefs.reminderTime);
      if (prefs.theme) updateTheme(parseTheme(JSON.stringify(prefs.theme)));

      setShowImportConfirm(false);
      setPendingBackup(null);
      showToast('Backup restored successfully! 🎉');
    } catch (err) {
      console.error('Import backup error:', err);
      Alert.alert('Restore Failed', 'Could not restore backup. Your existing data was not changed.');
    } finally {
      setImporting(false);
    }
  }, [pendingBackup, refresh, refreshPlanner, saveProfile, showToast, pushEnabled, setPushEnabled, setReminderTime, updateTheme]);

  const renderSectionHeader = (title: string) => (
    <Text style={styles.sectionTitle}>{title}</Text>
  );

  // Every row uses the same neutral icon tile; only destructive rows are red.
  const renderRow = (
    iconName: IconName,
    label: string,
    rightContent: React.ReactNode,
    onPress?: () => void,
    hideBorder: boolean = false,
    subtitle?: string,
    danger: boolean = false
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
          <View style={[styles.iconBox, danger && { backgroundColor: COLORS.expenseLight }]}>
            <Ionicons name={iconName} size={18} color={danger ? COLORS.expense : COLORS.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, danger && { color: COLORS.expense }]}>{label}</Text>
            {!!subtitle && <Text style={styles.rowSub} numberOfLines={1}>{subtitle}</Text>}
          </View>
        </View>
        <View style={styles.rowRight}>{rightContent}</View>
      </Component>
    );
  };

  const chevron = <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />;
  const toggle = (value: boolean, onChange: (v: boolean) => void, disabled = false) => (
    <Switch
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      trackColor={{ false: COLORS.track, true: accent }}
      thumbColor="#FFFFFF"
    />
  );

  const quickActions: { label: string; icon: IconName; onPress: () => void; busy?: boolean }[] = [
    { label: 'Edit', icon: 'create-outline', onPress: openEditProfile },
    { label: 'Statement', icon: 'document-text-outline', onPress: () => setShowStatement(true) },
    { label: backingUp ? 'Saving…' : 'Backup', icon: 'cloud-upload-outline', onPress: handleExportBackup, busy: backingUp },
    { label: 'Restore', icon: 'cloud-download-outline', onPress: handlePickImportFile },
  ];

  // Designation · occupation, without repeating the same word twice
  const subtitleParts = Array.from(new Set([profile?.designation, profile?.occupation].map((p) => (p || '').trim()).filter(Boolean)));
  const activeBills = bills.filter((b) => b.isActive).length;

  return (
    <View style={styles.container}>
      <StatusBar style={statusBarStyle()} />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.page}>
          {/* Top bar */}
          <View style={styles.topBar}>
            <Text style={styles.pageTitle}>Profile</Text>
            <TouchableOpacity style={styles.iconBtn} onPress={openEditProfile} accessibilityLabel="Edit profile">
              <Ionicons name="create-outline" size={19} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          {/* Identity */}
          <View style={styles.identity}>
            <TouchableOpacity
              style={styles.avatarButton}
              onPress={handlePhotoPress}
              accessibilityRole="button"
              accessibilityLabel={photo ? 'Change profile picture' : 'Add profile picture'}
            >
              <View style={styles.avatar}>
                <ThemedFill />
                <AvatarContent initials={initials || 'G'} textStyle={styles.avatarText} />
              </View>
              <View style={styles.cameraBadge}>
                <Ionicons name="camera" size={15} color={COLORS.text} />
              </View>
            </TouchableOpacity>
            <Text style={styles.profileName} numberOfLines={1}>{profile?.fullName || 'Guest User'}</Text>
            <Text style={styles.profileSubtitle} numberOfLines={1}>
              {subtitleParts.length ? subtitleParts.join(' · ') : 'Add your designation'}
            </Text>
            <View style={styles.chip}>
              <Ionicons name={isBiometricEnabled ? 'lock-closed' : 'phone-portrait-outline'} size={12} color={COLORS.textSecondary} />
              <Text style={styles.chipText}>{isBiometricEnabled ? 'Locked · stored on device' : 'Stored on this device'}</Text>
            </View>
          </View>

          {/* Balance card */}
          <View style={styles.balanceCard}>
            <ThemedFill />
            <View style={styles.balanceTop}>
              <Text style={styles.balanceLabel}>Total balance</Text>
              <TouchableOpacity style={styles.eyeBtn} onPress={toggleHideBalance} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel={hideBalance ? 'Show amounts' : 'Hide amounts'}>
                <Ionicons name={hideBalance ? 'eye-off-outline' : 'eye-outline'} size={19} color={COLORS.white} />
              </TouchableOpacity>
            </View>
            <Text style={styles.balanceValue} numberOfLines={1} adjustsFontSizeToFit>{masked(formatCurrency(balance))}</Text>
            <View style={styles.statsRow}>
              <View style={styles.statColumn}>
                <Text style={styles.statValue} numberOfLines={1}>{masked(formatCurrency(savedAmount))}</Text>
                <Text style={styles.statLabel}>In goals</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statColumn}>
                <Text style={styles.statValue}>{totalTransactions}</Text>
                <Text style={styles.statLabel}>Transactions</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statColumn}>
                <Text style={styles.statValue} numberOfLines={1}>
                  {masked((netThisMonth >= 0 ? '+' : '-') + formatCurrency(Math.abs(netThisMonth)))}
                </Text>
                <Text style={styles.statLabel}>This month</Text>
              </View>
            </View>
          </View>

          {/* Quick actions */}
          <View style={styles.quickRow}>
            {quickActions.map((a) => (
              <TouchableOpacity key={a.icon} style={styles.quickItem} onPress={a.busy ? undefined : a.onPress} activeOpacity={0.7} accessibilityLabel={a.label}>
                <View style={styles.quickIcon}>
                  <Ionicons name={a.icon} size={21} color={COLORS.text} />
                </View>
                <Text style={styles.quickLabel}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* This month & upcoming */}
          <View style={styles.tileRow}>
            <View style={styles.tile}>
              <Text style={styles.tileTitle}>This month</Text>
              <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{masked(formatCurrency(monthlyExpense))}</Text>
              <Text style={styles.tileSub} numberOfLines={1}>spent · {masked(formatCurrency(monthlyIncome))} in</Text>
              <View style={styles.flowBar} accessibilityLabel={monthFlow > 0 ? `Spent ${Math.round(expenseShare)} percent of this month's money flow` : 'No money flow this month'}>
                {monthFlow > 0 && <View style={[styles.flowFill, { backgroundColor: COLORS.expense, width: `${Math.min(Math.max(expenseShare, 3), 100)}%` }]} />}
              </View>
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
                  <Text style={[styles.tileValue, { fontSize: 17 }]}>No dues</Text>
                  <Text style={styles.tileSub}>Tap to add a bill</Text>
                </>
              )}
              <Ionicons name="calendar-clear-outline" size={18} color={COLORS.muted} style={styles.tileArt} />
            </TouchableOpacity>
          </View>

          {/* Planning tools */}
          {renderSectionHeader('Planning')}
          <View style={styles.cardGroup}>
            {renderRow('pie-chart-outline', 'Budgets', chevron, () => router.push('/budgets'), false,
              budgetStatuses.length === 0 ? 'Set monthly limits per category' : budgetsAttention > 0 ? `${budgetsAttention} need attention` : `${budgetStatuses.length} on track`)}
            {renderRow('calendar-outline', 'Bills & Recurring', chevron, () => router.push('/bills'), false,
              activeBills ? `${activeBills} active` : 'Rent, tuition, subscriptions')}
            {renderRow('people-outline', 'Lend & Borrow', chevron, () => router.push('/debts'), true,
              debtTotals.openCount ? `${formatCurrency(debtTotals.owedToMe)} to receive · ${formatCurrency(debtTotals.iOwe)} to pay` : 'Track money with friends')}
          </View>

          {/* Notifications */}
          {renderSectionHeader('Notifications')}

          {/* Permission-denied banner (only once the user has turned a reminder on) */}
          {!hasPermission && pushEnabled && (
            <View style={styles.permissionBanner}>
              <View style={styles.permissionBannerIcon}>
                <Ionicons name="alert-circle" size={18} color={COLORS.warn} />
              </View>
              <Text style={styles.permissionBannerText}>
                Notifications are disabled. Enable them in your{' '}
                <Text style={styles.permissionBannerLink}>device Settings → CashBook</Text> to
                receive reminders.
              </Text>
            </View>
          )}

          <View style={styles.cardGroup}>
            {renderRow('notifications-outline', 'Daily reminder', toggle(pushEnabled, handlePushToggle), undefined, false,
              pushEnabled ? 'One a day, with bills and budgets' : 'Off · due bills are still mentioned')}
            {renderRow('time-outline', 'Reminder time',
              <View style={styles.rightValueBox}>
                <Text style={styles.rightValueText}>{formatReminderTime(reminderTime)}</Text>
                {chevron}
              </View>, () => setShowTimeSheet(true), true)}
          </View>

          {/* Preferences */}
          {renderSectionHeader('Preferences')}
          <View style={styles.cardGroup}>
            {renderRow('contrast-outline', 'Appearance', chevron, () => router.push('/appearance'), false,
              SCHEME_OPTIONS.find((o) => o.key === schemePref)?.label + (schemePref === 'system' ? ' (follows your phone)' : ' mode'))}
            {renderRow('text-outline', 'Font', chevron, () => setShowFontPicker(true), false,
              FONT_OPTIONS.find((f) => f.key === selectedFont)?.label ?? 'Inter')}
            {renderRow('color-palette-outline', 'Theme color', chevron, () => router.push('/appearance'), false,
              theme.mode === 'gradient' ? 'Gradient' : 'Solid')}
            {renderRow('cash-outline', 'Currency',
              <View style={styles.rightValueBox}>
                <Text style={styles.rightValueText}>{currency.symbol.trim() === currency.code ? currency.code : `${currency.symbol.trim()} ${currency.code}`}</Text>
                {chevron}
              </View>, () => setShowCurrencyPicker(true), false)}
            {/* Budgets are monthly; the row opens Budgets */}
            {renderRow('calendar-number-outline', 'Budget Period',
              <View style={styles.rightValueBox}>
                <Text style={styles.rightValueText}>Monthly</Text>
                {chevron}
              </View>, () => router.push('/budgets'), true)}
          </View>

          {/* Security */}
          {renderSectionHeader('Security')}
          <View style={styles.cardGroup}>
            {renderRow('finger-print-outline', 'Biometric Lock',
              toggle(isBiometricEnabled, setBiometricEnabled, !isEnrolled),
              undefined, false, isEnrolled ? 'Locks again after 1 min in background' : 'Set up fingerprint or face unlock on your phone first')}
            {renderRow('shield-checkmark-outline', 'Privacy Policy', chevron, () => setShowPrivacyPolicy(true), true)}
          </View>

          {/* Data Management */}
          {renderSectionHeader('Data')}
          <View style={styles.cardGroup}>
            {renderRow('cloud-upload-outline', 'Export Backup',
              backingUp ? <Text style={styles.rightValueText}>Exporting…</Text> : chevron,
              backingUp ? undefined : handleExportBackup, false,
              lastBackupAt
                ? `Last backup ${new Date(lastBackupAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
                : 'Not backed up yet')}
            {renderRow('cloud-download-outline', 'Import Backup', chevron, handlePickImportFile, false, 'Restore from a backup file')}
            {renderRow('document-text-outline', 'Statement (PDF)', chevron, () => setShowStatement(true), false, 'Pick a period and share')}
            {renderRow('trash-outline', 'Clear All Data', chevron, () => setShowClearConfirm(true), false, 'Erase records, keep your profile', true)}
            {renderRow('person-remove-outline', 'Delete Account', chevron, () => setShowDeleteAccount(true), true, 'Erase everything and start over', true)}
          </View>

          {/* About */}
          {renderSectionHeader('About')}
          <View style={styles.cardGroup}>
            {renderRow('sparkles-outline', 'What\'s New',
              <View style={styles.rightValueBox}>
                <Text style={styles.rightValueText}>v{APP_VERSION}</Text>
                {chevron}
              </View>, () => setShowChangelog(true), true)}
          </View>

          <Text style={styles.footerText}>CashBook v{APP_VERSION} · Your data stays on this device</Text>
        </View>
      </ScrollView>
      {/* Keeps scrolled content from running under the status bar */}
      <View style={[styles.statusCover, { height: insets.top }]} pointerEvents="none" />

      <StatementSheet
        visible={showStatement}
        transactions={transactions}
        busy={exporting}
        onClose={() => setShowStatement(false)}
        onCreate={handleCreateStatement}
      />
      <ReminderTimeSheet
        visible={showTimeSheet}
        value={reminderTime}
        onClose={() => setShowTimeSheet(false)}
        onSave={handleSaveReminderTime}
        onTest={handleTestNotification}
      />

      <DeleteAccountSheet
        visible={showDeleteAccount}
        busy={deletingAccount}
        onClose={() => setShowDeleteAccount(false)}
        onDelete={handleDeleteAccount}
      />

      {/* What's New Modal */}
      {showChangelog && (
        <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => setShowChangelog(false)}>
          <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowChangelog(false)} />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconBox}>
                <Ionicons name="layers-outline" size={28} color={COLORS.text} />
              </View>
              <View style={styles.modalTitleBox}>
                <Text style={styles.modalTitle}>What's New</Text>
                <Text style={styles.modalSubtitle}>CashBook v{APP_VERSION}</Text>
              </View>
            </View>

            <ScrollView style={styles.notesScroll} showsVerticalScrollIndicator={false}>
              {RELEASE_NOTES.map((group) => (
                <View key={group.title} style={styles.modalFeatures}>
                  <Text style={styles.fontGroup}>{group.title}</Text>
                  {group.items.map((item) => (
                    <View key={item.title} style={styles.featureItem}>
                      <Ionicons name={item.icon} size={24} color={COLORS.text} style={styles.featureIcon} />
                      <View style={styles.featureTextContainer}>
                        <Text style={styles.featureTitle}>{item.title}</Text>
                        <Text style={styles.featureDesc}>{item.desc}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity style={styles.modalButton} onPress={() => setShowChangelog(false)}>
              <ThemedFill />
              <Text style={styles.modalButtonText}>Got it</Text>
            </TouchableOpacity>
          </View>
          </View>
        </Modal>
      )}

      {/* Privacy Policy Modal */}
      {showPrivacyPolicy && (
        <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => setShowPrivacyPolicy(false)}>
          <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowPrivacyPolicy(false)} />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconBox}>
                <Ionicons name="shield-checkmark-outline" size={28} color={COLORS.text} />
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
              <ThemedFill />
              <Text style={styles.modalButtonText}>I Understand</Text>
            </TouchableOpacity>
          </View>
          </View>
        </Modal>
      )}

      {/* Edit Profile Modal */}
      {showEditProfile && (
        <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => setShowEditProfile(false)}>
          <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowEditProfile(false)} />
          <KeyboardAvoidingView
            behavior="padding" // BUG FIX: on Android (edge-to-edge) the keyboard covered the Save button
            style={styles.modalContent}
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalIconBox}>
                <Ionicons name="person-outline" size={28} color={COLORS.text} />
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
                placeholderTextColor={COLORS.muted}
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
                placeholderTextColor={COLORS.muted}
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
                placeholderTextColor={COLORS.muted}
                autoCapitalize="words"
              />
            </View>

            <TouchableOpacity style={styles.modalButton} onPress={handleSaveProfile}>
              <ThemedFill />
              <Text style={styles.modalButtonText}>Save Changes</Text>
            </TouchableOpacity>
          </KeyboardAvoidingView>
          </View>
        </Modal>
      )}

      {/* Font Picker Modal */}
      {showFontPicker && (
        <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => setShowFontPicker(false)}>
          <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowFontPicker(false)} />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={[styles.modalIconBox, { backgroundColor: badge('#EC4899', '#FCE7F3', currentScheme()).bg }]}>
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

            <ScrollView key={previewsReady ? 'previews' : 'plain'} style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
              {(['sans', 'serif'] as const).map((group) => {
                const fonts = FONT_OPTIONS.filter((f) => f.group === group);
                return (
                  <View key={group}>
                    <Text style={styles.fontGroup}>{group === 'sans' ? 'MODERN' : 'CLASSIC SERIF'}</Text>
                    {fonts.map((font, index) => {
                      const active = selectedFont === font.key;
                      return (
                        <TouchableOpacity
                          key={font.key}
                          style={[styles.fontRow, index < fonts.length - 1 && { borderBottomWidth: 1, borderBottomColor: COLORS.border }]}
                          onPress={() => handleFontSelect(font.key)}
                          activeOpacity={0.7}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[
                              styles.fontLabel,
                              { fontFamily: FONT_WEIGHT_MAPS[font.key]?.[active ? '700' : '400'] || font.key },
                              active && { color: COLORS.text },
                            ]}>
                              {font.label}
                            </Text>
                            <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2, fontFamily: FONT_WEIGHT_MAPS[font.key]?.['400'] || font.key }}>
                              {font.note ?? (active ? 'Currently active' : `Balance ${formatCurrency(12500)}`)}
                            </Text>
                          </View>
                          {active && (
                            <View style={[styles.fontCheck, { backgroundColor: accent }]}>
                              <Ionicons name="checkmark" size={18} color="#fff" />
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                );
              })}
            </ScrollView>
          </View>
          </View>
        </Modal>
      )}

      {/* Currency Picker Modal */}
      {showCurrencyPicker && (
        <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => setShowCurrencyPicker(false)}>
          <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowCurrencyPicker(false)} />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconBox}>
                <Ionicons name="cash-outline" size={28} color={COLORS.text} />
              </View>
              <View style={styles.modalTitleBox}>
                <Text style={styles.modalTitle}>Currency</Text>
                <Text style={styles.modalSubtitle}>Changes the sign only; amounts are not converted</Text>
              </View>
              <TouchableOpacity onPress={() => setShowCurrencyPicker(false)} accessibilityLabel="Close">
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {CURRENCIES.map((c, index) => {
                const active = currency.code === c.code;
                return (
                  <TouchableOpacity
                    key={c.code}
                    style={[styles.fontRow, index < CURRENCIES.length - 1 && { borderBottomWidth: 1, borderBottomColor: COLORS.border }]}
                    onPress={() => {
                      setShowCurrencyPicker(false);
                      setCurrency(c.code);
                    }}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={c.name}
                  >
                    <Text style={styles.currencySign}>{c.symbol.trim()}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fontLabel, active && { fontWeight: '700' }]}>{c.name}</Text>
                      <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2 }}>{c.code}</Text>
                    </View>
                    {active && (
                      <View style={[styles.fontCheck, { backgroundColor: accent }]}>
                        <Ionicons name="checkmark" size={18} color="#fff" />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
          </View>
        </Modal>
      )}

      {/* Clear All Data Confirmation Modal */}
      {showClearConfirm && (
        <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => setShowClearConfirm(false)}>
          <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowClearConfirm(false)} />
          <View style={styles.bottomSheet}>
            {/* Warning Icon */}
            <View style={styles.bsCenter}>
              <View style={[styles.bsIconCircle, { backgroundColor: COLORS.expenseLight }]}>
                <Ionicons name="warning-outline" size={32} color={COLORS.expense} />
              </View>
              <Text style={styles.bsTitle}>Clear All Data?</Text>
              <Text style={styles.bsDescription}>
                This permanently erases your records. Your profile and settings stay. This cannot be undone.
              </Text>
            </View>

            {/* Summary of what gets deleted */}
            <View style={[styles.bsSummaryBox, { backgroundColor: COLORS.expenseLight }]}>
              <View style={styles.bsSummaryRow}>
                <Ionicons name="receipt-outline" size={18} color={COLORS.expense} />
                <Text style={styles.bsSummaryText}>{transactions.length} transaction{transactions.length !== 1 ? 's' : ''}</Text>
              </View>
              <View style={[styles.bsSummaryRow, { marginBottom: 0 }]}>
                <Ionicons name="flag-outline" size={18} color={COLORS.expense} />
                <Text style={styles.bsSummaryText}>All goals, budgets, bills and lend & borrow records</Text>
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
                {clearing ? 'Clearing…' : 'Yes, Clear My Records'}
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
        </Modal>
      )}

      {/* Import Backup Confirmation Modal */}
      {showImportConfirm && pendingBackup && (
        <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => { setShowImportConfirm(false); setPendingBackup(null); }}>
          <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => { setShowImportConfirm(false); setPendingBackup(null); }} />
          <View style={styles.bottomSheet}>
            {/* Icon */}
            <View style={styles.bsCenter}>
              <View style={[styles.bsIconCircle, { backgroundColor: COLORS.soft }]}>
                <Ionicons name="cloud-download-outline" size={30} color={COLORS.text} />
              </View>
              <Text style={styles.bsTitle}>Restore from Backup?</Text>
              <Text style={styles.bsDescription}>
                This will replace all your current data with the backup from{' '}
                <Text style={{ fontWeight: 'bold', color: COLORS.primaryLight }}>
                  {new Date(pendingBackup.exportedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </Text>
                . This action cannot be undone.
              </Text>
            </View>

            {/* Backup summary */}
            <View style={[styles.bsSummaryBox, { backgroundColor: COLORS.soft }]}>
              <View style={styles.bsSummaryRow}>
                <Ionicons name="receipt-outline" size={18} color={COLORS.text} />
                <Text style={styles.bsSummaryText}>
                  {pendingBackup.data.transactions.length} transaction{pendingBackup.data.transactions.length !== 1 ? 's' : ''}
                </Text>
              </View>
              <View style={styles.bsSummaryRow}>
                <Ionicons name="flag-outline" size={18} color={COLORS.text} />
                <Text style={styles.bsSummaryText}>
                  {pendingBackup.data.goals.length} saving goal{pendingBackup.data.goals.length !== 1 ? 's' : ''}
                </Text>
              </View>
              {((pendingBackup.data.bills?.length ?? 0) + (pendingBackup.data.budgets?.length ?? 0) + (pendingBackup.data.debts?.length ?? 0)) > 0 && (
                <View style={styles.bsSummaryRow}>
                  <Ionicons name="calendar-outline" size={18} color={COLORS.text} />
                  <Text style={styles.bsSummaryText}>
                    {[
                      [pendingBackup.data.budgets?.length ?? 0, 'budget'],
                      [pendingBackup.data.bills?.length ?? 0, 'bill'],
                      [pendingBackup.data.debts?.length ?? 0, 'lend & borrow record'],
                    ].map(([n, word]) => `${n} ${word}${n === 1 ? '' : 's'}`).join(', ')}
                  </Text>
                </View>
              )}
              <View style={[styles.bsSummaryRow, { marginBottom: 0 }]}>
                <Ionicons name="person-outline" size={18} color={COLORS.text} />
                <Text style={styles.bsSummaryText}>
                  {pendingBackup.data.preferences.userProfile?.fullName || 'Guest User'}'s profile & preferences
                </Text>
              </View>
            </View>

            {/* Warning */}
            <View style={styles.bsWarningBox}>
              <Ionicons name="alert-circle" size={18} color={COLORS.warn} style={{ marginTop: 1 }} />
              <Text style={styles.bsWarningText}>
                Your current transactions, goals, and preferences will be permanently replaced.
              </Text>
            </View>

            {/* Action Buttons */}
            <TouchableOpacity
              style={[styles.bsPrimaryBtn, { backgroundColor: accent, overflow: 'hidden' }]}
              activeOpacity={0.8}
              onPress={handleConfirmImport}
              disabled={importing}
            >
              <ThemedFill />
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
        </Modal>
      )}

      {/* Toast */}
      {toastMessage && (
        <View style={styles.toastContainer}>
          <Ionicons name="information-circle" size={22} color="#FFFFFF" />
          <Text style={styles.toastText}>
            {toastMessage}
          </Text>
        </View>
      )}
    </View>
  );
}


const CARD = themed(() => ({
  backgroundColor: COLORS.card,
  borderRadius: 24,
  borderWidth: 1,
  borderColor: COLORS.border,
} as const));

const styles = themed(() => StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scrollView: { flex: 1 },
  page: { paddingHorizontal: 20 },
  statusCover: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: COLORS.background },

  // ── Top bar & identity ──
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pageTitle: { fontSize: 28, fontWeight: '700', color: COLORS.text, letterSpacing: -0.5 },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identity: { alignItems: 'center', marginTop: 20, marginBottom: 22 },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarButton: { marginBottom: 14 },
  cameraBadge: { position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  avatarText: { color: COLORS.white, fontSize: 28, fontWeight: '700', letterSpacing: 0.5 },
  profileName: { fontSize: 22, fontWeight: '700', color: COLORS.text, letterSpacing: -0.3 },
  profileSubtitle: { fontSize: 14, color: COLORS.textSecondary, marginTop: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.soft,
  },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },

  // ── Balance card ──
  balanceCard: { backgroundColor: SURFACE.ink, borderRadius: 28, padding: 22, overflow: 'hidden' },
  balanceTop: { alignItems: 'center', justifyContent: 'center' },
  eyeBtn: { position: 'absolute', right: 0 },
  balanceLabel: { fontSize: 13.5, color: 'rgba(255,255,255,0.82)', fontWeight: '500' },
  balanceValue: { fontSize: 34, fontWeight: '800', color: COLORS.white, marginTop: 6, marginBottom: 18, letterSpacing: -0.8, textAlign: 'center' },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: SURFACE.lineOnDark,
  },
  statColumn: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statValue: { fontSize: 15, fontWeight: '700', color: COLORS.white, marginBottom: 3 },
  statLabel: { fontSize: 11.5, color: 'rgba(255,255,255,0.82)' },
  statDivider: { width: 1, height: 26, backgroundColor: SURFACE.lineOnDark },

  // ── Quick actions & tiles ──
  quickRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22, paddingHorizontal: 4 },
  quickItem: { alignItems: 'center', width: 72 },
  quickIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickLabel: { fontSize: 12.5, fontWeight: '600', color: COLORS.text },
  tileRow: { flexDirection: 'row', gap: 12, marginTop: 22 },
  tile: { ...CARD, flex: 1, padding: 16, minHeight: 124 },
  tileTitle: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  tileValue: { fontSize: 21, fontWeight: '800', color: COLORS.text, marginTop: 10, letterSpacing: -0.3 },
  tileSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  tileArt: { position: 'absolute', right: 14, top: 14 },
  flowBar: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 14, backgroundColor: COLORS.soft },
  flowFill: { height: '100%', borderRadius: 3, backgroundColor: COLORS.primary },

  // ── Settings list ──
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 26,
    marginBottom: 8,
    paddingHorizontal: 6,
  },
  cardGroup: { ...CARD, paddingHorizontal: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    minHeight: 58,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  rowLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', marginRight: 8 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.soft,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  rowLabel: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  rowSub: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
  rowRight: { flexDirection: 'row', alignItems: 'center' },
  rightValueBox: { flexDirection: 'row', alignItems: 'center' },
  rightValueText: { fontSize: 14, color: COLORS.textSecondary, marginRight: 4 },
  footerText: {
    textAlign: 'center',
    fontSize: 12.5,
    color: COLORS.muted,
    marginTop: 28,
    marginBottom: 8,
  },
  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.warnBg,
    borderWidth: 1,
    borderColor: COLORS.warnBorder,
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
    color: COLORS.warnText,
    lineHeight: 19,
  },
  permissionBannerLink: {
    fontWeight: '700',
    color: COLORS.warn,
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
    backgroundColor: COLORS.soft,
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
    marginBottom: 8,
  },
  notesScroll: { maxHeight: 440, marginBottom: 16 },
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
    overflow: 'hidden',
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
    borderRadius: 16,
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
    backgroundColor: COLORS.background,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  currencySign: { width: 52, fontSize: 18, fontWeight: '700', color: COLORS.text },
  fontGroup: { fontSize: 11, fontWeight: '700', color: COLORS.muted, letterSpacing: 1, marginTop: 12, marginBottom: 2 },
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
    backgroundColor: COLORS.card,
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
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  bsDescription: {
    fontSize: 14,
    color: COLORS.textSecondary,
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
    color: COLORS.primaryLight,
    marginLeft: 12,
  },
  bsWarningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.warnBg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: COLORS.warnBorder,
  },
  bsWarningText: {
    fontSize: 12,
    color: COLORS.warnText,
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
    backgroundColor: COLORS.soft,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  bsSecondaryBtnText: {
    textAlign: 'center',
    color: COLORS.primaryLight,
    fontWeight: 'bold',
    fontSize: 16,
  },
  toastContainer: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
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
}));
