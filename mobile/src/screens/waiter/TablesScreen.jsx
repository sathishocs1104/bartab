import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { staffApi } from '../../lib/api';
import { useLive, useStaff } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AppInput,
  AuroraBg,
  BookingTimer,
  Chip,
  ErrorToast,
  GhostButton,
  GlassCard,
  PageHeader,
  PrimaryButton,
  PulseGlowView,
  SelectSheet,
  Sheet,
  useGuardedPress,
  AppScrollView,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

const CountChip = ({ n, label, tone }) => (n > 0 ? <Chip label={`${n} ${label}`} tone={tone} /> : null);

export default function TablesScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const { staff, reconcileBillAlerts } = useStaff();
  const isWaiter = staff?.role === 'WAITER';
  const openBooking = useGuardedPress((bookingId) => navigation.navigate('BookingOrder', { bookingId }), !isWaiter, 500);

  const [tables, setTables] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [seating, setSeating] = useState(null);
  const [groups, setGroups] = useState([]);
  const [partySize, setPartySize] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await staffApi.get('/staff/tables');
      setTables(r.tables);
      reconcileBillAlerts(r.tables);
    } catch (e) {
      setErr(e.message);
    }
  }, [reconcileBillAlerts]);

  useLive('tables:update', load);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const activeBookingsOf = (t) => (t.bookings || []).filter((b) => b.session?.status !== 'CLOSED');
  const takenSeats = (t) => activeBookingsOf(t).flatMap((b) => b.seats || []);
  const tableOf = (id) => (tables || []).find((x) => x.id === id);
  const freeSeatsOf = (t, mine = []) =>
    Array.from({ length: t.seats }, (_, i) => i + 1).filter((n) => !takenSeats(t).includes(n) || mine.includes(n));

  const openSeating = (t) => {
    setSeating(t);
    setGroups([{ tableId: t.id, seats: [] }]);
    setPartySize('');
    setName('');
    setPhone('');
  };

  const toggleIn = (tableId, n) => {
    setGroups((gs) =>
      gs.map((g) =>
        g.tableId !== tableId
          ? g
          : {
              ...g,
              seats: g.seats.includes(n) ? g.seats.filter((x) => x !== n) : [...g.seats, n].sort((a, b) => a - b),
            }
      )
    );
  };

  const autoPick = (n) => {
    if (!n || !seating || !tables) return;
    const order = [seating, ...tables.filter((t) => t.id !== seating.id)];
    let left = n;
    const next = [];
    for (const t of order) {
      if (left <= 0) break;
      const take = freeSeatsOf(t).slice(0, left);
      if (take.length) {
        next.push({ tableId: t.id, seats: take });
        left -= take.length;
      }
    }
    setGroups(next.length ? next : [{ tableId: seating.id, seats: [] }]);
  };

  const pickedCount = groups.reduce((n, g) => n + g.seats.length, 0);
  const normalizedPhone = phone.trim().replace(/[\s-]/g, '');
  const validPhone = /^\d{10}$/.test(normalizedPhone);

  const seatGuests = async () => {
    if (busy || !pickedCount) return;
    if (!validPhone) {
      setErr('Enter a valid 10-digit customer mobile number');
      return;
    }
    setBusy(true);
    try {
      const used = groups.filter((g) => g.seats.length > 0);
      const [first, ...rest] = used;
      const r = await staffApi.post(`/staff/tables/${first.tableId}/bookings`, {
        seats: first.seats,
        extraTables: rest.length ? rest : undefined,
        partySize: partySize ? Number(partySize) : undefined,
        customerName: name.trim() || undefined,
        customerPhone: normalizedPhone,
      });
      setSeating(null);
      navigation.navigate('BookingOrder', { bookingId: r.id });
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const remainingTables = (tables || []).filter(
    (t) => !groups.some((g) => g.tableId === t.id) && freeSeatsOf(t).length > 0
  );

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView
        keyboardShouldPersistTaps="always"
        contentContainerStyle={r.scrollContentStyle()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        <PageHeader title="Tables" subtitle={isWaiter ? 'Seat guests and take their order.' : 'Live floor view.'} />

        {tables?.length === 0 ? (
          <GlassCard style={{ paddingVertical: 32, alignItems: 'center' }}>
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 15, color: theme.contentMuted }}>
              No tables yet. Ask the manager to add tables.
            </Text>
          </GlassCard>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
        {tables?.map((t, tIdx) => {
          const taken = takenSeats(t);
          const free = t.seats - taken.length;
          const sortedBookings = [...activeBookingsOf(t)].sort(
            (a, b) => Number(b.session?.status === 'BILLING') - Number(a.session?.status === 'BILLING')
          );
          const tableCardW = r.cardColumns === 1 ? r.innerWidth : r.colWidth(r.cardColumns);
          const cardInnerW = Math.max(200, tableCardW - 32);
          const multiBookings = sortedBookings.length > 1;
          const sessionCardW = multiBookings ? Math.max(185, Math.round(cardInnerW * 0.83)) : cardInnerW;

          return (
            <GlassCard key={t.id} delay={Math.min(tIdx * 45, 220)} style={{ width: r.colWidth(r.cardColumns), gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 30, color: theme.content }}>{t.name}</Text>
                <Chip label={free ? `${free} free` : 'Full'} tone={free ? 'mint' : 'amber'} />
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                <Text
                  style={{
                    fontFamily: FONTS.sansBold,
                    fontSize: 10.5,
                    letterSpacing: 0.8,
                    textTransform: 'uppercase',
                    color: theme.contentSubtle,
                    marginRight: 4,
                  }}
                >
                  Seats
                </Text>
                {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => {
                  const isTaken = taken.includes(n);
                  const seatBooking = isTaken ? sortedBookings.find((b) => (b.seats || []).includes(n)) : null;
                  const SeatTag = isWaiter && seatBooking ? Pressable : View;
                  return (
                    <SeatTag
                      key={n}
                      unstable_pressDelay={isWaiter && seatBooking ? 0 : undefined}
                      onPress={isWaiter && seatBooking ? () => openBooking(seatBooking.id) : undefined}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        borderRadius: 999,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        backgroundColor: isTaken ? theme.accentBg : theme.isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF',
                        borderWidth: 1,
                        borderColor: isTaken ? theme.accentBorder : theme.line,
                      }}
                    >
                      <View
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 999,
                          backgroundColor: isTaken ? theme.accent : theme.mint,
                        }}
                      />
                      <Text
                        style={{
                          fontFamily: FONTS.sansSemi,
                          fontSize: 11.5,
                          color: isTaken ? theme.accent : theme.contentMuted,
                        }}
                      >
                        {n}
                      </Text>
                    </SeatTag>
                  );
                })}
              </View>

              {sortedBookings.length > 0 ? (
                <View style={{ gap: 6 }}>
                  {multiBookings ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Ionicons name="swap-horizontal-outline" size={13} color={theme.accent} />
                        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 11.5, color: theme.accent }}>
                          {sortedBookings.length} sessions · swipe horizontally
                        </Text>
                      </View>
                    </View>
                  ) : null}

                  <ScrollView
                    horizontal={multiBookings}
                    scrollEnabled={multiBookings}
                    nestedScrollEnabled={multiBookings}
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="always"
                    decelerationRate="fast"
                    snapToInterval={multiBookings ? sessionCardW + 10 : undefined}
                    snapToAlignment="start"
                    contentContainerStyle={{
                      flexDirection: multiBookings ? 'row' : 'column',
                      gap: 10,
                      paddingVertical: 3,
                      paddingRight: multiBookings ? 4 : 0,
                    }}
                  >
                    {sortedBookings.map((b) => {
                      const isBilling = b.session?.status === 'BILLING';
                      return (
                        <PulseGlowView
                          key={b.id}
                          active={isBilling}
                          color={theme.amber}
                          borderRadius={18}
                          style={{ width: multiBookings ? sessionCardW : '100%' }}
                        >
                          <Pressable
                            unstable_pressDelay={0}
                            onPress={() => isWaiter && openBooking(b.id)}
                            style={({ pressed }) => ({
                              borderRadius: 18,
                              padding: 12,
                              gap: 8,
                              backgroundColor: isBilling ? theme.amberBg : theme.surfaceSoft,
                              borderWidth: 1,
                              borderColor: isBilling ? theme.amberBorder : theme.line,
                              transform: [{ scale: pressed && isWaiter ? 0.98 : 1 }],
                            })}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <Text
                                numberOfLines={1}
                                style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: theme.content, flex: 1 }}
                              >
                                Seat {b.seats.join(', ')}
                                {b.customerName ? ` · ${b.customerName}` : ''}
                              </Text>
                              <Chip
                                label={b.session ? (isBilling ? 'Bill req' : 'Open') : 'Not scanned'}
                                icon={b.session ? (isBilling ? 'receipt-outline' : 'ellipse-outline') : undefined}
                                tone={isBilling ? 'amber' : b.session ? 'mint' : 'neutral'}
                              />
                            </View>

                            {b.layout?.length > 1 ? (
                              <Chip
                                tone="accent"
                                icon="people-outline"
                                label={`${b.partySize ? `Party of ${b.partySize} · ` : ''}${b.layout.map((g) => g.table).join(' + ')}`}
                              />
                            ) : null}

                            <BookingTimer startedAt={b.createdAt} />

                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                              <CountChip n={b.draft} label="draft" tone="neutral" />
                              <CountChip n={b.awaitingScan} label="QR waiting" tone="accent" />
                              {b.session ? (
                                <>
                                  <CountChip n={b.session.counts.PENDING} label="pending" tone="amber" />
                                  <CountChip n={b.session.counts.DISPUTED} label="disputed" tone="rose" />
                                  <CountChip n={b.session.counts.VOID_REQUESTED} label="void?" tone="sky" />
                                  <CountChip n={b.session.counts.CONFIRMED} label="delivered" tone="mint" />
                                </>
                              ) : null}
                            </View>
                          </Pressable>
                        </PulseGlowView>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {isWaiter ? (
                <PrimaryButton title="Seat guests" icon="add-outline" disabled={!free} style={{ width: '100%', maxWidth: '100%' }} onPress={() => openSeating(t)} />
              ) : null}
            </GlassCard>
          );
        })}
        </View>
      </AppScrollView>

      <Sheet
        open={!!seating}
        onClose={() => setSeating(null)}
        title="Seat guests"
        footer={
          <PrimaryButton
            loading={busy}
            disabled={busy || !pickedCount || !validPhone}
            style={{ width: '100%', maxWidth: '100%' }}
            title={
              busy
                ? 'Seating…'
                : !pickedCount
                  ? 'Pick seats to continue'
                  : !validPhone
                    ? 'Enter mobile number to continue'
                    : `Seat guests · ${pickedCount} seat${pickedCount > 1 ? 's' : ''}`
            }
            onPress={seatGuests}
          />
        }
      >
        {seating ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <AppInput
                style={{ flex: 1, minHeight: 46 }}
                keyboardType="number-pad"
                placeholder="No.Guests (optional)"
                maxLength={3}
                value={partySize}
                onChangeText={(v) => setPartySize(v.replace(/\D/g, '').slice(0, 3))}
              />
              <GhostButton
                small
                title="Auto-pick"
                disabled={!partySize}
                onPress={() => autoPick(Number(partySize))}
              />
            </View>

            {groups.map((g, idx) => {
              const t = tableOf(g.tableId);
              if (!t) return null;
              return (
                <View
                  key={g.tableId}
                  style={{
                    borderRadius: 18,
                    padding: 12,
                    backgroundColor: theme.surfaceSoft,
                    borderWidth: 1,
                    borderColor: theme.line,
                    gap: 10,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="grid-outline" size={16} color={theme.content} />
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: theme.content }}>{t.name}</Text>
                    </View>
                    {idx > 0 ? (
                      <Pressable onPress={() => setGroups((gs) => gs.filter((x) => x.tableId !== g.tableId))}>
                        <Ionicons name="close-outline" size={22} color={theme.rose} />
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => {
                      const busySeat = takenSeats(t).includes(n);
                      const on = g.seats.includes(n);
                      return (
                        <Pressable
                          key={n}
                          disabled={busySeat || busy}
                          unstable_pressDelay={0}
                          hitSlop={6}
                          onPress={() => {
                            Haptics.selectionAsync().catch(() => {});
                            toggleIn(g.tableId, n);
                          }}
                          style={({ pressed }) => ({
                            width: 48,
                            height: 48,
                            borderRadius: 12,
                            overflow: 'hidden',
                            borderWidth: 1,
                            borderColor: busySeat ? theme.line : on ? 'transparent' : theme.glassBorder,
                            backgroundColor: busySeat ? theme.surfaceSoft : on ? theme.accentSolid : theme.inputBg,
                            opacity: busySeat ? 0.35 : 1,
                            alignItems: 'center',
                            justifyContent: 'center',
                            transform: [{ scale: pressed && !busySeat ? 0.92 : 1 }],
                          })}
                        >
                          <LinearGradient
                            pointerEvents="none"
                            colors={theme.selectedGradient}
                            style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              right: 0,
                              bottom: 0,
                              opacity: on ? 1 : 0,
                            }}
                          />
                          <Text
                            style={{
                              fontFamily: FONTS.sansBold,
                              fontSize: 15,
                              color: busySeat ? theme.contentSubtle : on ? '#FFFFFF' : theme.content,
                              textDecorationLine: busySeat ? 'line-through' : 'none',
                            }}
                          >
                            {on ? `${n} ✓` : n}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}

            {remainingTables.length > 0 ? (
              <SelectSheet
                label="Add another table"
                placeholder="＋ Another table"
                value=""
                options={remainingTables.map((t) => ({
                  value: t.id,
                  label: t.name,
                  hint: `${freeSeatsOf(t).length} free`,
                }))}
                onChange={(id) => id && setGroups((gs) => [...gs, { tableId: id, seats: [] }])}
              />
            ) : null}

            <AppInput
              placeholder="Customer name (optional)"
              value={name}
              onChangeText={setName}
              style={{ minHeight: 46 }}
            />
            <AppInput
              placeholder="10-digit mobile number"
              keyboardType="phone-pad"
              maxLength={10}
              value={phone}
              onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))}
              style={{ minHeight: 46 }}
            />
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
              Enter a 10-digit mobile number ({phone.length}/10).
            </Text>
          </View>
        ) : null}
      </Sheet>

      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
