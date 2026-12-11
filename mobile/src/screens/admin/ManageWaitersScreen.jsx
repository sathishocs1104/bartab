import { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { useLive } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AppInput,
  AuroraBg,
  ErrorToast,
  GhostButton,
  GlassCard,
  GreenButton,
  PageHeader,
  PrimaryButton,
  Sheet,
  AppScrollView,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

export default function ManageWaitersScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [rows, setRows] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    return staffApi
      .get('/admin/waiters')
      .then((r) => setRows(r.waiters || []))
      .catch((e) => setErr(e.message));
  }, []);

  useLive('waiters:update', load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const open = (row = 'new') => {
    setEditing(row);
    setName(row.name || '');
    setPin('');
  };

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      setEditing(null);
      setPin('');
      await load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const validPin = /^\d{4}$/.test(pin) && !['0000', '1111', '1234', '9999', '123456', '000000'].includes(pin);

  const save = () => {
    if (!name.trim() || ((editing === 'new' || !!pin) && !validPin)) return;
    run(() =>
      editing === 'new'
        ? staffApi.post('/admin/waiters', { name: name.trim(), pin })
        : staffApi.patch(`/admin/waiters/${editing.id}`, { name: name.trim(), ...(pin && { pin }) })
    );
  };

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView
        keyboardShouldPersistTaps="always"
        contentContainerStyle={r.scrollContentStyle()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        <PageHeader
          title="Waiters"
          subtitle="Manage waiter logins and 4-digit PINs."
          right={<PrimaryButton small title="＋ Waiter" onPress={() => open()} />}
        />

        <AppInput placeholder="Search waiter…" value={q} onChangeText={setQ} style={{ minHeight: 36, paddingVertical: 6, borderRadius: 11, fontSize: 13.5 }} />

        {!rows.length ? (
          <GlassCard>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>
              Add your first waiter with a name and a 4-digit PIN.
            </Text>
          </GlassCard>
        ) : null}

        {rows
          .filter((r) => r.name.toLowerCase().includes(q.toLowerCase()))
          .map((r) => (
            <GlassCard key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 17, color: theme.content }}>{r.name}</Text>
                <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: r.active ? theme.mint : theme.contentMuted }}>
                  {r.active ? 'Active · can sign in' : 'Disabled · access blocked'}
                </Text>
              </View>
              <GhostButton small title="Edit / PIN" disabled={busy} onPress={() => open(r)} />
              {r.active ? (
                <GhostButton
                  small
                  danger
                  title="Disable"
                  disabled={busy}
                  onPress={() => run(() => staffApi.patch(`/admin/waiters/${r.id}`, { active: false }))}
                />
              ) : (
                <GreenButton
                  small
                  title="Enable"
                  disabled={busy}
                  onPress={() => run(() => staffApi.patch(`/admin/waiters/${r.id}`, { active: true }))}
                />
              )}
            </GlassCard>
          ))}
      </AppScrollView>

      <Sheet
        open={!!editing}
        onClose={() => {
          setEditing(null);
          setPin('');
        }}
        title={editing === 'new' ? 'Add waiter' : 'Edit waiter'}
      >
        <View style={{ gap: 12 }}>
          <AppInput placeholder="Login name (e.g. Ravi)" maxLength={40} value={name} onChangeText={setName} />
          <AppInput
            placeholder={editing === 'new' ? '4-digit PIN' : 'New PIN (optional)'}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
            value={pin}
            onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))}
            style={{ textAlign: 'center', fontSize: 22, letterSpacing: 8 }}
          />
          <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
            Avoid obvious PINs like 1234, 9999, or 0000.{editing !== 'new' ? ' Saving changes signs this waiter out.' : ''}
          </Text>
          <PrimaryButton
            title={busy ? 'Saving…' : editing === 'new' ? 'Create waiter login' : 'Save changes'}
            disabled={busy || !name.trim() || ((editing === 'new' || !!pin) && !validPin)}
            loading={busy}
            onPress={save}
          />
        </View>
      </Sheet>

      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
