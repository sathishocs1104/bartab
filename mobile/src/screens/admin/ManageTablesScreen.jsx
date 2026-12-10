import { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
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
          subtitle="Manage bar tables and seat capacities."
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

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
        {tables?.map((t) => (
          <GlassCard
            key={t.id}
            borderColor={t.active ? undefined : theme.line}
            style={{
              width: r.colWidth(r.cardColumns),
              gap: 10,
              ...(t.active ? {} : { backgroundColor: theme.surfaceSoft }),
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Chip label={t.active ? 'Enabled' : 'Disabled'} tone={t.active ? 'mint' : 'rose'} />
              <Chip label={`${t.seats} seats`} tone="neutral" />
            </View>
            <Text
              numberOfLines={1}
              style={{
                fontFamily: FONTS.displayExtra,
                fontSize: 25,
                color: t.active ? theme.content : theme.contentMuted,
              }}
            >
              {t.name}
            </Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => {
                const occ = (t.occupiedSeats || []).includes(n);
                return (
                  <View
                    key={n}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: occ ? theme.amberBg : theme.surfaceSoft,
                      borderWidth: 1,
                      borderColor: occ ? theme.amberBorder : theme.line,
                    }}
                  >
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: occ ? theme.amber : theme.contentMuted }}>
                      {n}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GhostButton small style={{ flex: 1 }} title="Edit" onPress={() => open({ edit: t }, t)} />
              <GhostButton
                small
                style={{ flex: 1 }}
                title={t.active ? 'Disable' : 'Enable'}
                onPress={() => run(() => staffApi.patch(`/admin/tables/${t.id}`, { active: !t.active }))}
              />
            </View>
          </GlassCard>
        ))}
        </View>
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
