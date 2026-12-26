import React, { useState } from 'react';
import { View, Pressable, StyleSheet, Alert, Platform } from 'react-native';
import { Text } from './Typography';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { COLORS, themed } from '../../lib/constants';
import { useFinance } from '../../contexts/FinanceContext';
import { useUser } from '../../contexts/UserContext';
import { useTheme } from '../../contexts/ThemeContext';
import { AppModal } from './Modal';
import { ThemedFill } from './ThemedFill';
import { TransactionForm } from '../finance/TransactionForm';
import { AvatarContent } from '../profile/Avatar';

type IconName = keyof typeof Ionicons.glyphMap;

/** Filled icon when the tab is active, outline otherwise. Profile shows an avatar. */
const TAB_META: Record<string, { label: string; icon?: [IconName, IconName] }> = {
  dashboard: { label: 'Home', icon: ['home', 'home-outline'] },
  transactions: { label: 'Activity', icon: ['receipt', 'receipt-outline'] },
  goals: { label: 'Goals', icon: ['flag', 'flag-outline'] },
  settings: { label: 'Profile' },
};

/** How far the centre button rises above the bar. */
const RAISE = 26;

/**
 * Full-width navigation bar in the theme colour, with a raised round button in the
 * middle that adds a transaction from any tab.
 */
export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { addTransaction } = useFinance();
  const { profile } = useUser();
  const { accent } = useTheme();
  const [showAdd, setShowAdd] = useState(false);

  const handleAdd = async (data: { type: 'income' | 'expense'; amount: number; category: string; note: string; date: string }) => {
    try {
      await addTransaction(data);
      setShowAdd(false);
    } catch (err) {
      console.error('Save transaction failed:', err);
      Alert.alert('Not saved', 'Could not save the transaction. Please try again.');
    }
  };

  const initial = (profile?.fullName || 'G').charAt(0).toUpperCase();
  const middle = Math.ceil(state.routes.length / 2); // + sits between Activity and Goals

  const tabs = state.routes.flatMap((route, index) => {
    const meta = TAB_META[route.name];
    if (!meta) return [];
    const focused = state.index === index;

    const onPress = () => {
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
    };

    const tab = (
      <Pressable
        key={route.key}
        onPress={onPress}
        onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
        style={styles.tab}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={meta.label}
      >
        {meta.icon ? (
          <Ionicons name={meta.icon[focused ? 0 : 1]} size={24} color={accent} />
        ) : (
          <View style={[styles.avatarRing, focused && { borderColor: accent }]}>
            <View style={styles.avatar}>
              <ThemedFill />
              <AvatarContent initials={initial} textStyle={styles.avatarText} />
            </View>
          </View>
        )}
        <Text style={[styles.label, { color: accent }, focused && styles.labelActive]} numberOfLines={1}>
          {meta.label}
        </Text>
      </Pressable>
    );

    // Leave a gap in the row for the raised button, with its caption underneath
    const gap = (
      <View key="gap" style={styles.tab} pointerEvents="none">
        <View style={{ height: 26 }} />
        <Text style={[styles.label, { color: accent }]}>Add</Text>
      </View>
    );
    return index === middle - 1 ? [tab, gap] : [tab];
  });

  return (
    // The strip above the bar is see-through, so content scrolls behind the raised button
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
        {tabs}
      </View>

      <View style={styles.fabAnchor} pointerEvents="box-none">
        <View style={styles.fabRing}>
          <Pressable
            onPress={() => setShowAdd(true)}
            style={({ pressed }) => [styles.fab, { backgroundColor: accent }, pressed && { transform: [{ scale: 0.94 }] }]}
            accessibilityRole="button"
            accessibilityLabel="Add transaction"
          >
            <ThemedFill />
            <Ionicons name="add" size={30} color={COLORS.white} />
          </Pressable>
        </View>
      </View>

      <AppModal visible={showAdd} onClose={() => setShowAdd(false)} title="Add Transaction">
        {showAdd && <TransactionForm onSubmit={handleAdd} />}
      </AppModal>
    </View>
  );
}

const shadow = Platform.select({
  ios: { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: -2 } },
  default: { elevation: 14 },
});

const styles = themed(() => StyleSheet.create({
  wrap: { marginTop: -RAISE, paddingTop: RAISE },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    ...shadow,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  label: { fontSize: 11.5, fontWeight: '500' },
  labelActive: { fontWeight: '800' },
  avatarRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: { width: 20, height: 20, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 10, fontWeight: '700', color: COLORS.white },
  fabAnchor: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', elevation: 6 },
  fabRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
    elevation: 6,
  },
  fab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
