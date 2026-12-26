import React, { useMemo, useRef, useState } from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '../ui/Typography';
import { COLORS, themed, isDark } from '../../lib/constants';
import { formatCurrency } from '../../lib/format';
import { addDays, type Bill, type TxLike } from '../../lib/planner';
import {
  compactTaka,
  dailyBalance,
  dailyFlow,
  monthlyFlow,
  monthKey,
  monthTitle,
  niceCeil,
  niceDomain,
  shiftMonth,
  shortDay,
  smoothCurve,
  weeklyFlow,
  type FlowDay,
  type FlowMonth,
  type FlowWeek,
} from '../../lib/charts';

// Validated pair (CVD ΔE 8.7): darker green vs lighter red, so the two bars
// still differ in lightness for colour-blind readers. Exact amounts are always
// shown in the readout above the plot, never colour alone.
// Colour-blind-checked pair; the green is brightened on dark cards
const SERIES = themed(() => ({ in: isDark() ? '#22C55E' : '#15803D', out: '#F87171' }));
const PLOT_H = 132;
const AXIS_W = 34;
const DAY_W = 34;

type View_ = 'flow' | 'balance';

interface Props {
  transactions: TxLike[];
  bills: Bill[];
  today: string;
  accent: string;
}

/** Home card with two charts: money in/out per week, day or month, and the running balance. */
export function CashFlowCard({ transactions, bills, today, accent }: Props) {
  const thisMonth = monthKey(today);
  const firstMonth = useMemo(() => {
    let min = thisMonth;
    for (const t of transactions) if (t.date.slice(0, 7) < min) min = t.date.slice(0, 7);
    return min;
  }, [transactions, thisMonth]);

  const [view, setView] = useState<View_>('flow');
  const [month, setMonth] = useState(thisMonth);
  const [period, setPeriod] = useState<'week' | 'day' | 'month'>('week');
  const shown = month > thisMonth ? thisMonth : month;

  // The monthly chart shows a whole year, so the arrows then move by year
  const byYear = view === 'flow' && period === 'month';
  const year = Number(shown.slice(0, 4));
  const atStart = byYear ? shown.slice(0, 4) <= firstMonth.slice(0, 4) : shown <= firstMonth;
  const atEnd = byYear ? shown.slice(0, 4) >= thisMonth.slice(0, 4) : shown >= thisMonth;
  const step = (delta: number) => {
    const next = shiftMonth(shown, byYear ? delta * 12 : delta);
    setMonth(next < firstMonth ? firstMonth : next);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.monthNav}>
          <TouchableOpacity
            onPress={() => step(-1)}
            disabled={atStart}
            style={[styles.navBtn, atStart && styles.navOff]}
            accessibilityLabel={byYear ? 'Previous year' : 'Previous month'}
          >
            <Ionicons name="chevron-back" size={16} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.monthText}>{byYear ? year : monthTitle(shown)}</Text>
          <TouchableOpacity
            onPress={() => step(1)}
            disabled={atEnd}
            style={[styles.navBtn, atEnd && styles.navOff]}
            accessibilityLabel={byYear ? 'Next year' : 'Next month'}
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

      {view === 'flow' && (
        <View style={[styles.segment, styles.periodRow]}>
          {(['week', 'day', 'month'] as const).map((p) => (
            <TouchableOpacity
              key={p}
              style={[styles.segBtn, styles.periodBtn, period === p && styles.segOn]}
              onPress={() => setPeriod(p)}
              accessibilityRole="tab"
              accessibilityState={{ selected: period === p }}
            >
              <Text style={[styles.segText, period === p && styles.segTextOn]}>{p === 'week' ? 'Weekly' : p === 'day' ? 'Daily' : 'Monthly'}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {view === 'flow' ? (
        period === 'week' ? (
          <FlowChart key={shown} bars={weeklyFlow(transactions, bills, shown, today).map(weekBar)} />
        ) : period === 'month' ? (
          <FlowChart key={year} bars={monthlyFlow(transactions, bills, year, today).map(monthBar)} narrow />
        ) : (
          <DailyChart key={shown} days={dailyFlow(transactions, bills, shown, today)} />
        )
      ) : (
        <BalanceChart key={shown} transactions={transactions} month={shown} today={today} accent={accent} />
      )}
    </View>
  );
}

// ─── Weekly and monthly in / out bars ────────────────────────────────────────

interface FlowBar {
  key: string;
  label: string; // under the bar
  title: string; // above the chart when selected
  name: string; // for screen readers
  income: number;
  expense: number;
  upcoming: number;
  isCurrent: boolean;
  /** Spending of the period before, when it should be compared. */
  compare?: { prevExpense: number; other: string };
}

const weekBar = (w: FlowWeek): FlowBar => ({
  ...w,
  key: w.start,
  title: `${shortDay(w.start)} – ${shortDay(w.end).split(' ')[1]}${w.isCurrent ? '  ·  This week' : ''}`,
  name: `${shortDay(w.start)} to ${shortDay(w.end)}`,
});

const monthBar = (m: FlowMonth): FlowBar => ({
  ...m,
  label: monthTitle(m.key).slice(0, 3),
  title: `${monthTitle(m.key)}${m.isCurrent ? '  ·  So far' : ''}`,
  name: monthTitle(m.key),
  compare: m.isFuture
    ? undefined
    : { prevExpense: m.prevExpense, other: m.isCurrent ? 'last month' : monthTitle(shiftMonth(m.key, -1)).split(' ')[0] },
});

function FlowChart({ bars, narrow }: { bars: FlowBar[]; narrow?: boolean }) {
  // The current period, else the last one with anything in it
  let startIdx = bars.findIndex((b) => b.isCurrent);
  if (startIdx < 0) {
    startIdx = bars.length - 1;
    while (startIdx > 0 && !bars[startIdx].income && !bars[startIdx].expense) startIdx--;
  }
  const [sel, setSel] = useState(startIdx);
  const max = niceCeil(Math.max(1, ...bars.map((b) => Math.max(b.income, b.expense + b.upcoming))));
  const hasData = bars.some((b) => b.income || b.expense || b.upcoming);
  const hasUpcoming = bars.some((b) => b.upcoming > 0);
  const w = bars[sel];
  const h = (v: number) => (v <= 0 ? 0 : Math.max(3, (v / max) * PLOT_H));
  const barW = narrow ? 8 : 12;

  return (
    <View>
      <View style={styles.readout}>
        <Text style={styles.readTitle}>{w.title}</Text>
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
        {w.compare && <SpendComparison expense={w.expense} {...w.compare} />}
      </View>

      <View style={styles.plotRow}>
        <Axis labels={[[compactTaka(max), 0], [compactTaka(max / 2), PLOT_H / 2], ['0', PLOT_H]]} />
        <View style={{ flex: 1 }}>
          <View style={[styles.plot, { height: PLOT_H }]}>
            <View style={[styles.grid, { top: 0 }]} />
            <View style={[styles.grid, { top: PLOT_H / 2 }]} />
            <View style={styles.baseline} />
            {bars.map((wk, i) => (
              <TouchableOpacity
                key={wk.key}
                style={[styles.col, i === sel && styles.colOn, narrow && { gap: 1 }]}
                activeOpacity={0.8}
                onPress={() => setSel(i)}
                accessibilityLabel={`${wk.name}: in ${formatCurrency(wk.income)}, out ${formatCurrency(wk.expense)}${wk.upcoming ? `, bills due ${formatCurrency(wk.upcoming)}` : ''}`}
              >
                <View style={[styles.bar, { width: barW, height: h(wk.income), backgroundColor: SERIES.in }]} />
                <View style={styles.stack}>
                  {wk.upcoming > 0 && <Hatch height={h(wk.upcoming)} width={barW} color={SERIES.out} roundTop />}
                  {wk.upcoming > 0 && wk.expense > 0 && <View style={{ height: 2 }} />}
                  <View
                    style={[
                      styles.bar,
                      { width: barW, height: h(wk.expense), backgroundColor: SERIES.out },
                      wk.upcoming > 0 && { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
                    ]}
                  />
                </View>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.xRow}>
            {bars.map((wk, i) => (
              <Text key={wk.key} numberOfLines={1} style={[styles.xText, narrow && { fontSize: 9 }, (wk.isCurrent || i === sel) && styles.xTextOn]}>{wk.label}</Text>
            ))}
          </View>
        </View>
      </View>

      {!hasData && <Text style={styles.empty}>Nothing recorded in this {narrow ? 'year' : 'month'}.</Text>}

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

// ─── Daily in / out bars, compared with the day before ──────────────────────

function DailyChart({ days }: { days: FlowDay[] }) {
  // Today if this is the current month, else the last day that has anything
  const todayIdx = days.findIndex((d) => d.isToday);
  let lastActive = days.length - 1;
  while (lastActive > 0 && !days[lastActive].income && !days[lastActive].expense) lastActive--;
  const startIdx = todayIdx >= 0 ? todayIdx : lastActive || days.length - 1;
  const [sel, setSel] = useState(startIdx);
  const scroller = useRef<ScrollView>(null);
  const scrolled = useRef(false);
  const viewW = useRef(0);

  const max = niceCeil(Math.max(1, ...days.map((d) => Math.max(d.income, d.expense + d.upcoming))));
  const hasData = days.some((d) => d.income || d.expense || d.upcoming);
  const hasUpcoming = days.some((d) => d.upcoming > 0);
  const d = days[sel];
  const h = (v: number) => (v <= 0 ? 0 : Math.max(3, (v / max) * PLOT_H));

  // Open with the chosen day near the right edge, two days of what follows beside it
  const showStart = () => {
    if (scrolled.current || !viewW.current) return;
    scrolled.current = true;
    scroller.current?.scrollTo({ x: Math.max(0, (startIdx + 3) * DAY_W - viewW.current), animated: false });
  };

  return (
    <View>
      <View style={styles.readout}>
        <Text style={styles.readTitle}>
          {shortDay(d.date)}
          {d.isToday ? '  ·  Today' : ''}
        </Text>
        <View style={styles.readRow}>
          <Text style={styles.readValue}>
            <Text style={styles.readLabel}>In </Text>{formatCurrency(d.income)}
          </Text>
          <Text style={styles.readValue}>
            <Text style={styles.readLabel}>Out </Text>{formatCurrency(d.expense)}
          </Text>
          {d.upcoming > 0 && (
            <Text style={styles.readValue}>
              <Text style={styles.readLabel}>Bills due </Text>{formatCurrency(d.upcoming)}
            </Text>
          )}
        </View>
        {!d.isFuture && (
          <SpendComparison expense={d.expense} prevExpense={d.prevExpense} other={d.isToday ? 'yesterday' : shortDay(addDays(d.date, -1))} />
        )}
      </View>

      <View style={styles.plotRow}>
        <Axis labels={[[compactTaka(max), 0], [compactTaka(max / 2), PLOT_H / 2], ['0', PLOT_H]]} />
        <View style={{ flex: 1 }}>
          <View style={[styles.grid, { top: 0 }]} />
          <View style={[styles.grid, { top: PLOT_H / 2 }]} />
          <ScrollView
            ref={scroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            onLayout={(e: LayoutChangeEvent) => {
              viewW.current = e.nativeEvent.layout.width;
              showStart();
            }}
            onContentSizeChange={showStart}
          >
            <View>
              <View style={[styles.plot, { height: PLOT_H }]}>
                <View style={styles.baseline} />
                {days.map((day, i) => (
                  <TouchableOpacity
                    key={day.date}
                    style={[styles.col, styles.dayCol, i === sel && styles.colOn]}
                    activeOpacity={0.8}
                    onPress={() => setSel(i)}
                    accessibilityLabel={`${shortDay(day.date)}: in ${formatCurrency(day.income)}, out ${formatCurrency(day.expense)}${day.upcoming ? `, bills due ${formatCurrency(day.upcoming)}` : ''}`}
                  >
                    <View style={[styles.bar, styles.dayBar, { height: h(day.income), backgroundColor: SERIES.in }]} />
                    <View style={styles.stack}>
                      {day.upcoming > 0 && <Hatch height={h(day.upcoming)} width={10} color={SERIES.out} roundTop />}
                      {day.upcoming > 0 && day.expense > 0 && <View style={{ height: 2 }} />}
                      <View style={[styles.bar, styles.dayBar, { height: h(day.expense), backgroundColor: SERIES.out }]} />
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.xRow}>
                {days.map((day, i) => (
                  <Text key={day.date} style={[styles.xText, styles.dayText, (day.isToday || i === sel) && styles.xTextOn]}>
                    {Number(day.date.slice(8))}
                  </Text>
                ))}
              </View>
            </View>
          </ScrollView>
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
      <Text style={styles.hint}>Swipe to see other days, tap one to compare</Text>
    </View>
  );
}

/** "↑ 500 more than yesterday". Spending less is the good (green) direction. */
function SpendComparison({ expense, prevExpense, other }: { expense: number; prevExpense: number; other: string }) {
  const diff = roundTwo(expense - prevExpense);
  const tone = diff === 0 ? COLORS.textSecondary : diff > 0 ? COLORS.expense : COLORS.income;
  const percent = diff !== 0 && prevExpense > 0 ? ` (${Math.round((Math.abs(diff) / prevExpense) * 100)}%)` : '';
  return (
    <View style={styles.compare}>
      <View style={[styles.changePill, { backgroundColor: diff === 0 ? COLORS.soft : diff > 0 ? COLORS.expenseLight : COLORS.incomeLight }]}>
        {diff !== 0 && <Ionicons name={diff > 0 ? 'arrow-up' : 'arrow-down'} size={11} color={tone} />}
        <Text style={[styles.changeText, { color: tone }]}>
          {diff === 0 ? 'Same spending' : `${formatCurrency(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}${percent}`}
        </Text>
      </View>
      <Text style={styles.readLabel}>
        {diff === 0 ? 'as' : 'than'} {other} ({formatCurrency(prevExpense)})
      </Text>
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

  periodRow: { alignSelf: 'flex-start', marginBottom: 12 },
  periodBtn: { paddingHorizontal: 14 },
  dayCol: { flex: undefined, width: DAY_W },
  dayBar: { width: 10 },
  dayText: { flex: undefined, width: DAY_W },
  compare: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, marginTop: 6 },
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
