import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { rupees } from '../../lib/format';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import { AppScrollView, AuroraBg, Chip, ErrorToast, GhostButton, GlassCard, PageHeader } from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

const TONE = (a) => {
  if (/DISPUTED|REJECTED|RESET|ESCAPED|REPORT/.test(a)) return 'rose';
  if (/CONFIRMED|APPROVED|CLOSED|STARTED/.test(a)) return 'mint';
  if (/VOID/.test(a)) return 'sky';
  return 'neutral';
};

function summary(l) {
  const d = l.data || {};
  return [
    d.name,
    d.from && d.to && `${d.from} → ${d.to}`,
    d.reason && `“${d.reason}”`,
    d.unpaidTotal !== undefined && `unpaid ₹${d.unpaidTotal / 100}`,
    d.manual && 'manual verify',
    d.note && `Note: ${d.note}`,
    d.qty && `×${d.qty}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export default function AuditLogScreen({ navigation, route }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [sessionId, setSessionId] = useState(route.params?.sessionId || '');
  const [logs, setLogs] = useState(null);
  const [report, setReport] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    setSessionId(route.params?.sessionId || '');
  }, [route.params?.sessionId]);

  const load = useCallback(async () => {
    try {
      const [logsRes, repRes] = await Promise.all([
        staffApi.get(`/admin/audit${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`),
        sessionId ? Promise.resolve(null) : staffApi.get('/admin/reports/waiters?days=7').catch(() => null),
      ]);
      setLogs(logsRes.logs || []);
      if (repRes) setReport(repRes);
    } catch (e) {
      setErr(e.message);
    }
  }, [sessionId]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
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
          title="Audit log"
          subtitle="Every status change, newest first."
          right={sessionId ? <GhostButton small title="Clear filter ✕" onPress={() => setSessionId('')} /> : null}
        />

        {report && !sessionId ? (
          <View style={{ gap: 10 }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', color: theme.contentMuted }}>
              Waiter report · last {report.days} days
            </Text>
            {report.waiters.map((w) => (
              <GlassCard key={w.id} borderColor={w.flagged ? theme.roseBorder : undefined} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: theme.content }}>{w.name}</Text>
                  {w.flagged ? <Chip label="Review" icon="warning-outline" tone="rose" /> : null}
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    [String(w.itemsAdded), 'items'],
                    [`${w.rejectRate}%`, 'rejected'],
                    [rupees(w.billed), 'billed'],
                    [String(w.voidRequests), 'voids'],
                    [String(w.escapedTabs), 'escaped'],
                    [String(w.manualVerifies), 'manual'],
                  ].map(([val, lbl]) => (
                    <View key={lbl} style={{ width: '31%', borderRadius: 12, backgroundColor: theme.surfaceSoft, padding: 8, alignItems: 'center' }}>
                      <Text style={{ fontFamily: FONTS.displayBold, fontSize: 15, color: theme.content }}>{val}</Text>
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 11, color: theme.contentMuted }}>{lbl}</Text>
                    </View>
                  ))}
                </View>
              </GlassCard>
            ))}
          </View>
        ) : null}

        {logs?.map((l) => (
          <GlassCard key={l.id} style={{ gap: 6, padding: 12 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.contentMuted }}>
                {new Date(l.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </Text>
              <Chip label={l.action} tone={TONE(l.action)} />
              <Chip label={l.actorType} tone="neutral" />
              {l.table ? <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.content }}>{l.table}</Text> : null}
            </View>
            {summary(l) ? (
              <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>{summary(l)}</Text>
            ) : null}
          </GlassCard>
        ))}

        {logs?.length === 0 ? (
          <GlassCard style={{ paddingVertical: 28, alignItems: 'center' }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>Nothing logged yet.</Text>
          </GlassCard>
        ) : null}
      </AppScrollView>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
