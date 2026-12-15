import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { displayDate, rupees } from '../../lib/format';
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
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestId = useRef(0);
  const [report, setReport] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    setSessionId(route.params?.sessionId || '');
  }, [route.params?.sessionId]);

  const loadReport = useCallback(() => {
    if (sessionId) return Promise.resolve();
    return staffApi
      .get('/admin/reports/waiters')
      .then(setReport)
      .catch(() => {});
  }, [sessionId]);

  const load = useCallback(
    async (cursor = null) => {
      if (typeof cursor !== 'string') cursor = null;
      setLoadingMore(true);
      const id = ++requestId.current;
      const qs = new URLSearchParams(Object.entries({ sessionId, cursor }).filter(([, v]) => v)).toString();
      try {
        const res = await staffApi.get(`/admin/audit${qs ? `?${qs}` : ''}`);
        if (id !== requestId.current) return;
        setLogs((current) =>
          cursor ? [...(current || []), ...res.logs.filter((l) => !(current || []).some((old) => old.id === l.id))] : res.logs
        );
        setNextCursor(res.nextCursor ?? null);
        setErr('');
      } catch (e) {
        if (id === requestId.current) {
          setErr(e.message);
          setLogs((cur) => cur ?? []);
        }
      } finally {
        if (id === requestId.current) setLoadingMore(false);
      }
    },
    [sessionId]
  );

  useEffect(() => {
    load();
    loadReport();
  }, [load, loadReport]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), loadReport()]);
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
              Waiter report · This week (Mon–Sun){report.range ? ` · ${displayDate(report.range.from)} — ${displayDate(report.range.to)}` : ''}
            </Text>
            {report.waiters.map((w) => (
              <GlassCard key={w.id} borderColor={w.flagged ? theme.roseBorder : undefined} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: theme.content }}>{w.name}</Text>
                  {w.flagged ? <Chip label="Review" icon="warning-outline" tone="rose" /> : null}
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {[
                    [String(w.itemsAdded), 'Items Sold', null],
                    [rupees(w.billed), 'Total Billed', 'accent'],
                    [`${w.rejectRate}%`, 'Customer Rejects', w.rejectRate >= 20 ? 'rose' : null],
                    [String(w.voidRequests), 'Void Requests', null],
                    [String(w.escapedTabs), 'Abscond Tabs', w.escapedTabs >= 2 ? 'rose' : null],
                    [String(w.manualVerifies), 'Manual Verifies', null],
                  ].map(([val, lbl, tone]) => (
                    <View
                      key={lbl}
                      style={{
                        width: '31.5%',
                        borderRadius: 12,
                        backgroundColor:
                          tone === 'rose'
                            ? theme.roseBg
                            : tone === 'accent'
                              ? theme.accentBg
                              : theme.surfaceSoft,
                        padding: 8,
                        alignItems: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: FONTS.displayBold,
                          fontSize: 15,
                          color:
                            tone === 'rose' ? theme.rose : tone === 'accent' ? theme.accent : theme.content,
                        }}
                      >
                        {val}
                      </Text>
                      <Text
                        style={{
                          fontFamily: FONTS.sans,
                          fontSize: 11,
                          color:
                            tone === 'rose' ? theme.rose : tone === 'accent' ? theme.accent : theme.contentMuted,
                          textAlign: 'center',
                        }}
                      >
                        {lbl}
                      </Text>
                    </View>
                  ))}
                </View>
              </GlassCard>
            ))}
          </View>
        ) : null}

        {logs === null ? (
          <GlassCard style={{ paddingVertical: 24, alignItems: 'center', gap: 8 }}>
            <ActivityIndicator size="small" color={theme.accent} />
            <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>Loading audit log…</Text>
          </GlassCard>
        ) : null}

        {logs?.map((l) => (
          <GlassCard key={l.id} style={{ gap: 6, padding: 12 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.contentMuted }}>
                {new Date(l.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </Text>
              <Chip label={l.action === 'SESSION_ESCAPED' ? 'SESSION_ABSCONDED' : l.action} tone={TONE(l.action)} />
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

        {nextCursor ? (
          <View style={{ alignItems: 'center', gap: 6, paddingVertical: 6 }}>
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12, color: theme.contentMuted }}>
              Showing {logs?.length || 0} logs
            </Text>
            <GhostButton
              small
              title={loadingMore ? 'Loading…' : 'Load more'}
              disabled={loadingMore}
              onPress={() => load(nextCursor)}
            />
          </View>
        ) : null}
      </AppScrollView>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
