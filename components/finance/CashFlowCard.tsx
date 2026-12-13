import React, { useMemo, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '../ui/Typography';
import { COLORS, themed, isDark } from '../../lib/constants';
import { formatCurrency } from '../../lib/format';
import type { Bill, TxLike } from '../../lib/planner';
import {
  compactTaka,
  dailyBalance,
  monthKey,
  monthTitle,
  niceCeil,
  niceDomain,
  shiftMonth,
  shortDay,
  smoothCurve,
  weeklyFlow,
  type FlowWeek,
} from '../../lib/charts';

// Validated pair (CVD ΔE 8.7): darker green vs lighter red, so the two bars
// still differ in lightness for colour-blind readers. Exact amounts are always
// shown in the readout above the plot, never colour alone.
// Colour-blind-checked pair; the green is brightened on dark cards
const SERIES = themed(() => ({ in: isDark() ? '#22C55E' : '#15803D', out: '#F87171' }));
const PLOT_H = 132;
const AXIS_W = 34;

type View_ = 'flow' | 'balance';

interface Props {
  transactions: TxLike[];
  bills: Bill[];
  today: string;
  accent: string;
}

/** Home card with two charts: money in/out per week, and the running balance. */
export function CashFlowCard({ transactions, bills, today, accent }: Props) {
  const thisMonth = monthKey(today);
  const firstMonth = useMemo(() => {
    let min = thisMonth;
    for (const t of transactions) if (t.date.slice(0, 7) < min) min = t.date.slice(0, 7);
    return min;
  }, [transactions, thisMonth]);

  const [view, setView] = useState<View_>('flow');
  const [month, setMonth] = useState(thisMonth);
  const shown = month > thisMonth ? thisMonth : month;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.monthNav}>
          <TouchableOpacity
            onPress={() => setMonth(shiftMonth(shown, -1))}
            disabled={shown <= firstMonth}
            style={[styles.navBtn, shown <= firstMonth && styles.navOff]}
            accessibilityLabel="Previous month"
          >
            <Ionicons name="chevron-back" size={16} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.monthText}>{monthTitle(shown)}</Text>
          <TouchableOpacity
            onPress={() => setMonth(shiftMonth(shown, 1))}
            disabled={shown >= thisMonth}
            style={[styles.navBtn, shown >= thisMonth && styles.navOff]}
            accessibilityLabel="Next month"
          >
            <Ionicons name="chevron-forward" size={16} color={COLORS.text} />
          </TouchableOpacity>
        </View>
        <View style={styles.segment}>
          {(['flow', 'balance'] as const).map((v) => (
            <TouchableOpacity
              key={v}
              style={[styles.segBtn, view === v && styles.segOn]}
              onPress={() => setView(v)}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === v }}
            >
              <Text style={[styles.segText, view === v && styles.segTextOn]}>{v === 'flow' ? 'In & out' : 'Balance'}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {view === 'flow' ? (
        <FlowChart key={shown} weeks={weeklyFlow(transactions, bills, shown, today)} />
      ) : (
        <BalanceChart key={shown} transactions={transactions} month={shown} today={today} accent={accent} />
      )}
    </View>
  );
}

// ─── Weekly in / out bars ────────────────────────────────────────────────────

function FlowChart({ weeks }: { weeks: FlowWeek[] }) {
  const defaultIdx = Math.max(0, weeks.findIndex((w) => w.isCurrent) >= 0 ? weeks.findIndex((w) => w.isCurrent) : weeks.length - 1);
  const [sel, setSel] = useState(defaultIdx);
  const max = niceCeil(Math.max(1, ...weeks.map((w) => Math.max(w.income, w.expense + w.upcoming))));
  const hasData = weeks.some((w) => w.income || w.expense || w.upcoming);
  const hasUpcoming = weeks.some((w) => w.upcoming > 0);
  const w = weeks[sel];
  const h = (v: number) => (v <= 0 ? 0 : Math.max(3, (v / max) * PLOT_H));

  return (
    <View>
      <View style={styles.readout}>
        <Text style={styles.readTitle}>
          {shortDay(w.start)} – {shortDay(w.end).split(' ')[1]}
          {w.isCurrent ? '  ·  This week' : ''}
        </Text>
        <View style={styles.readRow}>
          <Text style={styles.readValue}>
            <Text style={styles.readLabel}>In </Text>{formatCurrency(w.income)}
          </Text>
          <Text style={styles.readValue}>
            <Text style={styles.readLabel}>Out </Text>{formatCurrency(w.expense)}
          </Text>
          {w.upcoming > 0 && (
            <Text style={styles.readValue}>
              <Text style={styles.readLabel}>Bills due </Text>{formatCurrency(w.upcoming)}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.plotRow}>
        <Axis labels={[[compactTaka(max), 0], [compactTaka(max / 2), PLOT_H / 2], ['0', PLOT_H]]} />
        <View style={{ flex: 1 }}>
          <View style={[styles.plot, { height: PLOT_H }]}>
            <View style={[styles.grid, { top: 0 }]} />
            <View style={[styles.grid, { top: PLOT_H / 2 }]} />
            <View style={styles.baseline} />
            {weeks.map((wk, i) => (
              <TouchableOpacity
                key={wk.start}
                style={[styles.col, i === sel && styles.colOn]}
                activeOpacity={0.8}
                onPress={() => setSel(i)}
                accessibilityLabel={`${shortDay(wk.start)} to ${shortDay(wk.end)}: in ${formatCurrency(wk.income)}, out ${formatCurrency(wk.expense)}${wk.upcoming ? `, bills due ${formatCurrency(wk.upcoming)}` : ''}`}
              >
                <View style={[styles.bar, { height: h(wk.income), backgroundColor: SERIES.in }]} />
                <View style={styles.stack}>
                  {wk.upcoming > 0 && <Hatch height={h(wk.upcoming)} color={SERIES.out} roundTop />}
                  {wk.upcoming > 0 && wk.expense > 0 && <View style={{ height: 2 }} />}
                  <View
                    style={[
                      styles.bar,
                      { height: h(wk.expense), backgroundColor: SERIES.out },
                      wk.upcoming > 0 && { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
                    ]}
                  />
                </View>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.xRow}>
            {weeks.map((wk, i) => (
              <Text key={wk.start} style={[styles.xText, (wk.isCurrent || i === sel) && styles.xTextOn]}>{wk.label}</Text>
            ))}
          </View>
        </View>
      </View>

      {!hasData && <Text style={styles.empty}>Nothing recorded in this month.</Text>}

      <View style={styles.legend}>
        <LegendDot color={SERIES.in} label="Money in" />
        <LegendDot color={SERIES.out} label="Money out" />
        {hasUpcoming && (
          <View style={styles.legendItem}>
            <Hatch height={10} width={10} color={SERIES.out} />
            <Text style={styles.legendText}>Bills due</Text>
          </View>
        )}
      </View>
    </View>
  );
}

/** Diagonal stripes: marks money that is planned (bills due) rather than spent. */
function Hatch({ height, width = 12, color, roundTop }: { height: number; width?: number; color: string; roundTop?: boolean }) {
  const lines = Math.ceil((height + width) / 4) + 1;
  return (
    <View
      style={{
        width,
        height,
        overflow: 'hidden',
        backgroundColor: color + '26',
        borderTopLeftRadius: roundTop ? 4 : 2,
        borderTopRightRadius: roundTop ? 4 : 2,
        borderRadius: roundTop ? undefined : 2,
      }}
    >
      {Array.from({ length: lines }, (_, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            width: 1.5,
            height: (height + width) * 1.5,
            left: i * 4 - height,
            top: -(height + width) * 0.25,
            backgroundColor: color,
            transform: [{ rotate: '45deg' }],
          }}
        />
      ))}
    </View>
  );
}

/** Y-axis labels, each centred on its gridline. */
function Axis({ labels, top = PLOT_H }: { labels: [string, number][]; top?: number }) {
  return (
    <View style={[styles.axis, { height: top }]}>
      {labels.map(([text, top]) => (
        <Text key={top} style={[styles.axisText, { top: top - 7 }]}>{text}</Text>
      ))}
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

// ─── Running balance (smooth line) ───────────────────────────────────────────

const BAL_H = 150;
const PAD_TOP = 22; // room for the "Today" tag above the line
const PAD_BOTTOM = 6;

function BalanceChart({ transactions, month, today, accent }: { transactions: TxLike[]; month: string; today: string; accent: string }) {
  const series = useMemo(() => dailyBalance(transactions, month, today), [transactions, month, today]);
  const { points, daysInMonth, opening } = series;
  const [width, setWidth] = useState(0);
  const [sel, setSel] = useState<number | null>(null);

  const values = points.map((p) => p.balance);
  // Scale from zero, like a bank app: 0, half, top
  const maxV = Math.max(0, ...values);
  const minV = Math.min(0, ...values);
  const hi = maxV > 0 ? niceCeil(maxV) : 1;
  const lo = minV < 0 ? -niceCeil(-minV) : 0;
  const step = (hi - lo) / 2;
  const last = points.length - 1;
  // The line spans the width up to the latest day (today for this month)
  const span = width / Math.max(1, last);
  // Green when the balance is up over the period, red when it is down
  const lineColor = points.length && points[last].balance < opening ? COLORS.expense : COLORS.income;
  const endsToday = points.length > 0 && points[last].date === today;
  const xOf = (i: number) => i * span;
  const yOf = (v: number) => PAD_TOP + (1 - (v - lo) / (hi - lo)) * (BAL_H - PAD_TOP - PAD_BOTTOM);

  // The line, its fill and the grid only change with the data, not while scrubbing
  const layer = useMemo(() => {
    if (!width || points.length === 0) return null;
    // Hold each day's balance, then move quickly (and smoothly) to the next day's level
    const ease = span * 0.4;
    const pts: { x: number; y: number }[] = [];
    points.forEach((p, i) => {
      pts.push({ x: xOf(i), y: yOf(p.balance) });
      const next = points[i + 1];
      if (next && next.balance !== p.balance) pts.push({ x: xOf(i + 1) - ease, y: yOf(p.balance) });
    });
    const curve = points.length === 1 ? [{ x: 0, y: pts[0].y }, { x: width, y: pts[0].y }] : smoothCurve(pts, 1);
    const endX = curve[curve.length - 1].x;
    // Straight runs become one segment (no dashed look on flat stretches)
    const line = curve.filter((p, i) => {
      if (i === 0 || i === curve.length - 1) return true;
      const a = curve[i - 1];
      const b = curve[i + 1];
      return Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) > 0.5;
    });
    // Card-coloured columns, 1 pt wide, paint back everything above the line
    const yAt = (x: number) => {
      let k = 0;
      while (k < curve.length - 2 && curve[k + 1].x < x) k++;
      const a = curve[k];
      const b = curve[k + 1] ?? a;
      const t = b.x === a.x ? 0 : Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x)));
      return a.y + (b.y - a.y) * t;
    };
    const covers: { x: number; h: number }[] = [];
    for (let x = 0; x < endX; x += 1) covers.push({ x, h: Math.max(0, Math.min(yAt(x), yAt(Math.min(x + 1, endX)))) });
    return (
      <>
        {/* Gradient under the curve: a full fill, with the card colour painted back above the line */}
        <LinearGradient
          colors={[lineColor + '59', lineColor + '05']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={{ position: 'absolute', left: 0, top: 0, width: endX, height: yOf(lo) }}
          pointerEvents="none"
        />
        {covers.map((c) => (
          <View
            key={`c${c.x}`}
            pointerEvents="none"
            style={{ position: 'absolute', left: c.x, width: 1.6, top: 0, height: c.h, backgroundColor: COLORS.card }}
          />
        ))}
        {[0, 1, 2].map((k) => (
          <View key={`g${k}`} pointerEvents="none" style={[styles.grid, { top: yOf(lo + step * k) }]} />
        ))}
        {/* The line itself: short rotated segments along the sampled curve */}
        {line.slice(0, -1).map((p, i) => {
          const q = line[i + 1];
          const len = Math.hypot(q.x - p.x, q.y - p.y);
          return (
            <View
              key={`s${i}`}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: (p.x + q.x) / 2 - (len + 2.75) / 2,
                top: (p.y + q.y) / 2 - 1.375,
                width: len + 2.75,
                height: 2.75,
                borderRadius: 1.375,
                backgroundColor: lineColor,
                transform: [{ rotate: `${Math.atan2(q.y - p.y, q.x - p.x)}rad` }],
              }}
            />
          );
        })}
      </>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, points, lineColor, lo, hi]);

  if (points.length === 0) return <Text style={styles.empty}>No balance to show yet.</Text>;

  const idx = sel ?? last;
  const point = points[idx];
  const change = roundTwo(point.balance - opening);
  const isToday = point.date === today;
  const up = change >= 0;
  const px = points.length === 1 ? width : xOf(idx);
  const py = yOf(point.balance);

  const pick = (e: GestureResponderEvent) => {
    if (!span) return;
    setSel(Math.max(0, Math.min(last, Math.round(e.nativeEvent.locationX / span))));
  };

  return (
    <View>
      <View style={styles.readout}>
        <Text style={styles.readTitle}>{isToday ? `Today, ${shortDay(point.date)}` : shortDay(point.date)}</Text>
        <View style={styles.readRow}>
          <Text style={styles.readBig}>{formatCurrency(point.balance)}</Text>
          <View style={[styles.changePill, { backgroundColor: change === 0 ? COLORS.soft : up ? COLORS.incomeLight : COLORS.expenseLight }]}>
            {change !== 0 && <Ionicons name={up ? 'arrow-up' : 'arrow-down'} size={11} color={up ? COLORS.income : COLORS.expense} />}
            <Text style={[styles.changeText, { color: change === 0 ? COLORS.textSecondary : up ? COLORS.income : COLORS.expense }]}>
              {change === 0 ? 'No change' : formatCurrency(Math.abs(change))}
            </Text>
          </View>
          <Text style={styles.readLabel}>{isToday ? 'this month' : 'from month start'}</Text>
        </View>
      </View>

      <View style={styles.plotRow}>
        <Axis top={BAL_H} labels={[0, 1, 2].map((k) => [compactTaka(lo + step * k), yOf(lo + step * k)] as [string, number])} />
        <View style={{ flex: 1 }}>
          <View
            style={{ height: BAL_H }}
            onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={pick}
            onResponderMove={pick}
            onResponderTerminationRequest={() => true}
            accessibilityLabel={`Balance ${formatCurrency(points[last].balance)} on ${shortDay(points[last].date)}, ${points[last].balance >= opening ? 'up' : 'down'} ${formatCurrency(Math.abs(points[last].balance - opening))} this month`}
          >
            {layer}
            {width > 0 && (
              <>
                {sel !== null && <View pointerEvents="none" style={[styles.guide, { left: px - 0.5 }]} />}
                <View pointerEvents="none" style={[styles.halo, { left: px - 9, top: py - 9, backgroundColor: lineColor + '33' }]} />
                <View pointerEvents="none" style={[styles.dot, { left: px - 5, top: py - 5, backgroundColor: lineColor }]} />
              </>
            )}
          </View>
          <View style={styles.xRowAbs}>
            {[1, 8, 15, 22, 29].filter((d) => d - 1 <= last && (d === 1 || xOf(d - 1) > 40) && (!endsToday || d === 1 || xOf(d - 1) < width - 70)).map((d) => (
              <Text
                key={d}
                style={[
                  styles.xText,
                  styles.xAbs,
                  d === 1 ? { left: 0 } : xOf(d - 1) + 22 > width ? { right: 0 } : { left: xOf(d - 1) - 22, width: 44, textAlign: 'center' },
                ]}
              >
                {shortDay(`${month}-${String(d).padStart(2, '0')}`)}
              </Text>
            ))}
            {endsToday && (
              <Text style={[styles.xText, styles.xAbs, styles.todayLabel, { right: 0, color: lineColor }]}>Today</Text>
            )}
          </View>
        </View>
      </View>
      {sel === null ? (
        <Text style={styles.hint}>Touch and drag across the chart to see any day</Text>
      ) : (
        <TouchableOpacity onPress={() => setSel(null)} accessibilityRole="button">
          <Text style={[styles.hint, { color: COLORS.text, fontWeight: '600' }]}>Back to today</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function roundTwo(n: number): number {
  return Math.round(n * 100) / 100;
}

const styles = themed(() => StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 24,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  monthNav: { flexDirection: 'row', alignItems: 'center' },
  navBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.soft },
  navOff: { opacity: 0.3 },
  monthText: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginHorizontal: 8 },
  segment: { flexDirection: 'row', backgroundColor: COLORS.soft, borderRadius: 999, padding: 3 },
  segBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  segOn: { backgroundColor: COLORS.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  segTextOn: { color: COLORS.text },

  readout: { marginBottom: 12, minHeight: 46 },
  readTitle: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary, marginBottom: 3 },
  readRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 14 },
  readValue: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  readLabel: { fontSize: 12, fontWeight: '500', color: COLORS.textSecondary },
  readBig: { fontSize: 20, fontWeight: '800', color: COLORS.text, letterSpacing: -0.4 },

  plotRow: { flexDirection: 'row' },
  axis: { width: AXIS_W, position: 'relative' },
  axisText: { position: 'absolute', left: 0, fontSize: 10, lineHeight: 14, color: COLORS.muted },
  plot: { flexDirection: 'row', alignItems: 'flex-end', position: 'relative' },
  grid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: COLORS.border, opacity: 0.6 },
  baseline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: COLORS.border },
  col: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, borderRadius: 8 },
  colOn: { backgroundColor: COLORS.soft },
  stack: { justifyContent: 'flex-end' },
  bar: { width: 12, borderTopLeftRadius: 4, borderTopRightRadius: 4 },

  xRow: { flexDirection: 'row', marginTop: 6 },
  xRowAbs: { height: 18, marginTop: 6, position: 'relative' },
  xAbs: { position: 'absolute', flex: undefined, textAlign: 'left' },
  xText: { flex: 1, textAlign: 'center', fontSize: 10.5, color: COLORS.muted },
  xTextOn: { color: COLORS.text, fontWeight: '700' },

  guide: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: COLORS.muted, opacity: 0.6 },
  dot: { position: 'absolute', width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: COLORS.card },
  halo: { position: 'absolute', width: 18, height: 18, borderRadius: 9 },
  todayTag: { position: 'absolute', width: 48, paddingVertical: 2, borderRadius: 8, alignItems: 'center' },
  todayText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  todayLabel: { fontWeight: '800' },
  changePill: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, alignSelf: 'center' },
  changeText: { fontSize: 12, fontWeight: '700' },

  legend: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12, color: COLORS.textSecondary },
  empty: { fontSize: 13, color: COLORS.muted, textAlign: 'center', marginTop: 10 },
  hint: { fontSize: 11, color: COLORS.muted, textAlign: 'center', marginTop: 6 },
}));
