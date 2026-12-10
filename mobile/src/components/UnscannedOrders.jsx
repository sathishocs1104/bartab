import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { staffApi } from '../lib/api';
import { layoutLabel, rupees, timeOf } from '../lib/format';
import { useLive } from '../context/StaffContext';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { useResponsive } from '../lib/responsive';
import { AppInput, Chip, GhostButton, GlassCard, Sheet } from './ui';

export default function UnscannedOrders({ tableId, waiterId, status, from, to }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [detail, setDetail] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);

  const load = useCallback(
    async (next = null) => {
      const id = ++request.current;
      if (status === 'ESCAPED' || status === 'PAID') {
        setRows([]);
        setCursor(null);
        setError('');
        return;
      }
      try {
        const qs = new URLSearchParams(
          Object.entries({
            tableId,
            waiterId,
            status,
            from,
            to,
            cursor: typeof next === 'string' ? next : '',
          }).filter(([, v]) => v)
        ).toString();
        const data = await staffApi.get(`/admin/bookings${qs ? `?${qs}` : ''}`);
        if (id !== request.current) return;
        const list = data.bookings || [];
        setRows((old) =>
          typeof next === 'string'
            ? [...old, ...list.filter((b) => !old.some((prev) => prev.id === b.id))]
            : list
        );
        setCursor(data.nextCursor || null);
        setDetail((old) => (old ? list.find((b) => b.id === old.id) || null : null));
        setError('');
      } catch (e) {
        if (id === request.current) setError(e.message);
      }
    },
    [tableId, waiterId, status, from, to]
  );

  useEffect(() => {
    load();
  }, [load]);

  useLive('tables:update', load);

  const close = async () => {
    if (!detail || busy || !reason.trim()) return;
    setBusy(true);
    try {
      await staffApi.post(`/admin/bookings/${detail.id}/close`, { reason: reason.trim() });
      setDetail(null);
      setReason('');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {error ? (
        <View style={{ borderRadius: 12, backgroundColor: theme.roseBg, borderWidth: 1, borderColor: theme.roseBorder, padding: 12 }}>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose }}>{error}</Text>
        </View>
      ) : null}

      {rows.length > 0 ? (
        <View style={{ gap: 10 }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontFamily: FONTS.displayBold, fontSize: 17, color: theme.content }}>
              Orders before customer scan
            </Text>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
              Placed orders appear here immediately. Customer confirmation is still pending.
            </Text>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
            {rows.map((b) => (
              <GlassCard key={b.id} style={{ width: r.colWidth(r.twoColOnTablet), gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 22, color: theme.content }}>{b.table}</Text>
                  <Chip
                    label={b.status === 'ACTIVE' ? 'Awaiting customer scan' : 'Closed · no payment recorded'}
                    tone={b.status === 'ACTIVE' ? 'amber' : 'neutral'}
                  />
                </View>

                <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: theme.content }}>
                  {layoutLabel(b.layout)} · {b.customerName || 'Guest'}
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                  {b.waiter} · {timeOf(b.createdAt)}
                </Text>
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content, marginVertical: 2 }}>
                  {(b.rounds || []).filter((round) => round.sentAt).length} placed round(s)
                </Text>

                <GhostButton
                  small
                  title="View rounds & status"
                  onPress={() => {
                    setDetail(b);
                    setReason('');
                  }}
                />
              </GlassCard>
            ))}
          </View>

          {cursor ? <GhostButton small title="Load more orders" onPress={() => load(cursor)} /> : null}
        </View>
      ) : null}

      <Sheet
        open={!!detail}
        onClose={() => {
          if (!busy) setDetail(null);
        }}
        title={detail ? `${detail.table} · Order details` : ''}
      >
        {detail ? (
          <View style={{ gap: 14 }}>
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: theme.contentMuted }}>
              {detail.waiter} · {detail.customerName || 'Guest'} · {layoutLabel(detail.layout)}
            </Text>

            {(detail.rounds || []).map((round) => (
              <View
                key={round.id}
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: theme.line,
                  backgroundColor: theme.surfaceSoft,
                  padding: 12,
                  gap: 6,
                }}
              >
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content }}>
                  Round {round.n} ·{' '}
                  {round.status === 'DRAFT'
                    ? 'Draft · not placed'
                    : detail.status === 'ACTIVE'
                      ? 'Placed · awaiting customer scan'
                      : 'Closed · not confirmed'}
                </Text>
                {round.sentAt ? (
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle }}>
                    Placed {timeOf(round.sentAt)}
                  </Text>
                ) : null}
                {(round.items || []).map((i) => (
                  <View
                    key={i.id}
                    style={{
                      marginTop: 6,
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                        {i.qty} × {i.name}
                      </Text>
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
                        {i.status === 'PENDING' ? 'Not confirmed' : i.status}
                        {i.note ? ` · ${i.note}` : ''}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontFamily: FONTS.sansSemi,
                        fontSize: 13.5,
                        color: theme.content,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {rupees(i.amount)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}

            {detail.closure ? (
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.contentMuted }}>
                Closed by {detail.closure.manager}: {detail.closure.reason}
              </Text>
            ) : null}

            {detail.status === 'ACTIVE' ? (
              <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 14 }}>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: theme.contentMuted }}>
                  Close only when the party has left or the order should stop. Seats will be freed and the QR will stop working. Orders stay in history; no payment is recorded.
                </Text>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                  Reason for closing
                </Text>
                <AppInput
                  multiline
                  maxLength={300}
                  value={reason}
                  onChangeText={setReason}
                  placeholder="e.g. Customer left before receiving the order"
                  style={{ minHeight: 80, textAlignVertical: 'top' }}
                />
                <Pressable
                  disabled={busy || !reason.trim()}
                  unstable_pressDelay={0}
                  onPress={close}
                  style={({ pressed }) => ({
                    minHeight: 48,
                    borderRadius: 14,
                    backgroundColor: '#DC2626',
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: busy || !reason.trim() ? 0.5 : pressed ? 0.9 : 1,
                  })}
                >
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: '#FFFFFF' }}>
                    {busy ? 'Closing…' : 'Close without payment'}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {error ? (
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.rose }}>{error}</Text>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </>
  );
}
