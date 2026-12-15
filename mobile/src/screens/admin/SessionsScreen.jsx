import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { staffApi } from '../../lib/api';
import { dateInIndia, dateOf, layoutLabel, rupees, timeOf } from '../../lib/format';
import { useLive, useStaff } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AppInput,
  AuroraBg,
  Chip,
  DatePickerField,
  ErrorToast,
  ForestPillButton,
  GhostButton,
  GlassCard,
  PageHeader,
  PrimaryButton,
  SelectSheet,
  Sheet,
  AppScrollView,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';
import BillCharges from '../../components/BillCharges';
import PrintBillSheet from '../../components/PrintBillSheet';
import UnscannedOrders from '../../components/UnscannedOrders';

const TONE = { OPEN: 'amber', BILLING: 'sky', PAID: 'mint', CLOSED: 'neutral', ESCAPED: 'rose' };
const sessionKey = (s) =>
  s.paymentMethod === 'ESCAPED' ? 'ESCAPED' : s.status === 'CLOSED' ? (s.paymentMethod ? 'PAID' : 'CLOSED') : s.status;
const FLAG_TEXT = {
  REPEAT_OWNER_DEVICE: 'Same phone started 3+ tabs recently',
  FAST_CONFIRM: 'Round confirmed within seconds',
};

function getSessionCardTone(key, isDark) {
  switch (key) {
    case 'OPEN':
      return {
        bg: isDark ? '#271C0B' : '#FFFBEB',
        border: isDark ? 'rgba(245, 158, 11, 0.40)' : '#FDE68A',
      };
    case 'BILLING':
      return {
        bg: isDark ? '#0C1F33' : '#F0F9FF',
        border: isDark ? 'rgba(14, 165, 233, 0.36)' : '#BAE6FD',
      };
    case 'PAID':
      return {
        bg: isDark ? '#0A241D' : '#ECFDF5',
        border: isDark ? 'rgba(16, 185, 129, 0.36)' : '#A7F3D0',
      };
    case 'ESCAPED':
      return {
        bg: isDark ? '#2B121C' : '#FFF1F2',
        border: isDark ? 'rgba(244, 63, 94, 0.38)' : '#FECDD3',
      };
    default:
      return {
        bg: isDark ? '#12152E' : '#FFFFFF',
        border: undefined,
      };
  }
}

export default function SessionsScreen({ navigation, route }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const { dismissBillAlert } = useStaff();
  const initialSessionId = route.params?.sessionId || '';

  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [rows, setRows] = useState(null);
  const [tables, setTables] = useState([]);
  const [waiters, setWaiters] = useState([]);
  const [fWaiter, setFWaiter] = useState(() => route.params?.waiterId || '');
  const [fTable, setFTable] = useState('');
  const [fStatus, setFStatus] = useState(() => (initialSessionId ? '' : 'ACTIVE'));
  const [fFrom, setFFrom] = useState(() => (initialSessionId ? '' : route.params?.from ?? dateInIndia()));
  const [fTo, setFTo] = useState(() => (initialSessionId ? '' : route.params?.to ?? dateInIndia()));

  useEffect(() => {
    if (route.params?.waiterId !== undefined) setFWaiter(route.params.waiterId || '');
    if (route.params?.from !== undefined) setFFrom(route.params.from || '');
    if (route.params?.to !== undefined) setFTo(route.params.to || '');
  }, [route.params?.waiterId, route.params?.from, route.params?.to]);

  const [detail, setDetail] = useState(null);
  const [verifyBatch, setVerifyBatch] = useState(null);
  const [verifyReason, setVerifyReason] = useState('');
  const [esc, setEsc] = useState(null);
  const [escReason, setEscReason] = useState('');
  const [paying, setPaying] = useState(null);
  const [reset, setReset] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [reason, setReason] = useState('');
  const [printId, setPrintId] = useState(null);

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const requestId = useRef(0);

  const validDates =
    (!fFrom || /^\d{4}-\d{2}-\d{2}$/.test(fFrom)) &&
    (!fTo || /^\d{4}-\d{2}-\d{2}$/.test(fTo)) &&
    (!fFrom || !fTo || fFrom <= fTo);

  const load = useCallback(
    async (cursor = null) => {
      if (!validDates) return;
      if (typeof cursor !== 'string') cursor = null;
      setLoadingMore(true);
      const id = ++requestId.current;
      const qs = new URLSearchParams(
        Object.entries({
          cursor,
          sessionId: initialSessionId,
          waiterId: fWaiter,
          tableId: fTable,
          status: fStatus === 'ESCAPED' ? '' : fStatus,
          payment: fStatus === 'ESCAPED' ? 'ESCAPED' : '',
          from: fFrom,
          to: fTo,
        }).filter(([, v]) => v)
      ).toString();
      try {
        const res = await staffApi.get(`/admin/sessions${qs ? `?${qs}` : ''}`);
        if (id === requestId.current) {
          setRows((current) =>
            cursor
              ? [...(current || []), ...res.sessions.filter((s) => !(current || []).some((old) => old.id === s.id))]
              : res.sessions
          );
          setNextCursor(res.nextCursor);
          setErr('');
        }
      } catch (e) {
        if (id === requestId.current) setErr(e.message);
      } finally {
        if (id === requestId.current) setLoadingMore(false);
      }
    },
    [initialSessionId, fWaiter, fTable, fStatus, fFrom, fTo, validDates]
  );

  useEffect(() => {
    staffApi
      .get('/admin/tables')
      .then((r) => setTables(r.tables || []))
      .catch(() => {});
  }, []);

  useLive('waiters:update', () =>
    staffApi
      .get('/admin/waiters')
      .then((r) => setWaiters(r.waiters || []))
      .catch((e) => setErr(e.message))
  );
  useLive('tables:update', load);

  useEffect(() => {
    if (initialSessionId) {
      staffApi
        .get(`/admin/sessions/${initialSessionId}/bill`)
        .then(setDetail)
        .catch((e) => setErr(e.message));
    }
  }, [initialSessionId]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const openBill = (s) =>
    staffApi
      .get(`/admin/sessions/${s.id}/bill`)
      .then(setDetail)
      .catch((e) => setErr(e.message));

  const submitOverrideVerify = async () => {
    if (!verifyBatch || verifyReason.trim().length < 3) return;
    setBusy(true);
    try {
      await staffApi.post(`/admin/rounds/${verifyBatch.id}/verify`, { reason: verifyReason.trim() });
      setVerifyBatch(null);
      setVerifyReason('');
      await openBill(detail.session);
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const markEscaped = async () => {
    setBusy(true);
    try {
      await staffApi.post(`/admin/sessions/${esc.id}/escaped`, { reason: escReason.trim() });
      dismissBillAlert(esc.id);
      setEsc(null);
      await load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const closeSession = async (method) => {
    setBusy(true);
    try {
      await staffApi.post(`/admin/sessions/${paying.id}/close`, { method });
      dismissBillAlert(paying.id);
      setPaying(null);
      await load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const doReset = async () => {
    setBusy(true);
    try {
      await staffApi.post(`/admin/sessions/${reset.id}/reset`, { reason });
      dismissBillAlert(reset.id);
      setReset(null);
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
        <PageHeader
          title="Sales"
          subtitle="Mark paid to close. Reset force-closes a stuck tab (items kept, reason logged)."
          right={
            initialSessionId ? (
              <GhostButton small title="← Dashboard" onPress={() => navigation.navigate('Dashboard')} />
            ) : null
          }
        />

        <GlassCard style={{ gap: 6, padding: 10 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <View style={{ flex: 1 }}>
              <SelectSheet
                compact
                label="Waiter"
                value={fWaiter}
                options={[
                  { value: '', label: 'All waiters' },
                  ...waiters.map((w) => ({ value: w.id, label: w.name + (w.active ? '' : ' (disabled)') })),
                ]}
                onChange={setFWaiter}
              />
            </View>
            <View style={{ flex: 1 }}>
              <SelectSheet
                compact
                label="Table"
                value={fTable}
                options={[{ value: '', label: 'All tables' }, ...tables.map((t) => ({ value: t.id, label: t.name }))]}
                onChange={setFTable}
              />
            </View>
          </View>

          <SelectSheet
            compact
            label="Status"
            value={fStatus}
            options={[
              { value: '', label: 'Any status' },
              { value: 'ACTIVE', label: 'Active' },
              { value: 'PAID', label: 'Paid' },
              { value: 'ESCAPED', label: 'Abscond' },
            ]}
            onChange={setFStatus}
          />

          <View style={{ flexDirection: 'row', gap: 6 }}>
            <DatePickerField
              label="From date"
              placeholder="From date"
              value={fFrom}
              maxDate={fTo || undefined}
              allowClear
              style={{ flex: 1 }}
              onChange={(next) => {
                setFFrom(next);
                if (next && fTo && next > fTo) setFTo(next);
              }}
            />
            <DatePickerField
              label="To date"
              placeholder="To date"
              value={fTo}
              minDate={fFrom || undefined}
              allowClear
              style={{ flex: 1 }}
              onChange={(next) => {
                setFTo(next);
                if (next && fFrom && next < fFrom) setFFrom(next);
              }}
            />
          </View>
        </GlassCard>

        {!initialSessionId ? (
          <UnscannedOrders tableId={fTable} waiterId={fWaiter} status={fStatus} from={fFrom} to={fTo} />
        ) : null}

        {rows?.length === 0 ? (
          <GlassCard style={{ paddingVertical: 28, alignItems: 'center' }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>
              No sales match these filters.
            </Text>
          </GlassCard>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
        {rows?.map((s) => {
          const key = sessionKey(s);
          const statusLabel =
            key === 'ESCAPED'
              ? 'Abscond'
              : key === 'PAID'
                ? 'Paid'
                : key === 'CLOSED'
                  ? 'Closed'
                  : key === 'BILLING'
                    ? 'Billing'
                    : 'Active';
          const cardTone = getSessionCardTone(key, theme.isDark);
          return (
          <GlassCard
            key={s.id}
            borderColor={cardTone.border}
            style={{ width: r.colWidth(r.twoColOnTablet), gap: 7, padding: 12, backgroundColor: cardTone.bg }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 22, color: theme.content }}>{s.table}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Chip label={statusLabel} tone={TONE[key] || 'neutral'} />
                <Pressable
                  unstable_pressDelay={0}
                  accessibilityLabel={`Delete ${s.table} session`}
                  onPress={() => setDeleting(s)}
                  style={({ pressed }) => ({
                    width: 32,
                    height: 32,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: theme.roseBorder,
                    backgroundColor: theme.roseBg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: [{ scale: pressed ? 0.92 : 1 }],
                  })}
                >
                  <Ionicons name="close-outline" size={16} color={theme.rose} />
                </Pressable>
              </View>
            </View>

            {s.flags?.length > 0 || s.reports > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {(s.flags || []).map((f) => (
                  <Chip key={f} label={FLAG_TEXT[f] || f} icon="warning-outline" tone="amber" />
                ))}
                {s.reports > 0 ? (
                  <Chip label={`${s.reports} customer report${s.reports > 1 ? 's' : ''}`} icon="flag-outline" tone="rose" />
                ) : null}
              </View>
            ) : null}

            <View style={{ gap: 4 }}>
              <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: theme.contentMuted }}>
                {s.layout?.length ? layoutLabel(s.layout) : `${s.table} · Seats ${s.seats.join(', ') || '—'}`}
                {s.partySize ? ` · ${s.partySize} guests` : ''}
                {s.sponsorPays ? ' · sponsor' : ''} · {s.members} members
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="calendar-outline" size={13} color={theme.contentMuted} />
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>{dateOf(s.createdAt)}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="time-outline" size={13} color={theme.contentMuted} />
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
                    {timeOf(s.createdAt)} – {s.closedAt ? timeOf(s.closedAt) : 'Ongoing'}
                  </Text>
                </View>
              </View>
            </View>

            {s.customerName || s.customerPhone ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="person-outline" size={14} color={theme.content} />
                  <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: theme.content }}>
                    {s.customerName || 'Guest'}
                  </Text>
                </View>
                {s.customerPhone ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="call-outline" size={14} color={theme.contentMuted} />
                    <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: theme.content }}>
                      {s.customerPhone}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
              <View>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.6, color: theme.contentSubtle }}>
                  Item subtotal
                </Text>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 20, color: theme.content }}>
                  {rupees(s.totals.confirmedTotal)}
                </Text>
              </View>

              {s.status === 'CLOSED' && s.paymentMethod === 'ESCAPED' ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11.5, color: theme.rose }}>Abscond · unpaid</Text>
                  <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 21, color: theme.rose }}>
                    {rupees(s.unpaidTotal || 0)}
                  </Text>
                </View>
              ) : null}

              {s.status === 'CLOSED' && s.paymentMethod && s.paymentMethod !== 'ESCAPED' ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 11.5, color: theme.mint }}>
                    Paid · {s.paymentMethod.replace('_', ' ')}
                  </Text>
                  <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 21, color: theme.mint }}>
                    {rupees(s.paidTotal)}
                  </Text>
                </View>
              ) : null}
            </View>

            {s.totals.pendingCount > 0 || s.unresolved > 0 ? (
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.amber }}>
                {[s.totals.pendingCount > 0 && `${s.totals.pendingCount} pending`, s.unresolved > 0 && `${s.unresolved} unresolved`]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ) : null}

            <View style={{ gap: 6, marginTop: 'auto', paddingTop: 2 }}>
              {s.status === 'BILLING' ? (
                <ForestPillButton
                  title={s.unresolved ? 'Resolve disputes first' : 'Record payment & close'}
                  icon={s.unresolved ? 'alert-circle-outline' : 'checkmark-outline'}
                  disabled={s.unresolved > 0}
                  onPress={() => setPaying(s)}
                />
              ) : null}
              {s.status !== 'CLOSED' ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <GhostButton
                    small
                    danger
                    style={{ flex: 1 }}
                    title="Customer abscond"
                    icon="log-out-outline"
                    onPress={() => {
                      setEsc(s);
                      setEscReason('');
                    }}
                  />
                  <GhostButton
                    small
                    style={{ flex: 1 }}
                    title="Reset session"
                    onPress={() => {
                      setReset(s);
                      setReason('');
                    }}
                  />
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <GhostButton
                  small
                  style={{ flex: 1 }}
                  title="View bill"
                  icon="receipt-outline"
                  onPress={() => openBill(s)}
                />
                <GhostButton
                  small
                  style={{ flex: 1 }}
                  title="Audit trail"
                  icon="search-outline"
                  onPress={() => navigation.navigate('AuditLog', { sessionId: s.id })}
                />
              </View>
            </View>
          </GlassCard>
          );
        })}
        </View>

        {nextCursor ? (
          <View style={{ alignItems: 'center', gap: 6, paddingVertical: 4 }}>
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12, color: theme.contentMuted }}>
              Showing {rows?.length || 0} sales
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

      <Sheet
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `Bill · ${detail.session.layout?.length ? layoutLabel(detail.session.layout) : detail.session.table}` : ''}
      >
        {detail ? (
          <View style={{ gap: 12 }}>
            <PrimaryButton title="Print bill" icon="print-outline" onPress={() => setPrintId(detail.session.id)} />

            {detail.flags?.length > 0 || detail.reports > 0 ? (
              <View
                style={{
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: theme.amberBorder,
                  backgroundColor: theme.amberBg,
                  padding: 12,
                  gap: 4,
                }}
              >
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.amber }}>Needs a look</Text>
                {(detail.flags || []).map((f) => (
                  <Text key={f} style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.content }}>
                    ⚠ {FLAG_TEXT[f] || f}
                  </Text>
                ))}
                {detail.reports > 0 ? (
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.content }}>
                    🚩 {detail.reports} report(s) from customers at this table — see the audit trail for notes.
                  </Text>
                ) : null}
              </View>
            ) : null}

            <View style={{ borderRadius: 14, backgroundColor: theme.surfaceSoft, padding: 12, gap: 4 }}>
              {detail.session.customerName || detail.session.customerPhone ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
                  {detail.session.customerName ? `${detail.session.customerName} ` : ''}
                  {detail.session.customerPhone ? `· ${detail.session.customerPhone}` : ''}
                </Text>
              ) : null}
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                Opened {timeOf(detail.session.createdAt)}
                {detail.session.closedAt ? ` · Closed ${timeOf(detail.session.closedAt)}` : ''}
              </Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                Status:{' '}
                {detail.session.paymentMethod === 'ESCAPED'
                  ? 'Abscond'
                  : detail.session.status === 'CLOSED'
                    ? detail.session.paymentMethod
                      ? 'Paid'
                      : 'Closed'
                    : detail.session.status === 'BILLING'
                      ? 'Billing'
                      : 'Active'}
                {detail.session.paymentMethod && detail.session.paymentMethod !== 'ESCAPED'
                  ? ` · paid by ${detail.session.paymentMethod.replace('_', ' ').toLowerCase()}`
                  : ''}{' '}
                · {detail.session.members.join(', ') || '—'}
              </Text>
            </View>

            <View style={{ borderRadius: 14, backgroundColor: theme.surfaceSoft, padding: 12, gap: 8 }}>
              {(detail.bill.rounds || []).map((round) => (
                <View key={round.id || round.name} style={{ gap: 4 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>{round.name}</Text>
                  {round.lines.map((line, lineIdx) => (
                    <View key={`${line.name}-${line.price}-${line.offer?.id || lineIdx}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted, flex: 1 }}>
                        {line.qty} × {line.name}
                        {line.offer?.label ? ` · ${line.offer.label}` : ''}
                      </Text>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.content }}>
                        {rupees(line.amount)}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
              <View style={{ borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 8 }}>
                <BillCharges bill={detail.bill} />
              </View>
              <View style={{ borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 8, flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16, color: theme.content }}>
                  {detail.session.paymentMethod === 'ESCAPED' ? 'Unpaid (abscond)' : 'Bill total'}
                </Text>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16, color: detail.session.paymentMethod === 'ESCAPED' ? theme.rose : theme.content }}>
                  {rupees(detail.session.paymentMethod === 'ESCAPED' ? detail.session.unpaidTotal : detail.session.paidTotal ?? detail.bill.total)}
                </Text>
              </View>
            </View>

            {detail.notBilled?.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12.5, color: theme.amber }}>Not on the bill</Text>
                {detail.notBilled.map((i, k) => (
                  <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.content, flex: 1 }}>
                      {i.qty} × {i.name}
                    </Text>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                      {i.status.replace('_', ' ').toLowerCase()}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: theme.contentMuted, textTransform: 'uppercase' }}>
                Rounds
              </Text>
              {detail.batches.map((b) => (
                <View key={b.n} style={{ borderRadius: 14, backgroundColor: theme.surfaceSoft, padding: 12, gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                      Round {b.n} · {timeOf(b.claimedAt)} {b.verifiedAt ? '· ✓ verified' : ''}
                    </Text>
                    {!b.verifiedAt && ['OPEN', 'BILLING'].includes(detail.session.status) ? (
                      <GhostButton
                        small
                        title="Override verify"
                        onPress={() => {
                          setVerifyBatch(b);
                          setVerifyReason('');
                        }}
                      />
                    ) : null}
                  </View>
                  {b.items.map((i, k) => (
                    <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted, flex: 1 }}>
                        {i.qty} × {i.name}
                        {i.note ? ` (${i.note})` : ''} · {i.by}
                      </Text>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.content }}>
                        {i.status.replace('_', ' ').toLowerCase()}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </Sheet>

      <PrintBillSheet sessionId={printId} open={!!printId} onClose={() => setPrintId(null)} />

      <Sheet open={!!verifyBatch} onClose={() => setVerifyBatch(null)} title="Override verify round">
        <View style={{ gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
            Reason (e.g. customer phone lost). Normally the waiter scans the customer code.
          </Text>
          <AppInput placeholder="Reason (min 3 chars)" value={verifyReason} onChangeText={setVerifyReason} />
          <PrimaryButton
            title="Verify round"
            disabled={busy || verifyReason.trim().length < 3}
            onPress={submitOverrideVerify}
          />
        </View>
      </Sheet>

      <Sheet open={!!esc} onClose={() => setEsc(null)} title={esc ? `Customer abscond · ${esc.table}` : ''}>
        <View style={{ gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
            Closes the tab and frees seats. Confirmed items {esc ? rupees(esc.totals.confirmedTotal) : ''} logged as unpaid.
          </Text>
          <AppInput placeholder="Reason (required)" value={escReason} onChangeText={setEscReason} />
          <GhostButton danger title="Close as unpaid" disabled={busy || escReason.trim().length < 3} onPress={markEscaped} />
        </View>
      </Sheet>

      <Sheet open={!!paying} onClose={() => setPaying(null)} title={paying ? `Record payment · ${paying.table}` : ''}>
        <View style={{ gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 15, color: theme.content }}>
            Amount due: {paying ? rupees(paying.totals.confirmedTotal) : ''}. How did they pay?
          </Text>
          {[
            ['CASH', 'Cash', 'cash-outline'],
            ['UPI', 'UPI', 'phone-portrait-outline'],
            ['CARD', 'Card', 'card-outline'],
          ].map(([m, label, iconName]) => (
            <GhostButton key={m} title={label} icon={iconName} disabled={busy} onPress={() => closeSession(m)} />
          ))}
        </View>
      </Sheet>

      <Sheet open={!!reset} onClose={() => setReset(null)} title={reset ? `Reset ${reset.table}` : ''}>
        <View style={{ gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
            The tab closes and the table becomes free. A reason is required.
          </Text>
          <AppInput placeholder="Reason (required)" value={reason} onChangeText={setReason} />
          <GhostButton danger title="Reset session" disabled={busy || !reason.trim()} onPress={doReset} />
        </View>
      </Sheet>

      <Sheet
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={deleting ? `Delete ${deleting.table} session?` : ''}
      >
        <View style={{ gap: 12 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: 10,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: theme.roseBorder,
              backgroundColor: theme.roseBg,
              padding: 12,
            }}
          >
            <Ionicons name="warning-outline" size={18} color={theme.rose} style={{ marginTop: 2 }} />
            <Text style={{ flex: 1, fontFamily: FONTS.sansMedium, fontSize: 13.5, lineHeight: 20, color: theme.rose }}>
              Warning: This permanently deletes this session, its orders, and its bill record. Only use this to remove test sessions.
            </Text>
          </View>

          {deleting ? (
            <View
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: theme.line,
                backgroundColor: theme.surfaceSoft,
                padding: 12,
                gap: 4,
              }}
            >
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: theme.content }}>
                {deleting.table} · {deleting.status}
              </Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
                {deleting.customerName || 'Guest'}
                {deleting.customerPhone ? ` · ${deleting.customerPhone}` : ''} ·{' '}
                {rupees(deleting.paidTotal ?? deleting.totals.confirmedTotal)}
              </Text>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <GhostButton style={{ flex: 1 }} title="Cancel" disabled={busy} onPress={() => setDeleting(null)} />
            <Pressable
              unstable_pressDelay={0}
              disabled={busy || !deleting}
              onPress={async () => {
                if (!deleting || busy) return;
                setBusy(true);
                try {
                  await staffApi.del(`/admin/sessions/${deleting.id}`);
                  dismissBillAlert(deleting.id);
                  setDeleting(null);
                  await load();
                } catch (e) {
                  setErr(e.message);
                }
                setBusy(false);
              }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 48,
                borderRadius: 999,
                backgroundColor: '#DC2626',
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 14,
                opacity: busy || !deleting ? 0.45 : 1,
                transform: [{ scale: pressed && !busy ? 0.98 : 1 }],
              })}
            >
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: '#FFFFFF' }}>
                {busy ? 'Deleting…' : 'Delete permanently'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Sheet>

      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
