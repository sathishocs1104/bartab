import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { dateInIndia, displayDate, rupees } from '../../lib/format';
import { useLive } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AppInput,
  AppScrollView,
  AuroraBg,
  Chip,
  DatePickerField,
  ErrorToast,
  GhostButton,
  GlassCard,
  PageHeader,
  PanelMotionView,
  SelectSheet,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

const ACTION = {
  CONFIRM: ['Customer confirmation', (a) => `${a.count} items awaiting review`],
  VERIFY: ['Waiter verification', (a) => `${a.count} rounds ready to scan`],
  PAYMENT: ['Collect payment', (a) => `${rupees(a.amount)} confirmed`],
  LONG_OPEN: ['Open over 2 hours', (a) => `${a.minutes} minutes open`],
  FIRST_SCAN: ['First customer scan', () => 'Show the order QR to the customer'],
};

function getDashboardTones(isDark) {
  return {
    emerald: {
      bg: isDark ? '#0A241D' : '#ECFDF5',
      border: isDark ? 'rgba(16, 185, 129, 0.36)' : '#A7F3D0',
      value: isDark ? '#6EE7B7' : '#047857',
    },
    blue: {
      bg: isDark ? '#0D1B36' : '#EFF6FF',
      border: isDark ? 'rgba(59, 130, 246, 0.36)' : '#BFDBFE',
      value: isDark ? '#93C5FD' : '#1D4ED8',
    },
    violet: {
      bg: isDark ? '#191433' : '#F5F3FF',
      border: isDark ? 'rgba(139, 92, 246, 0.36)' : '#DDD6FE',
      value: isDark ? '#C4B5FD' : '#6D28D9',
    },
    cyan: {
      bg: isDark ? '#0B222D' : '#ECFEFF',
      border: isDark ? 'rgba(6, 182, 212, 0.36)' : '#A5F3FC',
      value: isDark ? '#67E8F9' : '#0E7490',
    },
    rose: {
      bg: isDark ? '#2B121C' : '#FFF1F2',
      border: isDark ? 'rgba(244, 63, 94, 0.38)' : '#FECDD3',
      value: isDark ? '#FDA4AF' : '#BE123C',
    },
    amber: {
      bg: isDark ? '#271C0B' : '#FFFBEB',
      border: isDark ? 'rgba(245, 158, 11, 0.40)' : '#FDE68A',
      value: isDark ? '#FCD34D' : '#B45309',
    },
    sky: {
      bg: isDark ? '#0C1F33' : '#F0F9FF',
      border: isDark ? 'rgba(14, 165, 233, 0.36)' : '#BAE6FD',
      value: isDark ? '#38BDF8' : '#0369A1',
    },
  };
}

export default function DashboardScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const tones = useMemo(() => getDashboardTones(theme.isDark), [theme.isDark]);
  const [period, setPeriod] = useState('today');
  const [from, setFrom] = useState(dateInIndia);
  const [to, setTo] = useState(dateInIndia);
  const [waiter, setWaiter] = useState('');
  const [waiters, setWaiters] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedBar, setSelectedBar] = useState(null);
  const [chartWidth, setChartWidth] = useState(0);
  const [err, setErr] = useState('');
  const request = useRef(0);

  const valid = period !== 'custom' || (/^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to);

  const load = useCallback(async () => {
    const id = ++request.current;
    if (!valid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        period,
        ...(waiter && { waiterId: waiter }),
        ...(period === 'custom' && { from, to }),
      }).toString();
      const next = await staffApi.get(`/admin/dashboard?${qs}`);
      if (id === request.current) {
        setData(next);
        setErr('');
      }
    } catch (e) {
      if (id === request.current) {
        setData(null);
        setErr(e.message);
      }
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [period, waiter, from, to, valid]);

  const loadWaiters = useCallback(() => {
    staffApi
      .get('/admin/waiters')
      .then((res) => setWaiters(res.waiters || []))
      .catch((e) => setErr(e.message));
  }, []);

  useLive('tables:update', load);
  useLive('menu:update', load);
  useLive('waiters:update', loadWaiters);

  useEffect(() => {
    setData(null);
    setSelectedBar(null);
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const s = data?.summary;
  const chart = data?.chart || [];
  const max = Math.max(1, ...chart.map((p) => p.amount));
  const kpiCols = r.isTablet ? 3 : 2;
  const kpiGap = r.isTablet ? r.gap : 8;
  const kpiWidth = r.colWidth(kpiCols, kpiGap);
  const isHourlyChart = chart.length > 0 && !chart[0].label.includes('-');
  const barWidth = isHourlyChart ? 22 : 34;
  const barGap = isHourlyChart ? 6 : 8;
  const barSlotWidth = barWidth + barGap;
  const innerCardWidth = Math.max(200, chartWidth || r.innerWidth - 28);
  const totalChartWidth = chart.length * barSlotWidth;
  const chartNeedsScroll = chart.length > 10 || totalChartWidth > innerCardWidth;
  const chartRangeUnit = isHourlyChart ? 'hours' : 'days';
  const surfaceItemBg = theme.isDark ? 'rgba(255, 255, 255, 0.06)' : '#FFFFFF';
  const surfaceItemBorder = theme.isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.08)';
  const sectionPad = r.isTablet ? 16 : 12;

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView
        keyboardShouldPersistTaps="always"
        contentContainerStyle={r.scrollContentStyle({
          gap: r.isTablet ? 12 : 9,
          paddingTop: r.isTablet ? 14 : 8,
        })}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        <PageHeader
          title="Bar dashboard"
          subtitle="Collections, waiter performance and live work. All dates use India time."
          right={
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <GhostButton small icon="trending-up-outline" title="Insights" onPress={() => navigation.navigate('Predictions')} />
              <GhostButton small title={loading ? 'Updating…' : 'Refresh'} disabled={loading || !valid} onPress={load} />
            </View>
          }
        />

        {/* Period + Waiter + Date Filters */}
        <GlassCard style={{ gap: 6, padding: r.isTablet ? 12 : 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[
              ['today', 'Today'],
              ['yesterday', 'Yesterday'],
              ['week', 'This week'],
              ['month', 'This month'],
              ['custom', 'Date range'],
            ].map(([key, label]) => (
              <Chip
                key={key}
                label={label}
                tone={period === key ? 'accent' : 'neutral'}
                selected={period === key}
                onPress={() => setPeriod(key)}
                style={{ paddingHorizontal: 11, paddingVertical: 5 }}
              />
            ))}
          </View>

          <View style={{ flexDirection: r.isTablet ? 'row' : 'column', alignItems: r.isTablet ? 'flex-end' : 'stretch', gap: 8 }}>
            <View style={r.isTablet ? { flex: 1, minWidth: 160 } : undefined}>
              <SelectSheet
                compact
                label="Waiter"
                value={waiter}
                options={[
                  { value: '', label: 'All waiters' },
                  ...waiters.map((w) => ({ value: w.id, label: w.name + (w.active ? '' : ' (disabled)') })),
                ]}
                onChange={setWaiter}
              />
            </View>

            {period === 'custom' ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={r.isTablet ? { width: 152, gap: 2 } : { flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 11.5, color: theme.contentMuted }}>From</Text>
                  <DatePickerField
                    label="From date"
                    value={from}
                    maxDate={to || undefined}
                    onChange={(next) => {
                      setFrom(next);
                      if (to && next > to) setTo(next);
                    }}
                  />
                </View>
                <View style={r.isTablet ? { width: 152, gap: 2 } : { flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 11.5, color: theme.contentMuted }}>To</Text>
                  <DatePickerField
                    label="To date"
                    value={to}
                    minDate={from || undefined}
                    onChange={(next) => {
                      setTo(next);
                      if (from && next < from) setFrom(next);
                    }}
                  />
                </View>
              </View>
            ) : null}
          </View>

          {!valid ? (
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12.5, color: theme.amber }}>
              Choose both dates, with From on or before To (YYYY-MM-DD).
            </Text>
          ) : null}

          {data && valid ? (
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted, lineHeight: 16 }}>
              {period === 'week' ? 'This week (Mon–Sun) · ' : ''}
              {displayDate(data.range.from)} — {displayDate(data.range.to)} · Collections filtered by payment collector; live work by seating/order waiter.
            </Text>
          ) : null}
        </GlassCard>

        {!data && loading ? (
          <GlassCard style={{ paddingVertical: 22, alignItems: 'center' }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>Loading dashboard…</Text>
          </GlassCard>
        ) : null}

        {data && valid && s ? (
          <PanelMotionView motionKey={period} order={['today', 'yesterday', 'week', 'month', 'custom']} style={{ gap: r.isTablet ? 12 : 9 }}>
            {/* 6 KPI Cards (2x3 on Phone, 3x2 on Tablet matching web) */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: kpiGap }}>
              {[
                ['Collected sales', rupees(s.sales), 'Cash / UPI / Card bills closed in this period', tones.emerald],
                ['Paid bills', String(s.bills), 'Excludes absconded and force-reset tabs', tones.blue],
                ['Average bill', rupees(s.average), 'Collected sales ÷ paid bills', tones.violet],
                ['Customers served', String(s.customers), `Recorded headcount on paid bills · ${s.missingHeadcounts} bills without headcount`, tones.cyan],
                ['Unpaid / absconded', rupees(s.unpaid), 'Confirmed amount left unpaid in this period', tones.rose],
                ['Open tab amount · live', rupees(s.openAmount), `${s.openTabs} open tabs · ${s.occupiedTables} occupied tables now`, tones.amber],
              ].map(([label, value, hint, tone], idx) => (
                <GlassCard
                  key={label}
                  delay={idx * 35}
                  borderColor={tone.border}
                  style={{
                    width: kpiWidth,
                    gap: 2,
                    backgroundColor: tone.bg,
                    padding: r.isTablet ? 14 : 11,
                  }}
                >
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.contentMuted }}>{label}</Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={{ fontFamily: FONTS.displayExtra, fontSize: r.isTablet ? 25 : 21, color: tone.value }}
                  >
                    {value}
                  </Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 11, lineHeight: 15, color: theme.contentSubtle }}>{hint}</Text>
                </GlassCard>
              ))}
            </View>

            {/* Collected sales trend (horizontally scrollable when bars exceed compact width) */}
            <GlassCard style={{ gap: 8, padding: sectionPad }}>
              <View
                style={{
                  flexDirection: r.isTablet ? 'row' : 'column',
                  flexWrap: r.isTablet ? 'wrap' : 'nowrap',
                  justifyContent: 'space-between',
                  alignItems: r.isTablet ? 'flex-start' : 'stretch',
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, ...(r.isTablet ? { flex: 1, minWidth: 220 } : null) }}>
                  <View style={{ flexShrink: 1 }}>
                    <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16.5, color: theme.content }}>Collected sales trend</Text>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
                      Tap a bar for amount and bill count.
                    </Text>
                  </View>
                  {chartNeedsScroll ? (
                    <View
                      style={{
                        borderRadius: 999,
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        backgroundColor: theme.accentSoft,
                        borderWidth: 1,
                        borderColor: theme.accentBorder,
                      }}
                    >
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 11, color: theme.accent }}>
                        ⇆ Swipe chart
                      </Text>
                    </View>
                  ) : null}
                </View>
                <View style={r.isTablet ? { alignItems: 'flex-end', flexShrink: 1 } : undefined}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12.5, color: theme.content }}>
                    {s.changePercent === null
                      ? 'No comparison baseline'
                      : `${s.changePercent > 0 ? '+' : ''}${s.changePercent}% vs previous period`}
                  </Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentSubtle }}>
                    Previous: {rupees(s.previousSales)} · equal days, same elapsed time
                  </Text>
                </View>
              </View>

              <View onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}>
                {chartNeedsScroll ? (
                  <>
                    <ScrollView horizontal showsHorizontalScrollIndicator keyboardShouldPersistTaps="always">
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'flex-end',
                          height: 148,
                          gap: barGap,
                          paddingTop: 6,
                          paddingBottom: 4,
                          minWidth: Math.max(innerCardWidth, totalChartWidth),
                        }}
                      >
                        {chart.map((p, i) => {
                          const h = Math.max(4, Math.round((p.amount / max) * 112));
                          const active = selectedBar === i;
                          const labelText = !p.label.includes('-') ? p.label.slice(0, 2) : displayDate(p.label).slice(0, 5);
                          return (
                            <Pressable
                              key={p.label}
                              onPress={() => setSelectedBar(i)}
                              style={{ width: barWidth, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 5 }}
                            >
                              <View
                                style={{
                                  width: '100%',
                                  height: h,
                                  borderTopLeftRadius: 5,
                                  borderTopRightRadius: 5,
                                  backgroundColor: active ? theme.mint : theme.accentSolid,
                                }}
                              />
                              <Text
                                numberOfLines={1}
                                style={{
                                  fontFamily: active ? FONTS.sansBold : FONTS.sans,
                                  fontSize: 10,
                                  color: active ? theme.content : theme.contentSubtle,
                                }}
                              >
                                {labelText}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 11.5, color: theme.accent, textAlign: 'center', marginTop: 2 }}>
                      ← Swipe horizontally to view all {chart.length} {chartRangeUnit} →
                    </Text>
                  </>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 148, gap: 6, paddingTop: 6, width: '100%' }}>
                    {chart.map((p, i) => {
                      const h = Math.max(4, Math.round((p.amount / max) * 112));
                      const active = selectedBar === i;
                      const shortLabel = !p.label.includes('-') ? p.label.slice(0, 2) : displayDate(p.label).slice(0, 5);
                      return (
                        <Pressable
                          key={p.label}
                          onPress={() => setSelectedBar(i)}
                          style={{ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 5 }}
                        >
                          <View
                            style={{
                              width: '100%',
                              height: h,
                              borderTopLeftRadius: 5,
                              borderTopRightRadius: 5,
                              backgroundColor: active ? theme.mint : theme.accentSolid,
                            }}
                          />
                          <Text
                            numberOfLines={1}
                            style={{
                              fontFamily: active ? FONTS.sansBold : FONTS.sans,
                              fontSize: 10,
                              color: active ? theme.content : theme.contentSubtle,
                              textAlign: 'center',
                            }}
                          >
                            {shortLabel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12.5, color: theme.contentMuted }}>
                {selectedBar !== null && chart[selectedBar]
                  ? `${displayDate(chart[selectedBar].label)}: ${rupees(chart[selectedBar].amount)} · ${chart[selectedBar].bills} bills`
                  : s.bills
                    ? `Amounts are based on recorded payment time.`
                    : 'No paid bills in this period.'}
              </Text>
            </GlassCard>

            {/* Payment split & Unavailable menu (side-by-side on Tablet, stacked on Phone) */}
            <View style={{ flexDirection: r.isTablet ? 'row' : 'column', gap: r.isTablet ? r.gap : 9 }}>
              <GlassCard
                borderColor={tones.sky.border}
                style={{ gap: 8, padding: sectionPad, backgroundColor: tones.sky.bg, ...(r.isTablet ? { flex: 1 } : null) }}
              >
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16.5, color: theme.content }}>Payment split</Text>

                {(data.payments || []).map((p) => {
                  const pct = s.sales ? Math.round((p.amount / s.sales) * 100) : 0;
                  return (
                    <View key={p.method} style={{ gap: 5 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
                          {p.method}{' '}
                          <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                            · {p.count} {p.count === 1 ? 'bill' : 'bills'}
                          </Text>
                        </Text>
                        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content, fontVariant: ['tabular-nums'] }}>
                          {rupees(p.amount)}
                        </Text>
                      </View>
                      <View
                        style={{
                          height: 7,
                          borderRadius: 999,
                          backgroundColor: theme.isDark ? 'rgba(255,255,255,0.12)' : '#BAE6FD',
                          overflow: 'hidden',
                        }}
                      >
                        <View style={{ height: '100%', width: `${pct}%`, backgroundColor: tones.sky.value, borderRadius: 999 }} />
                      </View>
                    </View>
                  );
                })}

                <Pressable
                  unstable_pressDelay={0}
                  onPress={() =>
                    navigation.navigate('Sessions', {
                      waiterId: waiter,
                      from: data?.range?.from || '',
                      to: data?.range?.to || '',
                    })
                  }
                  style={{ alignSelf: 'flex-start', paddingTop: 2 }}
                >
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: tones.sky.value, textDecorationLine: 'underline' }}>
                    Open session history
                  </Text>
                </Pressable>
              </GlassCard>

              <GlassCard
                borderColor={data.stock.count ? tones.rose.border : tones.emerald.border}
                style={{
                  gap: 6,
                  padding: sectionPad,
                  backgroundColor: data.stock.count ? tones.rose.bg : tones.emerald.bg,
                  ...(r.isTablet ? { flex: 1 } : null),
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16.5, color: theme.content }}>Unavailable menu · live</Text>
                  <Pressable unstable_pressDelay={0} onPress={() => navigation.navigate('ManageMenu')}>
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: tones.rose.value, textDecorationLine: 'underline' }}>
                      Manage stock
                    </Text>
                  </Pressable>
                </View>

                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                  {data.stock.count} servings unavailable across the bar
                </Text>

                {data.stock.count === 0 ? (
                  <Text style={{ marginTop: 4, fontFamily: FONTS.sansSemi, fontSize: 14, color: tones.emerald.value }}>
                    All menu servings are available.
                  </Text>
                ) : (
                  <View style={{ gap: 6, marginTop: 2 }}>
                    {data.stock.items.slice(0, 8).map((m) => (
                      <View
                        key={m.id}
                        style={{
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: tones.rose.border,
                          backgroundColor: surfaceItemBg,
                          padding: 10,
                        }}
                      >
                        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
                          {m.name} · {m.size || 'Standard'}
                        </Text>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentMuted }}>{m.category}</Text>
                      </View>
                    ))}
                    {data.stock.count > 8 ? (
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                        Showing first 8; open Menu for all {data.stock.count} unavailable servings.
                      </Text>
                    ) : null}
                  </View>
                )}
              </GlassCard>
            </View>

            {/* Needs attention · live now (2 cols on Tablet, 1 on Phone) */}
            <GlassCard
              borderColor={data.actions?.length ? tones.amber.border : tones.emerald.border}
              style={{
                gap: 8,
                padding: sectionPad,
                backgroundColor: data.actions?.length ? tones.amber.bg : tones.emerald.bg,
              }}
            >
              <View style={{ gap: 2 }}>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16.5, color: theme.content }}>Needs attention · live now</Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
                  Includes current tabs from earlier days. Multiple actions can belong to the same table.
                </Text>
              </View>

              {!data.actions?.length ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: tones.emerald.value }}>No pending actions.</Text>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {data.actions.map((a, i) => (
                    <Pressable
                      key={`${a.sessionId || a.bookingId}-${a.kind}-${i}`}
                      unstable_pressDelay={0}
                      onPress={() =>
                        a.sessionId
                          ? navigation.navigate('Sessions', { sessionId: a.sessionId })
                          : navigation.navigate('ManageTables')
                      }
                      style={({ pressed }) => ({
                        width: r.isTablet ? Math.floor((innerCardWidth - 8) / 2) : '100%',
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: tones.amber.border,
                        backgroundColor: surfaceItemBg,
                        padding: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        opacity: pressed ? 0.85 : 1,
                      })}
                    >
                      <View
                        style={{
                          minWidth: 42,
                          borderRadius: 11,
                          backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.20)' : '#FEF3C7',
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 15, color: tones.amber.value }}>
                          {a.table}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content }}>
                          {ACTION[a.kind]?.[0] || a.kind}
                        </Text>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                          {ACTION[a.kind]?.[1]?.(a) || ''}
                        </Text>
                      </View>
                      <Text style={{ color: tones.amber.value, fontSize: 16, fontFamily: FONTS.sansBold }}>→</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </GlassCard>

            {/* Waiter performance (Table on Tablet, Cards on Phone matching web) */}
            <GlassCard borderColor={tones.violet.border} style={{ gap: 8, padding: sectionPad, backgroundColor: tones.violet.bg }}>
              <View style={{ gap: 2 }}>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16.5, color: theme.content }}>Waiter performance</Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
                  Sessions handled started in this period and can involve multiple waiters. Collections count each paid bill once, under its collector.
                </Text>
              </View>

              {!data.waiters?.length ? (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>No waiters to report.</Text>
              ) : r.isTablet ? (
                <View style={{ marginTop: 4 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      borderBottomWidth: 1,
                      borderBottomColor: tones.violet.border,
                      paddingVertical: 10,
                      paddingHorizontal: 8,
                    }}
                  >
                    <Text style={{ flex: 1.4, fontFamily: FONTS.sansBold, fontSize: 12.5, color: theme.contentMuted }}>Waiter</Text>
                    <Text style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 12.5, color: theme.contentMuted }}>Sessions handled</Text>
                    <Text style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 12.5, color: theme.contentMuted }}>Bills collected</Text>
                    <Text style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 12.5, color: theme.contentMuted }}>Collection</Text>
                    <Text style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 12.5, color: theme.contentMuted }}>Average bill</Text>
                  </View>
                  {data.waiters.map((w) => (
                    <View
                      key={w.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        borderBottomWidth: 1,
                        borderBottomColor: surfaceItemBorder,
                        paddingVertical: 11,
                        paddingHorizontal: 8,
                      }}
                    >
                      <View style={{ flex: 1.4 }}>
                        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.content }}>{w.name}</Text>
                        {!w.active ? (
                          <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentSubtle }}>Disabled</Text>
                        ) : null}
                      </View>
                      <Text style={{ flex: 1, fontFamily: FONTS.sansMedium, fontSize: 14, color: theme.content, fontVariant: ['tabular-nums'] }}>
                        {w.sessions}
                      </Text>
                      <Text style={{ flex: 1, fontFamily: FONTS.sansMedium, fontSize: 14, color: theme.content, fontVariant: ['tabular-nums'] }}>
                        {w.bills}
                      </Text>
                      <Text style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content, fontVariant: ['tabular-nums'] }}>
                        {rupees(w.amount)}
                      </Text>
                      <Text style={{ flex: 1, fontFamily: FONTS.sansMedium, fontSize: 14, color: theme.content, fontVariant: ['tabular-nums'] }}>
                        {rupees(w.average)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <View style={{ gap: 6 }}>
                  {data.waiters.map((w) => (
                    <View
                      key={w.id}
                      style={{
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: surfaceItemBorder,
                        backgroundColor: surfaceItemBg,
                        padding: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: theme.content }}>
                          {w.name} {!w.active ? '(Disabled)' : ''}
                        </Text>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                          {w.sessions} sessions · {w.bills} {w.bills === 1 ? 'bill' : 'bills'} · avg {rupees(w.average)}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16, color: tones.emerald.value, fontVariant: ['tabular-nums'] }}>
                        {rupees(w.amount)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {data.otherCollections > 0 ? (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                  Manager / unattributed collections: {rupees(data.otherCollections)}. Included in overall sales, not assigned to waiters.
                </Text>
              ) : null}
            </GlassCard>
          </PanelMotionView>
        ) : null}
      </AppScrollView>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
