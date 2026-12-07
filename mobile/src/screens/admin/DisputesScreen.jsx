import { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { staffApi } from '../../lib/api';
import { iconFor, rupees, timeOf } from '../../lib/format';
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

export default function DisputesScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [rows, setRows] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    return staffApi
      .get('/admin/disputes')
      .then((r) => setRows(r.disputes || []))
      .catch((e) => setErr(e.message));
  }, []);

  useLive('disputes:update', load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const submit = async () => {
    setBusy(true);
    try {
      await staffApi.post(`/admin/items/${target.item.id}/resolve`, {
        toStatus: target.toStatus,
        reason,
      });
      setTarget(null);
      setReason('');
      await load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView
        keyboardShouldPersistTaps="always"
        contentContainerStyle={r.scrollContentStyle()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        <PageHeader title="Disputes" subtitle="Only a manager can settle these. Reason is logged." />

        {rows?.length === 0 ? (
          <GlassCard style={{ paddingVertical: 32, alignItems: 'center' }}>
            <Ionicons name="checkmark-done-circle-outline" size={40} color={theme.mint} />
            <Text style={{ marginTop: 8, fontFamily: FONTS.sansMedium, fontSize: 15, color: theme.contentMuted }}>
              No open disputes
            </Text>
          </GlassCard>
        ) : null}

        {rows?.map((d) => (
          <GlassCard key={d.id} borderColor={theme.roseBorder} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <Text style={{ fontSize: 28, lineHeight: 32, marginTop: 1, color: theme.content }}>{iconFor(d.name, d.type)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 17, color: theme.content }}>
                  {d.qty} × {d.name}
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                  Table {d.table} · {timeOf(d.createdAt)}
                  {d.offer?.label ? ` · ${d.offer.label}` : ''}
                </Text>
              </View>
              <Text style={{ fontFamily: FONTS.displayBold, fontSize: 17, color: theme.content }}>
                {rupees(d.amount ?? d.price * d.qty)}
              </Text>
            </View>

            {d.waiterNote ? (
              <View style={{ borderRadius: 12, backgroundColor: theme.surfaceSoft, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="create-outline" size={15} color={theme.content} />
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.content, flex: 1 }}>
                  Waiter: {d.waiterNote}
                </Text>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GreenButton
                small
                style={{ flex: 1 }}
                title="Charge it"
                onPress={() => {
                  setTarget({ item: d, toStatus: 'CONFIRMED' });
                  setReason('');
                }}
              />
              <GhostButton
                small
                danger
                style={{ flex: 1 }}
                title="Void it"
                onPress={() => {
                  setTarget({ item: d, toStatus: 'VOIDED' });
                  setReason('');
                }}
              />
            </View>
          </GlassCard>
        ))}
      </AppScrollView>

      <Sheet
        open={!!target}
        onClose={() => setTarget(null)}
        title={target ? `${target.toStatus === 'CONFIRMED' ? 'Charge' : 'Void'}: ${target.item.name}` : ''}
      >
        <View style={{ gap: 12 }}>
          <AppInput placeholder="Reason (required)" value={reason} onChangeText={setReason} />
          <PrimaryButton title="Resolve" disabled={busy || !reason.trim()} loading={busy} onPress={submit} />
        </View>
      </Sheet>

      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
