import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ImageBackground, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { staffApi } from '../../lib/api';
import { occupiedSeats, freeSeats, pickGuestSeats, normalizeGuestPhone } from '../../lib/seating';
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
  PrimaryButton,
  PulseGlowView,
  SelectSheet,
  Sheet,
  useGuardedPress,
  AppScrollView,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';
import { TableIllustration } from '../../components/TableArt';

const LOUNGE_BG = require('../../../assets/restaurant-lounge.webp');
const CountChip = ({ n, label, tone }) => (n > 0 ? <Chip label={`${n} ${label}`} tone={tone} /> : null);

function SessionPages({ tableName, count, stepWidth, children }) {
  const { theme } = useTheme();
  const railRef = useRef(null);
  const offsetRef = useRef(0);
  const multiple = count > 1;

  const move = (direction) => {
    const next = Math.max(0, offsetRef.current + direction * stepWidth);
    railRef.current?.scrollTo({ x: next, animated: true });
  };

  return (
    <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36, gap: 8 }}>
        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 11.5, color: theme.contentMuted }}>
          {count} {multiple ? 'sessions · Swipe to view' : 'session'}
        </Text>
        {multiple ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Pressable
              unstable_pressDelay={0}
              accessibilityLabel={`Previous session at ${tableName}`}
              onPress={() => move(-1)}
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                borderRadius: 999,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? theme.surfaceSoft : 'transparent',
              })}
            >
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 22, lineHeight: 24, color: theme.content }}>‹</Text>
            </Pressable>
            <Pressable
              unstable_pressDelay={0}
              accessibilityLabel={`Next session at ${tableName}`}
              onPress={() => move(1)}
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                borderRadius: 999,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? theme.surfaceSoft : 'transparent',
              })}
            >
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 22, lineHeight: 24, color: theme.content }}>›</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <ScrollView
        ref={railRef}
        horizontal={multiple}
        scrollEnabled={multiple}
        nestedScrollEnabled={multiple}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        decelerationRate="fast"
        snapToInterval={multiple ? stepWidth : undefined}
        snapToAlignment="start"
        onScroll={(e) => {
          offsetRef.current = e.nativeEvent.contentOffset.x;
        }}
        scrollEventThrottle={16}
        contentContainerStyle={{
          flexDirection: multiple ? 'row' : 'column',
          gap: 10,
          paddingVertical: 3,
          paddingRight: multiple ? 48 : 0,
        }}
      >
        {children}
      </ScrollView>
    </View>
  );
}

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
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneInput = useRef(null);
  const inFlight = useRef(false);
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
  const takenSeats = occupiedSeats;
  const tableOf = (id) => (tables || []).find((x) => x.id === id);
  const freeSeatsOf = freeSeats;

  const openSeating = (t) => {
    setSeating(t);
    setGroups([{ tableId: t.id, seats: [] }]);
    setPartySize('');
    setName('');
    setPhone('');
    setErr('');
    setPhoneTouched(false);
  };

  const pickedCount = groups.reduce((n, g) => n + g.seats.length, 0);
  const unavailable = groups.some((group) => {
    const table = tableOf(group.tableId);
    return !table || group.seats.some((seat) => occupiedSeats(table).includes(seat) || seat > table.seats);
  });
  const targetCount = partySize ? Number(partySize) : pickedCount;
  const countValid = Number.isInteger(targetCount) && targetCount >= 1 && targetCount <= 200;
  const seatsReady = countValid && pickedCount === targetCount && !unavailable;
  const remaining = targetCount - pickedCount;
  const seatMessage = unavailable
    ? 'A selected seat is no longer available. Choose another seat.'
    : !countValid
      ? pickedCount || partySize
        ? 'Choose between 1 and 200 guests.'
        : ''
      : remaining > 0
        ? `Choose ${remaining} more seat${remaining === 1 ? '' : 's'} for this group.`
        : remaining < 0
          ? `Remove ${-remaining} extra seat${remaining === -1 ? '' : 's'} or increase the guest count.`
          : '';

  const setManualGroups = (next) => {
    setGroups(next);
    setErr('');
  };

  const toggleIn = (tableId, n) =>
    setManualGroups(
      groups.map((g) =>
        g.tableId !== tableId
          ? g : {
              ...g,
              seats: g.seats.includes(n) ? g.seats.filter((x) => x !== n) : [...g.seats, n].sort((a, b) => a - b),
            }
      )
    );

  const addTable = (id) =>
    id &&
    groups.length < 11 &&
    !groups.some((group) => group.tableId === id) &&
    setManualGroups([...groups, { tableId: id, seats: [] }]);

  const dropTable = (id) => setManualGroups(groups.filter((group) => group.tableId !== id));

  const assignSeats = (n) => {
    if (!seating || !tables) return;
    const next = pickGuestSeats(tables, seating.id, n);
    setGroups(next.length ? next : [{ tableId: seating.id, seats: [] }]);
    setErr('');
  };

  const normalizedPhone = normalizeGuestPhone(phone);
  const validPhone = /^\d{10}$/.test(phone);

  const seatGuests = async () => {
    if (inFlight.current) return;
    if (!validPhone) {
      setPhoneTouched(true);
      phoneInput.current?.focus();
      return;
    }
    if (!seatsReady) {
      setErr(unavailable ? 'A selected seat is now occupied. Choose available seats.' : 'Choose one available seat for each guest.');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setErr('');
    try {
      const used = groups.filter((g) => g.seats.length > 0);
      const [first, ...rest] = used;
      const r = await staffApi.post(`/staff/tables/${first.tableId}/bookings`, {
        seats: first.seats,
        extraTables: rest.length ? rest : undefined,
        partySize: pickedCount,
        customerName: name.trim() || undefined,
        customerPhone: normalizedPhone,
      });
      setSeating(null);
      navigation.navigate('BookingOrder', { bookingId: r.id });
    } catch (e) {
      setErr(e.message);
    }
    inFlight.current = false;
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
        <View
          style={{
            position: 'relative',
            borderRadius: 24,
            overflow: 'hidden',
            minHeight: 132,
            paddingHorizontal: 16,
            paddingVertical: 16,
            justifyContent: 'center',
            backgroundColor: theme.isDark ? 'rgba(33, 19, 69, 0.45)' : 'rgba(238, 234, 255, 0.7)',
            borderWidth: 1,
            borderColor: theme.isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.85)',
          }}
        >
          <ImageBackground
            source={LOUNGE_BG}
            resizeMode="cover"
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: '18%' }}
            imageStyle={{ opacity: theme.isDark ? 0.45 : 0.88 }}
          >
            <LinearGradient
              colors={
                theme.isDark
                  ? ['#131026', 'rgba(19, 16, 38, 0.35)', 'rgba(19, 16, 38, 0)']
                  : ['#F4F2FC', 'rgba(244, 242, 252, 0.35)', 'rgba(244, 242, 252, 0)']
              }
              locations={[0, 0.4, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ flex: 1 }}
            />
          </ImageBackground>

          <View
            style={{
              alignSelf: 'flex-start',
              maxWidth: '74%',
              borderRadius: 16,
              paddingHorizontal: 12,
              paddingVertical: 9,
              backgroundColor: theme.isDark ? 'rgba(19, 16, 38, 0.30)' : 'rgba(248, 246, 255, 0.30)',
              borderWidth: 1,
              borderColor: theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.28)',
            }}
          >
            <Text style={{ fontFamily: FONTS.displayExtra, fontSize: r.isTablet ? 36 : 30, letterSpacing: -0.8, color: theme.content }}>
              Tables
            </Text>
            <Text style={{ marginTop: 3, fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.isDark ? '#E2E8F0' : '#334155' }}>
              {isWaiter ? 'Seat guests and take their order.' : 'Live floor view.'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 9 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 7, height: 7, borderRadius: 999, backgroundColor: '#059669' }} />
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11.5, color: theme.isDark ? '#CBD5E1' : '#334155' }}>Free</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 7, height: 7, borderRadius: 999, backgroundColor: '#7C3AED' }} />
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11.5, color: theme.isDark ? '#CBD5E1' : '#334155' }}>Occupied</Text>
              </View>
            </View>
          </View>
        </View>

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
          const availPct = t.seats > 0 ? (free / t.seats) * 100 : 0;
          const ring = availPct >= 70 ? 'mint' : availPct > 30 ? 'amber' : 'coral';
          const pillTone =
            availPct <= 30
              ? { bg: theme.roseBg, border: theme.roseBorder, text: theme.rose, dot: '#F43F5E' }
              : availPct < 70
                ? { bg: theme.amberBg, border: theme.amberBorder, text: theme.amber, dot: '#F59E0B' }
                : { bg: theme.mintBg, border: theme.mintBorder, text: theme.mint, dot: '#059669' };

          const sortedBookings = [...activeBookingsOf(t)].sort(
            (a, b) => Number(b.session?.status === 'BILLING') - Number(a.session?.status === 'BILLING')
          );
          const tableCardW = r.cardColumns === 1 ? r.innerWidth : r.colWidth(r.cardColumns);
          const cardInnerW = Math.max(200, tableCardW - 32);
          const multiBookings = sortedBookings.length > 1;
          const sessionCardW = multiBookings ? Math.max(185, Math.round(cardInnerW * 0.83)) : cardInnerW;

          return (
            <GlassCard key={t.id} delay={Math.min(tIdx * 45, 220)} style={{ width: r.colWidth(r.cardColumns), gap: 12, padding: 14, borderRadius: 24 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <TableIllustration
                  number={t.name}
                  seats={t.seats}
                  round={t.seats <= 4}
                  ring={ring}
                  width={r.isCompact ? 90 : 104}
                  height={r.isCompact ? 78 : 90}
                />

                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <Text style={{ fontFamily: FONTS.displayExtra, fontSize: r.isCompact ? 20 : 22, color: theme.content }}>
                      {t.name}
                    </Text>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: pillTone.border,
                        backgroundColor: pillTone.bg,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                      }}
                    >
                      <View style={{ width: 6, height: 6, borderRadius: 999, backgroundColor: pillTone.dot }} />
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, color: pillTone.text }}>
                        {free ? `${free} free` : 'Full'}
                      </Text>
                    </View>
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text
                      style={{
                        fontFamily: FONTS.sansBold,
                        fontSize: 10,
                        letterSpacing: 0.8,
                        textTransform: 'uppercase',
                        color: theme.contentSubtle,
                      }}
                    >
                      Seats
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => {
                        const isTaken = taken.includes(n);
                        const seatBooking = isTaken ? sortedBookings.find((b) => (b.seats || []).includes(n)) : null;
                        const SeatTag = isWaiter && seatBooking ? Pressable : View;
                        return (
                          <SeatTag
                            key={n}
                            unstable_pressDelay={isWaiter && seatBooking ? 0 : undefined}
                            onPress={isWaiter && seatBooking ? () => openBooking(seatBooking.id) : undefined}
                            style={{ alignItems: 'center', gap: 2 }}
                          >
                            <View
                              style={{
                                width: t.seats > 5 ? 20 : 22,
                                height: 17,
                                borderRadius: 999,
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderWidth: 1,
                                borderColor: isTaken
                                  ? theme.isDark
                                    ? 'rgba(167,139,250,0.65)'
                                    : '#C4B5FD'
                                  : theme.isDark
                                    ? 'rgba(110,231,183,0.4)'
                                    : '#A7F3D0',
                                backgroundColor: theme.isDark ? 'rgba(9,11,24,0.85)' : '#FFFFFF',
                              }}
                            >
                              <View
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: 999,
                                  backgroundColor: isTaken ? '#7C3AED' : '#047857',
                                }}
                              />
                            </View>
                            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 10, color: theme.contentMuted }}>{n}</Text>
                          </SeatTag>
                        );
                      })}
                    </View>
                  </View>

                  {isWaiter ? (
                    <Pressable
                      disabled={!free}
                      unstable_pressDelay={0}
                      onPress={() => openSeating(t)}
                      style={({ pressed }) => ({
                        marginTop: 4,
                        minHeight: 42,
                        borderRadius: 999,
                        overflow: 'hidden',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        paddingHorizontal: 10,
                        borderWidth: 1,
                        borderColor: free
                          ? '#7D3BED'
                          : theme.isDark
                            ? '#534366'
                            : '#DED4EE',
                        backgroundColor: free
                          ? '#6B25ED'
                          : theme.isDark
                            ? '#352B48'
                            : '#EEE9F7',
                        transform: [{ scale: pressed && free ? 0.97 : 1 }],
                      })}
                    >
                      {free ? (
                        <LinearGradient
                          colors={['#9A58FF', '#6B25ED', '#4F15CF']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 0, y: 1 }}
                          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                        />
                      ) : null}
                      <Ionicons
                        name="people"
                        size={15}
                        color={free ? '#FFFFFF' : theme.isDark ? '#B8ACCB' : '#746785'}
                      />
                      <Text
                        numberOfLines={1}
                        style={{
                          fontFamily: FONTS.sansBold,
                          fontSize: 13,
                          color: free ? '#FFFFFF' : theme.isDark ? '#B8ACCB' : '#746785',
                        }}
                      >
                        {free ? '＋ Seat guests' : 'Table full'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {sortedBookings.length === 0 ? (
                <View
                  style={{
                    minHeight: 44,
                    marginTop: 2,
                    borderTopWidth: 1,
                    borderTopColor: theme.line,
                    paddingTop: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12, color: theme.contentSubtle, textAlign: 'center' }}>
                    No active sessions · Ready for guests
                  </Text>
                </View>
              ) : (
                <SessionPages tableName={t.name} count={sortedBookings.length} stepWidth={sessionCardW + 10}>
                  {sortedBookings.map((b) => {
                    const isBilling = b.session?.status === 'BILLING';
                    const isOpenSession = !!b.session && !isBilling;
                    const cardBg = isBilling
                      ? theme.isDark
                        ? 'rgba(245, 158, 11, 0.15)'
                        : '#FFFBEB'
                      : isOpenSession
                        ? theme.isDark
                          ? 'rgba(14, 165, 233, 0.12)'
                          : '#EFF6FF'
                        : theme.isDark
                          ? 'rgba(245, 158, 11, 0.10)'
                          : '#FEFCE8';
                    const cardBorder = isBilling
                      ? theme.isDark
                        ? 'rgba(251, 191, 36, 0.5)'
                        : 'rgba(251, 191, 36, 0.85)'
                      : isOpenSession
                        ? theme.isDark
                          ? 'rgba(56, 189, 248, 0.35)'
                          : '#93C5FD'
                        : theme.isDark
                          ? 'rgba(251, 191, 36, 0.35)'
                          : '#FDE047';
                    const dotColor = isBilling ? '#F59E0B' : isOpenSession ? '#2563EB' : '#CA8A04';
                    const dotRing = isBilling
                      ? 'rgba(253, 230, 138, 0.8)'
                      : isOpenSession
                        ? theme.isDark
                          ? 'rgba(14, 165, 233, 0.3)'
                          : 'rgba(191, 219, 254, 0.8)'
                        : theme.isDark
                          ? 'rgba(245, 158, 11, 0.3)'
                          : 'rgba(254, 240, 138, 0.8)';
                    const pillColor = isBilling ? '#F59E0B' : isOpenSession ? '#2563EB' : '#CA8A04';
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
                            minHeight: 112,
                            borderRadius: 18,
                            padding: 12,
                            gap: 8,
                            backgroundColor: cardBg,
                            borderWidth: 1.5,
                            borderColor: cardBorder,
                            transform: [{ scale: pressed && isWaiter ? 0.98 : 1 }],
                          })}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <View
                                style={{
                                  width: 14,
                                  height: 14,
                                  borderRadius: 999,
                                  backgroundColor: dotRing,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <View style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: dotColor }} />
                              </View>
                              <Text
                                numberOfLines={1}
                                style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content }}
                              >
                                Seat {b.seats.join(', ')}
                                {b.customerName ? ` · ${b.customerName}` : ''}
                              </Text>
                            </View>
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 2,
                                borderRadius: 999,
                                backgroundColor: pillColor,
                                paddingHorizontal: 10,
                                paddingVertical: 3,
                              }}
                            >
                              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: '#FFFFFF' }}>
                                {isBilling ? 'Bill' : 'Order'}
                              </Text>
                              <Ionicons name="chevron-forward-outline" size={13} color="#FFFFFF" />
                            </View>
                          </View>

                          {b.layout?.length > 1 ? (
                            <Chip
                              tone="accent"
                              icon="people-outline"
                              label={`${b.partySize ? `Party of ${b.partySize} · ` : ''}${b.layout.map((g) => g.table).join(' + ')}`}
                            />
                          ) : null}

                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: isBilling
                                  ? 'rgba(251, 191, 36, 0.6)'
                                  : isOpenSession
                                    ? 'rgba(16, 185, 129, 0.35)'
                                    : 'rgba(251, 191, 36, 0.6)',
                                backgroundColor: theme.isDark
                                  ? isOpenSession
                                    ? 'rgba(16, 185, 129, 0.2)'
                                    : 'rgba(245, 158, 11, 0.2)'
                                  : '#FFFFFF',
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: FONTS.sansBold,
                                  fontSize: 11.5,
                                  color: isBilling
                                    ? theme.isDark ? '#FDE68A' : '#92400E'
                                    : isOpenSession
                                      ? theme.isDark ? '#6EE7B7' : '#047857'
                                      : theme.isDark ? '#FCD34D' : '#92400E',
                                }}
                              >
                                {b.session ? (isBilling ? '🧾 Bill requested' : '● Open') : '● Seated'}
                              </Text>
                            </View>
                            <BookingTimer startedAt={b.createdAt} />
                          </View>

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
                </SessionPages>
              )}
            </GlassCard>
          );
        })}
        </View>
      </AppScrollView>

      <Sheet
        open={!!seating}
        onClose={() => {
          if (!inFlight.current) setSeating(null);
        }}
        title={`Seat guests · ${seating?.name || ''}`}
        footer={
          <PrimaryButton
            loading={busy}
            disabled={busy}
            style={{ width: '100%', maxWidth: '100%' }}
            title={
              busy
                ? 'Starting order…'
                : `Start order${pickedCount ? ` · ${pickedCount} guest${pickedCount === 1 ? '' : 's'}` : ''}`
            }
            onPress={seatGuests}
          />
        }
      >
        {seating ? (
          <View style={{ gap: 12 }}>
            <View
              style={{
                gap: 12,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: theme.accentBorder,
                backgroundColor: theme.accentBg,
                padding: 12,
              }}
            >
              <View style={{ gap: 6 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                  Customer name{' '}
                  <Text style={{ fontFamily: FONTS.sans, fontWeight: '400', color: theme.contentSubtle }}>
                    · optional
                  </Text>
                </Text>
                <AppInput
                  placeholder="Enter customer name"
                  autoCapitalize="words"
                  autoComplete="off"
                  returnKeyType="next"
                  maxLength={40}
                  editable={!busy}
                  value={name}
                  onChangeText={setName}
                  onSubmitEditing={() => phoneInput.current?.focus()}
                  style={{ minHeight: 48, borderRadius: 12 }}
                />
              </View>

              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                    Mobile number{' '}
                    <Text style={{ fontFamily: FONTS.sans, fontWeight: '400', color: theme.contentSubtle }}>
                      · required
                    </Text>
                  </Text>
                  {validPhone ? (
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.mint }}>✓ 10 digits</Text>
                  ) : null}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 0 }}>
                  <View
                    style={{
                      minHeight: 48,
                      justifyContent: 'center',
                      paddingHorizontal: 12,
                      borderTopLeftRadius: 12,
                      borderBottomLeftRadius: 12,
                      borderWidth: 1,
                      borderRightWidth: 0,
                      borderColor:
                        phoneTouched && !validPhone
                          ? theme.rose
                          : validPhone
                            ? theme.mintBorder
                            : theme.inputBorder,
                      backgroundColor: theme.inputBg,
                    }}
                  >
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.contentMuted }}>+91</Text>
                  </View>
                  <AppInput
                    ref={phoneInput}
                    placeholder="10-digit number"
                    keyboardType="phone-pad"
                    autoComplete="off"
                    returnKeyType="done"
                    maxLength={18}
                    editable={!busy}
                    value={phone}
                    onBlur={() => setPhoneTouched(true)}
                    onChangeText={(v) => {
                      setPhone(normalizeGuestPhone(v));
                      setErr('');
                    }}
                    style={{
                      flex: 1,
                      minHeight: 48,
                      borderTopLeftRadius: 0,
                      borderBottomLeftRadius: 0,
                      borderTopRightRadius: 12,
                      borderBottomRightRadius: 12,
                      borderColor:
                        phoneTouched && !validPhone
                          ? theme.rose
                          : validPhone
                            ? theme.mintBorder
                            : theme.inputBorder,
                      fontFamily: FONTS.sansSemi,
                    }}
                  />
                </View>

                <Text
                  style={{
                    fontFamily: FONTS.sans,
                    fontSize: 12,
                    color: phoneTouched && !validPhone ? theme.rose : theme.contentSubtle,
                  }}
                >
                  {phoneTouched && !validPhone
                    ? 'Enter a 10-digit mobile number to start.'
                    : 'One contact number for this group.'}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <AppInput
                style={{ flex: 1, minHeight: 44, borderRadius: 12 }}
                keyboardType="number-pad"
                placeholder="No. of guests (optional)"
                maxLength={3}
                editable={!busy}
                value={partySize}
                onChangeText={(v) => {
                  setPartySize(v.replace(/\D/g, ''));
                  setErr('');
                }}
              />
              <GhostButton
                small
                title="Auto-pick"
                disabled={busy || !partySize || !countValid}
                onPress={() => assignSeats(Number(partySize))}
              />
            </View>

            {(groups.length ? groups : [{ tableId: seating.id, seats: [] }]).map((g, idx) => {
              const t = tableOf(g.tableId);
              if (!t) return null;
              return (
                <View
                  key={g.tableId}
                  style={{
                    borderRadius: 16,
                    padding: 12,
                    backgroundColor: theme.surfaceSoft,
                    borderWidth: 1,
                    borderColor: theme.line,
                    gap: 10,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, flexWrap: 'wrap' }}>
                      <Ionicons name="grid-outline" size={16} color={theme.content} />
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content }}>{t.name}</Text>
                      <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12, color: theme.accent }}>
                        {g.seats.length ? `Seats ${g.seats.join(', ')}` : 'Tap seats below'}
                      </Text>
                    </View>
                    {idx > 0 ? (
                      <Pressable
                        disabled={busy}
                        hitSlop={6}
                        onPress={() => dropTable(g.tableId)}
                        style={{ paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8 }}
                      >
                        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.rose }}>Remove</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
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
                            width: 46,
                            height: 46,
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

            {groups.length < 11 && remainingTables.length > 0 ? (
              <SelectSheet
                label="Add another table"
                placeholder="＋ Add another table"
                disabled={busy}
                value=""
                options={remainingTables.map((t) => ({
                  value: t.id,
                  label: t.name,
                  hint: `${freeSeatsOf(t).length} free`,
                }))}
                onChange={addTable}
              />
            ) : null}

            {seatMessage ? (
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.rose }}>{seatMessage}</Text>
            ) : null}

            {err ? (
              <View
                style={{
                  borderRadius: 12,
                  backgroundColor: theme.roseBg,
                  borderWidth: 1,
                  borderColor: theme.roseBorder,
                  padding: 12,
                }}
              >
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.rose }}>{err}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <ErrorToast message={seating ? '' : err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
