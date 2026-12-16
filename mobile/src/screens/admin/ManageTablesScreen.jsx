import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Path } from 'react-native-svg';
import { staffApi } from '../../lib/api';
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
  PrimaryButton,
  Sheet,
  AppScrollView,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

function ChairIcon({ size = 18, color = '#2E8B57' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7.2 4.5 C7.2 3.4 8.1 2.8 9.2 2.8 H14.8 C15.9 2.8 16.8 3.4 16.8 4.5 L16.1 11.4 C16.0 12.1 15.4 12.5 14.7 12.5 H9.3 C8.6 12.5 8.0 12.1 7.9 11.4 Z"
        fill={color}
      />
      <Path
        d="M4.2 10.2 C4.2 9.4 4.8 8.8 5.6 8.8 C6.4 8.8 7.0 9.4 7.0 10.2 V13.2 C7.0 13.7 7.4 14.0 7.9 14.0 H16.1 C16.6 14.0 17.0 13.7 17.0 13.2 V10.2 C17.0 9.4 17.6 8.8 18.4 8.8 C19.2 8.8 19.8 9.4 19.8 10.2 V14.4 C19.8 16.2 18.4 17.6 16.6 17.6 H7.4 C5.6 17.6 4.2 16.2 4.2 14.4 Z"
        fill={color}
      />
      <Path
        d="M7.2 17.4 L6.0 20.8 C5.8 21.3 6.2 21.8 6.7 21.8 C7.1 21.8 7.5 21.5 7.6 21.1 L8.8 17.6 Z"
        fill={color}
      />
      <Path
        d="M16.8 17.4 L18.0 20.8 C18.2 21.3 17.8 21.8 17.3 21.8 C16.9 21.8 16.5 21.5 16.4 21.1 L15.2 17.6 Z"
        fill={color}
      />
    </Svg>
  );
}

function Stepper({ label, value, setValue, max = 50 }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 15, color: theme.content }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <GhostButton small title="−" style={{ width: 48 }} onPress={() => setValue(Math.max(1, value - 1))} />
        <Text style={{ width: 42, textAlign: 'center', fontFamily: FONTS.displayExtra, fontSize: 24, color: theme.content }}>
          {value}
        </Text>
        <GhostButton small title="+" style={{ width: 48 }} onPress={() => setValue(Math.min(max, value + 1))} />
      </View>
    </View>
  );
}

export default function ManageTablesScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [tables, setTables] = useState(null);
  const [filter, setFilter] = useState('all'); // 'all' | 'active' | 'disabled'
  const [refreshing, setRefreshing] = useState(false);
  const [mode, setMode] = useState(null);
  const [name, setName] = useState('');
  const [seats, setSeats] = useState(4);
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    return staffApi
      .get('/admin/tables')
      .then((r) => setTables(r.tables || []))
      .catch((e) => setErr(e.message));
  }, []);

  useLive('tables:update', load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      setMode(null);
      await load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const open = (m, t) => {
    setMode(m);
    setName(t?.name || '');
    setSeats(t?.seats || 4);
  };

  const edit = mode?.edit;

  const submit = () =>
    run(async () => {
      if (mode === 'one') await staffApi.post('/admin/tables', { name: name.trim(), seats });
      else if (mode === 'bulk') await staffApi.post('/admin/tables/bulk', { count, seats, prefix: 'T' });
      else await staffApi.patch(`/admin/tables/${edit.id}`, { name: name.trim(), seats });
    });

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView
        keyboardShouldPersistTaps="always"
        contentContainerStyle={r.scrollContentStyle()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        <PageHeader
          title="Tables & seats"
          subtitle="Add tables; waiters seat guests on numbered seats."
          right={
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <GhostButton small title="＋ Many" onPress={() => open('bulk')} />
              <PrimaryButton small title="＋ Table" onPress={() => open('one')} />
            </View>
          }
        />

        {tables?.length === 0 ? (
          <GlassCard style={{ paddingVertical: 32, alignItems: 'center' }}>
            <Ionicons name="grid-outline" size={38} color={theme.contentMuted} />
            <Text style={{ marginTop: 8, fontFamily: FONTS.sans, fontSize: 14.5, color: theme.contentMuted }}>
              No tables yet. Add your first table to start taking orders.
            </Text>
          </GlassCard>
        ) : null}

        {(() => {
          const allCount = tables?.length ?? 0;
          const activeCount = tables?.filter((t) => t.active).length ?? 0;
          const disabledCount = allCount - activeCount;
          const visibleTables = tables?.filter((t) => (filter === 'all' ? true : filter === 'active' ? t.active : !t.active));
          const filterTabs = [
            { id: 'all', label: `All Tables (${allCount})` },
            { id: 'active', label: `Active (${activeCount})` },
            { id: 'disabled', label: `Disabled (${disabledCount})` },
          ];
          const seatStates = {
            available: {
              label: 'Available',
              bg: theme.isDark ? 'rgba(16, 185, 129, 0.15)' : '#EAF5EE',
              border: theme.isDark ? 'rgba(16, 185, 129, 0.4)' : '#8DC5A4',
              fg: theme.isDark ? '#A7F3D0' : '#14532D',
              icon: theme.isDark ? '#6EE7B7' : '#2E8B57',
              dot: theme.isDark ? '#34D399' : '#2E8B57',
            },
            locked: {
              label: 'Waiter Locked',
              bg: theme.isDark ? 'rgba(139, 92, 246, 0.15)' : 'rgba(245, 243, 255, 0.9)',
              border: theme.isDark ? 'rgba(139, 92, 246, 0.4)' : '#C4B5FD',
              fg: theme.isDark ? '#DDD6FE' : '#2E1065',
              icon: theme.isDark ? '#C4B5FD' : '#7C3AED',
              dot: theme.isDark ? '#A78BFA' : '#7C3AED',
            },
            blocked: {
              label: 'Blocked',
              bg: theme.isDark ? 'rgba(51, 65, 85, 0.4)' : 'rgba(241, 245, 249, 0.9)',
              border: theme.isDark ? 'rgba(71, 85, 105, 0.5)' : '#CBD5E1',
              fg: theme.isDark ? '#CBD5E1' : '#475569',
              icon: '#94A3B8',
              dot: '#94A3B8',
            },
          };
          const tableCols = r.width >= 1100 ? 4 : r.isWideTablet ? 3 : r.isTablet ? 2 : 1;
          const cardBgActive = theme.isDark ? '#12152E' : '#FFFFFF';
          const cardBgDisabled = theme.isDark ? '#1E293B' : '#E2E8F0';
          const cardBorderDisabled = theme.isDark ? 'rgba(148, 163, 184, 0.35)' : '#CBD5E1';

          return (
            <View style={{ gap: 12 }}>
              <View style={{ gap: 10 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignSelf: 'flex-start',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: theme.line,
                    backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(226, 232, 240, 0.7)',
                    padding: 4,
                    gap: 4,
                  }}
                >
                  {filterTabs.map((tab) => {
                    const active = filter === tab.id;
                    return (
                      <Pressable
                        key={tab.id}
                        unstable_pressDelay={0}
                        onPress={() => setFilter(tab.id)}
                        style={{
                          borderRadius: 8,
                          paddingHorizontal: 11,
                          paddingVertical: 6,
                          backgroundColor: active ? (theme.isDark ? 'rgba(255,255,255,0.2)' : '#FFFFFF') : 'transparent',
                          elevation: active ? 1 : 0,
                          shadowColor: '#000',
                          shadowOpacity: active ? 0.06 : 0,
                          shadowRadius: 3,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: FONTS.sansSemi,
                            fontSize: 12.5,
                            color: active ? theme.content : theme.contentMuted,
                          }}
                        >
                          {tab.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
                  {Object.entries(seatStates).map(([key, st]) => (
                    <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: st.dot }} />
                      <ChairIcon size={15} color={st.icon} />
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.contentMuted }}>
                        {st.label}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              {tables && tables.length > 0 && visibleTables?.length === 0 ? (
                <GlassCard style={{ paddingVertical: 24, alignItems: 'center' }}>
                  <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 14, color: theme.contentMuted }}>
                    No {filter === 'active' ? 'active' : 'disabled'} tables.
                  </Text>
                </GlassCard>
              ) : null}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap, alignItems: 'stretch' }}>
                {visibleTables?.map((t) => {
                  const lockedCount = new Set((t.occupiedSeats || []).filter((n) => n >= 1 && n <= t.seats)).size;
                  const availableCount = t.active ? Math.max(0, t.seats - lockedCount) : 0;
                  return (
                    <GlassCard
                      key={t.id}
                      borderColor={t.active ? undefined : cardBorderDisabled}
                      style={{
                        width: r.colWidth(tableCols),
                        gap: 10,
                        padding: 14,
                        backgroundColor: t.active ? cardBgActive : cardBgDisabled,
                        justifyContent: 'space-between',
                      }}
                    >
                      <View style={{ gap: 10 }}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <Chip label={t.active ? 'Enabled' : 'Disabled'} tone={t.active ? 'mint' : 'rose'} />
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Chip label={`${t.seats} seats`} tone="neutral" />
                            <Chip label={`${availableCount}/${t.seats} Available`} tone="neutral" />
                          </View>
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{
                            fontFamily: FONTS.displayExtra,
                            fontSize: 22,
                            color: t.active ? theme.content : theme.contentMuted,
                          }}
                        >
                          {t.name}
                        </Text>

                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                          {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => {
                            const st = seatStates[(t.occupiedSeats || []).includes(n) ? 'locked' : t.active ? 'available' : 'blocked'];
                            return (
                              <View
                                key={n}
                                style={{
                                  width: '23%',
                                  minWidth: 64,
                                  height: 40,
                                  borderRadius: 12,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 5,
                                  backgroundColor: st.bg,
                                  borderWidth: 1.5,
                                  borderColor: st.border,
                                }}
                              >
                                <ChairIcon size={17} color={st.icon} />
                                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: st.fg, fontVariant: ['tabular-nums'] }}>
                                  {n}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 8, paddingTop: 4 }}>
                        <GhostButton
                          small
                          style={{ flex: 1, minHeight: 40, borderRadius: 12 }}
                          title="Edit"
                          onPress={() => open({ edit: t }, t)}
                        />
                        <GhostButton
                          small
                          style={{ flex: 1, minHeight: 40, borderRadius: 12 }}
                          title={t.active ? 'Disable' : 'Enable'}
                          onPress={() => run(() => staffApi.patch(`/admin/tables/${t.id}`, { active: !t.active }))}
                        />
                      </View>
                    </GlassCard>
                  );
                })}
              </View>
            </View>
          );
        })()}
      </AppScrollView>

      <Sheet
        open={!!mode}
        onClose={() => setMode(null)}
        title={mode === 'one' ? 'Add table' : mode === 'bulk' ? 'Add many tables' : `Edit ${edit?.name}`}
      >
        <View style={{ gap: 14 }}>
          {mode === 'bulk' ? (
            <Stepper label="How many tables" value={count} setValue={setCount} />
          ) : (
            <AppInput placeholder="Table name (e.g. T5, Garden 1)" value={name} onChangeText={setName} />
          )}
          <Stepper label="Seats per table" value={seats} setValue={setSeats} />
          {mode === 'bulk' ? (
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
              Names continue from your highest existing T-number (T1, T2, …).
            </Text>
          ) : null}
          <PrimaryButton
            title={mode === 'bulk' ? `Create ${count} tables` : 'Save'}
            disabled={busy || (mode !== 'bulk' && !name.trim())}
            loading={busy}
            onPress={submit}
          />
        </View>
      </Sheet>

      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
