import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { dateInIndia, displayDate, rupees } from '../../lib/format';
import { useLive } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AppInput,
  AuroraBg,
  Chip,
  ErrorToast,
  GhostButton,
  GlassCard,
  PageHeader,
  PanelMotionView,
  SelectSheet,
  AppScrollView,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

const ACTION = {
  CONFIRM: ['Customer confirmation', (a) => `${a.count} items awaiting review`],
  VERIFY: ['Waiter verification', (a) => `${a.count} rounds ready to scan`],
  PAYMENT: ['Collect payment', (a) => `${rupees(a.amount)} confirmed`],
  LONG_OPEN: ['Open over 2 hours', (a) => `${a.minutes} minutes open`],
  FIRST_SCAN: ['First customer scan', () => 'Show the order QR to the customer'],
};

export default function DashboardScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [period, setPeriod] = useState('today');
  const [from, setFrom] = useState(dateInIndia);
  const [to, setTo] = useState(dateInIndia);
  const [waiter, setWaiter] = useState('');
  const [waiters, setWaiters] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedBar, setSelectedBar] = useState(null);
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
      .then((r) => setWaiters(r.waiters || []))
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
  const max = Math.max(1, ...(data?.chart?.map((p) => p.amount) || [0]));

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView
        keyboardShouldPersistTaps="always"
        contentContainerStyle={r.scrollContentStyle()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        <PageHeader
          title="Bar dashboard"
          subtitle="Collections, waiter performance and live work (IST)."
          right={
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <GhostButton small icon="trending-up-outline" title="Insights" onPress={() => navigation.navigate('Predictions')} />
              <GhostButton small title={loading ? 'Updating…' : 'Refresh'} disabled={loading || !valid} onPress={load} />
            </View>
          }
        />

        <GlassCard style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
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
                onPress={() => setPeriod(key)}
                style={{ paddingHorizontal: 14, paddingVertical: 8 }}
              />
            ))}
          </View>

          <SelectSheet
            label="Waiter"
            value={waiter}
            options={[
              { value: '', label: 'All waiters' },
              ...waiters.map((w) => ({ value: w.id, label: w.name + (w.active ? '' : ' (disabled)') })),
            ]}
            onChange={setWaiter}
          />

          {period === 'custom' ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <AppInput style={{ flex: 1, minHeight: 44 }} value={from} onChangeText={setFrom} placeholder="From YYYY-MM-DD" />
              <AppInput style={{ flex: 1, minHeight: 44 }} value={to} onChangeText={setTo} placeholder="To YYYY-MM-DD" />
            </View>
          ) : null}

          {!valid ? (
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: theme.amber }}>
              Enter valid YYYY-MM-DD dates with From on or before To.
            </Text>
          ) : null}

          {data && valid ? (
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
              {period === 'week' ? 'This week (Mon–Sun) · ' : ''}
              {displayDate(data.range.from)} — {displayDate(data.range.to)} · Collections filtered by payment collector; live work by seating/order waiter.
            </Text>
          ) : null}
        </GlassCard>

        {!data && loading ? (
          <GlassCard style={{ paddingVertical: 28, alignItems: 'center' }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>Loading dashboard…</Text>
          </GlassCard>
        ) : null}

        {data && valid && s ? (
          <PanelMotionView motionKey={period} order={['today', 'yesterday', 'week', 'month', 'custom']} style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
              {[
                ['Collected sales', rupees(s.sales), 'Cash / UPI / Card bills closed', theme.mintBg, theme.mintBorder, theme.mint],
                ['Paid bills', String(s.bills), 'Excludes absconded & reset', theme.skyBg, theme.skyBorder, theme.sky],
                ['Average bill', rupees(s.average), 'Collected sales ÷ paid bills', theme.accentBg, theme.accentBorder, theme.accent],
                ['Customers served', String(s.customers), `${s.missingHeadcounts} bills without headcount`, theme.skyBg, theme.skyBorder, theme.sky],
                ['Unpaid / absconded', rupees(s.unpaid), 'Confirmed unpaid amount', theme.roseBg, theme.roseBorder, theme.rose],
                ['Open tab · live', rupees(s.openAmount), `${s.openTabs} open · ${s.occupiedTables} tables`, theme.amberBg, theme.amberBorder, theme.amber],
              ].map(([label, value, hint, bg, border, valColor], idx) => (
                <GlassCard
                  key={label}
                  delay={idx * 40}
                  borderColor={border}
                  style={{ width: r.colWidth(r.kpiColumns), gap: 4, backgroundColor: bg }}
                >
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.contentMuted }}>{label}</Text>
                  <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 22, color: valColor }}>{value}</Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentSubtle }}>{hint}</Text>
                </GlassCard>
              ))}
            </View>

            {/* Sales Trend */}
            <GlassCard style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: FONTS.displayBold, fontSize: 17, color: theme.content }}>Collected sales trend</Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                    {s.changePercent === null
                      ? 'No comparison baseline'
                      : `${s.changePercent > 0 ? '+' : ''}${s.changePercent}% vs previous (${rupees(s.previousSales)})`}
                  </Text>
                </View>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always">
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 150, gap: 8, paddingTop: 12 }}>
                  {(data.chart || []).map((p, i) => {
                    const h = Math.max(4, Math.round((p.amount / max) * 115));
                    const active = selectedBar === i;
                    return (
                      <Pressable
                        key={p.label}
                        onPress={() => setSelectedBar(i)}
                        style={{ width: 28, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 6 }}
                      >
                        <View
                          style={{
                            width: 18,
                            height: h,
                            borderTopLeftRadius: 6,
                            borderTopRightRadius: 6,
                            backgroundColor: active ? theme.mint : theme.accentSolid,
                          }}
                        />
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 10, color: theme.contentSubtle }}>
                          {data.chart.length === 24 && !p.label.includes('-') ? p.label.slice(0, 2) : displayDate(p.label).slice(0, 5)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: theme.contentMuted }}>
                {selectedBar !== null && data.chart[selectedBar]
                  ? `${displayDate(data.chart[selectedBar].label)}: ${rupees(data.chart[selectedBar].amount)} · ${data.chart[selectedBar].bills} bills`
                  : 'Tap a bar for amount and bill count.'}
              </Text>
            </GlassCard>

            {/* Payment split */}
            <GlassCard borderColor={theme.skyBorder} style={{ gap: 10, backgroundColor: theme.skyBg }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 17, color: theme.content }}>Payment split</Text>
                <Pressable
                  onPress={() =>
                    navigation.navigate('Sessions', {
                      waiterId: waiter,
                      from: data?.range?.from || '',
                      to: data?.range?.to || '',
                    })
                  }
                >
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.sky }}>Session history →</Text>
                </Pressable>
              </View>
              {(data.payments || []).map((p) => {
                const pct = s.sales ? Math.round((p.amount / s.sales) * 100) : 0;
                return (
                  <View key={p.method} style={{ gap: 5 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
                        {p.method} · {p.count} bills
                      </Text>
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                        {rupees(p.amount)}
                      </Text>
                    </View>
                    <View style={{ height: 7, borderRadius: 999, backgroundColor: theme.surfaceMuted, overflow: 'hidden' }}>
                      <View style={{ height: '100%', width: `${pct}%`, backgroundColor: theme.sky, borderRadius: 999 }} />
                    </View>
                  </View>
                );
              })}
            </GlassCard>

            {/* Unavailable stock */}
            <GlassCard
              borderColor={data.stock.count ? theme.roseBorder : theme.mintBorder}
              style={{ gap: 8, backgroundColor: data.stock.count ? theme.roseBg : theme.mintBg }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 17, color: theme.content }}>Unavailable menu · live</Text>
                <Pressable onPress={() => navigation.navigate('ManageMenu')}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.sky }}>Manage stock →</Text>
                </Pressable>
              </View>
              {data.stock.count === 0 ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.mint }}>
                  All menu servings are available.
                </Text>
              ) : (
                <>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                    {data.stock.count} servings unavailable across the bar
                  </Text>
                  {data.stock.items.slice(0, 8).map((m) => (
                    <View key={m.id} style={{ borderRadius: 12, backgroundColor: theme.surfaceSoft, padding: 10 }}>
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
                </>
              )}
              {data.otherCollections > 0 ? (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                  Manager / unattributed collections: {rupees(data.otherCollections)}. Included in overall sales, not assigned to waiters.
                </Text>
              ) : null}
            </GlassCard>

            {/* Needs attention */}
            <GlassCard
              borderColor={data.actions?.length ? theme.amberBorder : theme.mintBorder}
              style={{ gap: 10, backgroundColor: data.actions?.length ? theme.amberBg : theme.mintBg }}
            >
              <Text style={{ fontFamily: FONTS.displayBold, fontSize: 17, color: theme.content }}>Needs attention · live</Text>
              {!data.actions?.length ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.mint }}>No pending actions.</Text>
              ) : (
                data.actions.map((a, i) => (
                  <Pressable
                    key={`${a.sessionId || a.bookingId}-${a.kind}-${i}`}
                    onPress={() =>
                      a.sessionId
                        ? navigation.navigate('Sessions', { sessionId: a.sessionId })
                        : navigation.navigate('ManageTables')
                    }
                    style={{
                      borderRadius: 14,
                      backgroundColor: theme.surfaceSoft,
                      padding: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>{a.table}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content }}>
                        {ACTION[a.kind]?.[0] || a.kind}
                      </Text>
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                        {ACTION[a.kind]?.[1]?.(a) || ''}
                      </Text>
                    </View>
                    <Text style={{ color: theme.contentMuted, fontSize: 16 }}>→</Text>
                  </Pressable>
                ))
              )}
              {data.otherCollections > 0 ? (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                  Manager / unattributed collections: {rupees(data.otherCollections)}. Included in overall sales, not assigned to waiters.
                </Text>
              ) : null}
            </GlassCard>

            {/* Waiter performance */}
            <GlassCard borderColor={theme.accentBorder} style={{ gap: 10, backgroundColor: theme.accentBg }}>
              <Text style={{ fontFamily: FONTS.displayBold, fontSize: 17, color: theme.content }}>Waiter performance</Text>
              {!data.waiters?.length ? (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>No waiters to report.</Text>
              ) : (
                data.waiters.map((w) => (
                  <View
                    key={w.id}
                    style={{
                      borderRadius: 14,
                      backgroundColor: theme.surfaceSoft,
                      padding: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <View>
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: theme.content }}>
                        {w.name} {!w.active ? '(Disabled)' : ''}
                      </Text>
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                        {w.sessions} sessions · {w.bills} bills · avg {rupees(w.average)}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16, color: theme.mint }}>
                      {rupees(w.amount)}
                    </Text>
                  </View>
                ))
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
