import AddSeatsSheet from '../../components/AddSeatsSheet';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Animated, Easing, Keyboard, Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import QRCode from 'react-native-qrcode-svg';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import { getApiOrigin, staffApi } from '../../lib/api';
import { iconFor, layoutLabel, rupees, subCategoryEmoji, timeOf } from '../../lib/format';
import { voidReasonsFor } from '../../lib/voidReasons';
import { useLive, useStaff } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AlertDialog,
  AppInput,
  AuroraBg,
  BookingTimer,
  Chip,
  ErrorToast,
  ForestPillButton,
  GhostButton,
  GlassCard,
  PanelMotionView,
  PrimaryButton,
  Sheet,
  StatusBadge,
  VerifyCustomerButton,
  useGuardedPress,
  AppScrollView,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';
import CodeScanner from '../../components/CodeScanner';
import BillCharges from '../../components/BillCharges';
import PrintBillSheet, { UpiQr } from '../../components/PrintBillSheet';
import MenuProductCard from '../../components/MenuProductCard';
import MenuSearchSheet from '../../components/MenuSearchSheet';
import { TableIllustration } from '../../components/TableArt';

function AnimatedProductIcon({ type, name, category, active, theme }) {
  const fizz = useRef(new Animated.Value(0)).current;
  const p1 = useRef(new Animated.Value(0)).current;
  const p2 = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;

  const isDrink = type === 'BAR' || type === 'BEVERAGES';
  const isFood = type === 'FOOD';

  useEffect(() => {
    if (!active) {
      fizz.setValue(0);
      p1.setValue(0);
      p2.setValue(0);
      return undefined;
    }

    Animated.sequence([
      Animated.spring(pop, { toValue: 1.12, tension: 260, friction: 14, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, tension: 220, friction: 16, useNativeDriver: true }),
    ]).start();

    const fizzLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(fizz, { toValue: 0.25, duration: 375, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(fizz, { toValue: 0.5, duration: 375, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(fizz, { toValue: 0.75, duration: 375, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(fizz, { toValue: 0, duration: 375, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );

    const riseDuration = isFood ? 1800 : 1400;
    const p1Loop = Animated.loop(
      Animated.timing(p1, { toValue: 1, duration: riseDuration, easing: Easing.out(Easing.ease), useNativeDriver: true })
    );
    const p2Loop = Animated.loop(
      Animated.timing(p2, { toValue: 1, duration: riseDuration, easing: Easing.out(Easing.ease), useNativeDriver: true })
    );

    fizzLoop.start();
    p1Loop.start();
    const p2Timer = setTimeout(() => p2Loop.start(), isFood ? 650 : 550);

    return () => {
      clearTimeout(p2Timer);
      fizzLoop.stop();
      p1Loop.stop();
      p2Loop.stop();
    };
  }, [active, isFood, fizz, p1, p2, pop]);

  const translateY = fizz.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -2, 0, -1.5, 0],
  });
  const rotate = fizz.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['0deg', '-3deg', '2deg', '-2deg', '0deg'],
  });
  const scale = fizz.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [1, 1.07, 1.03, 1.06, 1],
  });

  const p1Y = p1.interpolate({ inputRange: [0, 1], outputRange: [4, -11] });
  const p1Opacity = p1.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.95, 0] });
  const p1Scale = p1.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.15] });

  const p2Y = p2.interpolate({ inputRange: [0, 1], outputRange: [4, -11] });
  const p2Opacity = p2.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.9, 0] });
  const p2Scale = p2.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.15] });

  return (
    <Animated.View
      style={{
        position: 'relative',
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: theme.isDark ? '#1e40af' : '#dbeafe',
        borderWidth: 1,
        borderColor: theme.isDark ? '#60a5fa' : '#93c5fd',
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: pop }],
      }}
    >
      <Animated.View style={{ transform: [{ translateY }, { rotate }, { scale }] }}>
        <Text style={{ fontSize: 20, lineHeight: 24, color: theme.content }}>{iconFor(name, category, type)}</Text>
      </Animated.View>

      {active && isDrink ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -2,
              left: 7,
              width: 6,
              height: 6,
              borderRadius: 999,
              backgroundColor: '#FCD34D',
              shadowColor: '#FCD34D',
              shadowOpacity: 0.9,
              shadowRadius: 4,
              opacity: p1Opacity,
              transform: [{ translateY: p1Y }, { scale: p1Scale }],
            }}
          />
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              right: 7,
              width: 4,
              height: 4,
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.92)',
              opacity: p2Opacity,
              transform: [{ translateY: p2Y }, { scale: p2Scale }],
            }}
          />
        </>
      ) : null}

      {active && isFood ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -2,
              left: 9,
              width: 3.5,
              height: 8,
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.8)',
              opacity: p1Opacity,
              transform: [{ translateY: p1Y }, { scaleX: p1Scale }],
            }}
          />
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -2,
              right: 9,
              width: 3.5,
              height: 8,
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.8)',
              opacity: p2Opacity,
              transform: [{ translateY: p2Y }, { scaleX: p2Scale }],
            }}
          />
        </>
      ) : null}
    </Animated.View>
  );
}

function PulsingDot({ color }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.45] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });

  return (
    <Animated.View
      style={{
        width: 9,
        height: 9,
        borderRadius: 999,
        backgroundColor: color,
        opacity,
        transform: [{ scale }],
      }}
    />
  );
}

const MENU_TABS = [
  ['bar', 'Bar', 'BAR'],
  ['beverages', 'Soft Drinks', 'BEVERAGES'],
  ['food', 'Food', 'FOOD'],
  ['tobacco', 'Tobacco', 'TOBACCO'],
];

function MenuTypeSvg({ type, size = 18 }) {
  const emoji = type === 'BEVERAGES' ? '🥤' : type === 'FOOD' ? '🍗' : type === 'TOBACCO' ? '🚬' : '🍺';
  return (
    <Text style={{ fontSize: size, lineHeight: Math.round(size * 1.2) }}>
      {emoji}
    </Text>
  );
}

function SegmentedMenuTabs({ view, onSelect, theme, isCompact = false, isTablet = false }) {
  const [layouts, setLayouts] = useState({});
  const [viewportWidth, setViewportWidth] = useState(0);
  const scrollRef = useRef(null);
  const activeLayout = view !== 'order' ? layouts[view] : null;
  const slideX = useRef(new Animated.Value(0)).current;
  const slideW = useRef(new Animated.Value(0)).current;
  const initialized = useRef(false);

  useEffect(() => {
    if (!activeLayout) return;
    if (!initialized.current) {
      slideX.setValue(activeLayout.x);
      slideW.setValue(activeLayout.width);
      initialized.current = true;
    } else {
      Animated.parallel([
        Animated.timing(slideX, {
          toValue: activeLayout.x,
          duration: 150,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(slideW, {
          toValue: activeLayout.width,
          duration: 150,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]).start();
    }
    if (viewportWidth > 0) {
      scrollRef.current?.scrollTo({
        x: Math.max(0, activeLayout.x + activeLayout.width / 2 - viewportWidth / 2),
        animated: true,
      });
    }
  }, [activeLayout, viewportWidth, slideX, slideW]);

  return (
    <View onLayout={(e) => setViewportWidth(e.nativeEvent.layout.width)}>
      <AppScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        bounces
        keyboardShouldPersistTaps="always"
        style={{ overflow: 'visible' }}
        contentContainerStyle={{
          position: 'relative',
          flexDirection: 'row',
          alignItems: 'center',
          minWidth: '100%',
          gap: 8,
          paddingVertical: 4,
          paddingHorizontal: 2,
        }}
      >
        {view !== 'order' && activeLayout ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 4,
              height: activeLayout.height || 38,
              left: slideX,
              width: slideW,
              borderRadius: isTablet ? 14 : 999,
              backgroundColor: '#6D28D9',
              overflow: 'hidden',
              elevation: 6,
              shadowColor: '#7C3AED',
              shadowOpacity: 0.35,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 4 },
            }}
          >
            <LinearGradient colors={theme.selectedGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
          </Animated.View>
        ) : null}

        {MENU_TABS.map(([v, label, type]) => {
          const active = view === v;
          const tabColor = active ? '#FFFFFF' : theme.isDark ? theme.content : '#25213A';
          return (
            <Pressable
              key={v}
              unstable_pressDelay={0}
              onPress={() => onSelect(v)}
              onLayout={(e) => {
                const { x, width, height } = e.nativeEvent.layout;
                setLayouts((prev) => {
                  const cur = prev[v];
                  if (
                    cur &&
                    Math.abs(cur.x - x) < 0.5 &&
                    Math.abs(cur.width - width) < 0.5 &&
                    Math.abs((cur.height || 0) - height) < 0.5
                  ) {
                    return prev;
                  }
                  return { ...prev, [v]: { x, width, height } };
                });
              }}
              style={({ pressed }) => ({
                flex: isTablet ? undefined : 1,
                flexGrow: 1,
                flexShrink: 0,
                minHeight: isTablet ? 40 : 38,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: isCompact ? 5 : 7,
                paddingHorizontal: isTablet ? 18 : 10,
                borderRadius: isTablet ? 14 : 999,
                borderWidth: 1,
                borderColor: active
                  ? 'transparent'
                  : theme.isDark
                    ? 'rgba(255,255,255,0.15)'
                    : '#DDD6F5',
                backgroundColor: active
                  ? 'transparent'
                  : theme.isDark
                    ? 'rgba(255,255,255,0.06)'
                    : '#FFFFFF',
                elevation: active ? 0 : theme.isDark ? 0 : 2,
                shadowColor: '#6D28D9',
                shadowOpacity: active || theme.isDark ? 0 : 0.08,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                transform: [{ scale: pressed ? 0.96 : 1 }],
              })}
            >
              <MenuTypeSvg type={type} size={isTablet ? 20 : 21} color={tabColor} />
              {isTablet ? (
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: tabColor }}
                >
                  {label}
                </Text>
              ) : active ? (
                <View
                  style={{
                    width: 17,
                    height: 17,
                    borderRadius: 999,
                    backgroundColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="#5B21B6" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M20 6 9 17l-5-5" />
                  </Svg>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </AppScrollView>
    </View>
  );
}

function splitIntoHorizontalRows(items = [], maxRows = 4) {
  if (!items.length) return [];
  const rowCount = Math.min(maxRows, items.length);
  const rows = Array.from({ length: rowCount }, () => []);
  items.forEach((item, idx) => {
    rows[idx % rowCount].push(item);
  });
  return rows;
}

export default function BookingOrderScreen({ navigation, route }) {
  const { bookingId, collectPaymentSessionId, collectTrigger } = route.params;
  const { theme } = useTheme();
  const r = useResponsive();
  const { online, dismissBillAlert } = useStaff();

  const [menu, setMenu] = useState([]);
  const [data, setData] = useState(null);
  const [bookingRemoved, setBookingRemoved] = useState(false);
  const [cat, setCat] = useState(null);
  const [barOriginFilter, setBarOriginFilter] = useState('ALL');
  const [searchOpen, setSearchOpen] = useState(false);
  const [topOrderHidden, setTopOrderHidden] = useState(false);
  const mainScrollRef = useRef(null);
  const scrollYRef = useRef(0);
  const menuAreaYRef = useRef(0);
  const searchRowBottomOffsetRef = useRef(0);
  const topOrderHiddenRef = useRef(false);
  const floatingBarAnim = useRef(new Animated.Value(0)).current;
  const [view, setView] = useState('bar'); // bar | beverages | food | tobacco | order
  const [menuType, setMenuType] = useState('BAR');
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const quantityInFlight = useRef(new Set());
  const [pendingVariants, setPendingVariants] = useState({});

  const [qrToken, setQrToken] = useState(null);
  const [qrJoin, setQrJoin] = useState(false);
  const openedVerification = useRef(new Set());
  const verificationInFlight = useRef(false);
  const [verifying, setVerifying] = useState(null);
  const [confirmKind, setConfirmKind] = useState(null); // 'bill'
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const cancelInFlight = useRef(false);
  const [addSeatsOpen, setAddSeatsOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [recovery, setRecovery] = useState(null);
  const [repeating, setRepeating] = useState(null);
  const [repeatQty, setRepeatQty] = useState(1);
  const repeatInFlight = useRef(false);
  const [voiding, setVoiding] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidDropdownOpen, setVoidDropdownOpen] = useState(false);
  const [noting, setNoting] = useState(null);
  const [text, setText] = useState('');

  const [paying, setPaying] = useState(false);
  const [discount, setDiscount] = useState('');
  const [payBill, setPayBill] = useState(null);
  const [showQr, setShowQr] = useState(false);
  const [payMethod, setPayMethod] = useState('UPI');
  const [printId, setPrintId] = useState(null);
  const [paidNote, setPaidNote] = useState(false);
  const [escaping, setEscaping] = useState(false);
  const [escReason, setEscReason] = useState('');

  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [flash, setFlash] = useState('');

  const loadMenu = useCallback(() => {
    staffApi
      .get('/menu')
      .then((r) => setMenu(r.menu || []))
      .catch((e) => setErr(e.message));
  }, []);
  useLive('menu:update', loadMenu);

  const load = useCallback(async () => {
    try {
      const next = await staffApi.get(`/staff/bookings/${bookingId}`);
      setBookingRemoved(false);
      setData(next);
    } catch (e) {
      if (e?.status === 404) {
        setBookingRemoved(true);
      } else {
        setErr(e.message);
      }
    }
  }, [bookingId]);
  useLive('tables:update', load);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), loadMenu()]);
    setRefreshing(false);
  };

  useEffect(() => {
    if (qrToken && !qrJoin && data && !data.sent.some((r) => r.token === qrToken)) {
      setQrToken(null);
      setFlash('✓ Customer received the order');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setTimeout(() => setFlash(''), 2200);
    }
  }, [data, qrToken, qrJoin]);

  const tab = data?.tab;
  useEffect(() => {
    if (paying && tab) {
      setPayBill(null);
      setDiscount('');
      setShowQr(false);
      setPayMethod('UPI');
      staffApi
        .get(`/staff/sessions/${tab.session.id}/bill`)
        .then(setPayBill)
        .catch((e) => setErr(e.message));
    }
  }, [paying, tab]);

  const filteredMenu = useMemo(() => menu.filter((m) => m.type === menuType), [menu, menuType]);
  const cats = useMemo(() => [...new Set(filteredMenu.map((m) => m.category))], [filteredMenu]);
  const barCategoryGroups = useMemo(() => {
    const imported = cats.filter((category) => {
      const items = menu.filter((item) => item.type === 'BAR' && item.category === category);
      return /\bimported\b/i.test(category) || (items.length > 0 && items.every((item) => item.origin === 'IMPORTED'));
    });
    return [cats.filter((category) => !imported.includes(category)), imported];
  }, [cats, menu]);
  const activeCat = cats.includes(cat) ? cat : menuType === 'BAR' ? barCategoryGroups.flat()[0] : cats[0];

  const groupMenuProducts = useCallback((items) => {
    const groups = new Map();
    for (const m of items) {
      const key = JSON.stringify([m.type, m.category, m.name, m.origin]);
      if (!groups.has(key)) groups.set(key, { ...m, variants: [] });
      groups.get(key).variants.push(m);
    }
    return [...groups.values()].map((product) => ({
      ...product,
      variants: product.variants.sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.price - b.price || (a.size || '').localeCompare(b.size || '')
      ),
    }));
  }, []);

  const products = useMemo(() => groupMenuProducts(filteredMenu), [filteredMenu, groupMenuProducts]);
  const allProducts = useMemo(() => groupMenuProducts(menu), [menu, groupMenuProducts]);

  const bookingClosed =
    !!data && (data.booking?.status === 'CLOSED' || data.sessionStatus === 'CLOSED' || tab?.session?.status === 'CLOSED');
  const bookingCancelled = !!data && data.booking?.status === 'CANCELLED';
  const bookingEnded = bookingRemoved || bookingClosed || bookingCancelled;
  const receiptSessionId = data?.closedSessionId || data?.sessionId || tab?.session?.id;

  const billing = tab?.session.status === 'BILLING';
  const readyToVerify = useMemo(
    () =>
      (tab?.rounds || []).filter((round) => {
        const items = tab.items.filter((item) => item.roundId === round.id);
        return (
          tab.session.status !== 'CLOSED' &&
          !round.ackedAt &&
          items.length > 0 &&
          !items.some((item) => item.status === 'PENDING')
        );
      }),
    [tab]
  );

  useEffect(() => {
    if (!bookingEnded) return;
    dismissBillAlert(receiptSessionId, bookingId);
    Keyboard.dismiss();
    setVerifying(null);
    setPaying(false);
    setConfirmKind(null);
    setCancelOpen(false);
    setActionsOpen(false);
    setAddSeatsOpen(false);
    setRecoveryOpen(false);
    setEscaping(false);
    setRepeating(null);
    setVoiding(null);
    setVoidDropdownOpen(false);
    setNoting(null);
    setQrToken(null);
  }, [bookingEnded, bookingId, receiptSessionId, dismissBillAlert]);

  useEffect(() => {
    if (verifying && !readyToVerify.some((round) => round.id === verifying.id)) {
      setVerifying(null);
      return;
    }
    if (bookingEnded || !online || verifying || paying || qrToken || addSeatsOpen || cancelOpen || actionsOpen || recoveryOpen || escaping || voiding || noting || repeating) return;
    const next = readyToVerify.find((round) => !openedVerification.current.has(round.id));
    if (next) {
      openedVerification.current.add(next.id);
      setVerifying(next);
    }
  }, [readyToVerify, bookingEnded, online, verifying, paying, qrToken, addSeatsOpen, cancelOpen, actionsOpen, recoveryOpen, escaping, voiding, noting, repeating]);

  useEffect(() => {
    if (!collectPaymentSessionId) return undefined;
    let active = true;
    setPaying(false);
    staffApi
      .get(`/staff/bookings/${bookingId}`)
      .then((fresh) => {
        if (!active) return;
        setData(fresh);
        const session = fresh.tab?.session;
        if (session?.id !== collectPaymentSessionId || session?.status !== 'BILLING') {
          setErr('This session is no longer awaiting payment.');
        } else if (
          fresh.sent?.length ||
          fresh.tab.rounds.some((round) => !round.ackedAt) ||
          fresh.tab.items.some((item) => ['DISPUTED', 'VOID_REQUESTED'].includes(item.status))
        ) {
          setErr('Complete verification and resolve disputed items before collecting payment.');
        } else {
          setVerifying(null);
          setQrToken(null);
          setPaying(true);
        }
        navigation.setParams({ collectPaymentSessionId: undefined, collectTrigger: undefined });
      })
      .catch((e) => {
        if (active) setErr(e.message || 'Could not load session for payment.');
      });
    return () => {
      active = false;
    };
  }, [bookingId, collectPaymentSessionId, collectTrigger, navigation]);
  const needsVerification = !!data?.sent?.length || !!tab?.rounds.some((r) => !r.ackedAt);
  const canAdd = online && !billing && !bookingEnded;
  const repeatServing = repeating ? menu.find((item) => item.id === repeating.menuItemId && item.active !== false) : null;
  const draft = data?.draft;
  const quantities = (draft?.items || []).reduce(
    (counts, item) => ({ ...counts, [item.menuItemId]: (counts[item.menuItemId] || 0) + item.qty }),
    {}
  );
  const draftTotal = draft ? draft.items.reduce((n, i) => n + (i.amount ?? i.price * i.qty), 0) : 0;
  const draftCount = draft ? draft.items.reduce((n, i) => n + i.qty, 0) : 0;

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr(e.message);
      if (e?.status === 404) {
        setBookingRemoved(true);
      } else if (online) {
        await load();
      }
    } finally {
      setBusy(false);
    }
  };

  const changeQuantity = async (serving, delta) => {
    if (!canAdd || busy) return;
    const lockKey = !draft?.id ? '__creating_draft__' : serving.id;
    if (quantityInFlight.current.has(lockKey) || quantityInFlight.current.has('__creating_draft__')) return;
    quantityInFlight.current.add(lockKey);
    setPendingVariants((prev) => ({ ...prev, [serving.id]: true }));
    try {
      await staffApi.post(`/staff/bookings/${bookingId}/draft-quantity`, {
        menuItemId: serving.id,
        delta,
        draftRoundId: draft?.id || null,
      });
      await load();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch (e) {
      setErr(e.message);
      if (e?.status === 404) setBookingRemoved(true);
      else await load();
    } finally {
      quantityInFlight.current.delete(lockKey);
      setPendingVariants((prev) => {
        const next = { ...prev };
        delete next[serving.id];
        return next;
      });
    }
  };

  const submitRepeat = async () => {
    if (!canAdd || busy || repeatInFlight.current || !repeatServing || !Number.isInteger(repeatQty) || repeatQty < 1 || repeatQty > 50) return;
    repeatInFlight.current = true;
    await run(async () => {
      await staffApi.post(`/staff/bookings/${bookingId}/items`, { menuItemId: repeatServing.id, qty: repeatQty });
      setRepeating(null);
      await load();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setFlash(`${repeatQty} × ${repeating.name} added to the new round draft`);
      setTimeout(() => setFlash(''), 2200);
    });
    repeatInFlight.current = false;
  };

  const sendOrder = () =>
    run(async () => {
      try {
        const r = await staffApi.post(`/staff/bookings/${bookingId}/send`, draft?.pricingQuote ? { pricingQuote: draft.pricingQuote } : {});
        await load();
        if (r.released) {
          setQrToken(null);
          setView('order');
          setFlash('✓ Sent for customer confirmation');
          setTimeout(() => setFlash(''), 2200);
        } else {
          setQrJoin(false);
          setQrToken(r.token);
        }
      } catch (e) {
        await load();
        throw e;
      }
    });

  const verifyWithCode = async (code) => {
    if (busy || !online || !verifying || verificationInFlight.current) return;
    verificationInFlight.current = true;
    try {
      await run(async () => {
        await staffApi.post('/staff/rounds/ack', { code, roundId: verifying.id });
        setVerifying(null);
        setFlash('✓ Round verified');
        setTimeout(() => setFlash(''), 1800);
        await load();
      });
    } finally {
      verificationInFlight.current = false;
    }
  };

  const markEscaped = () =>
    run(async () => {
      await staffApi.post(`/staff/sessions/${tab.session.id}/escaped`, { reason: escReason.trim() });
      dismissBillAlert(tab.session.id, bookingId);
      setEscaping(false);
      navigation.goBack();
    });

  const closeTab = (method) =>
    run(async () => {
      const id = tab.session.id;
      await staffApi.post(`/staff/sessions/${id}/close`, { method, expectedTotal: payBill?.total });
      dismissBillAlert(id, bookingId);
      setPaying(false);
      setPaidNote(true);
      setPrintId(id);
    });

  const cancelBooking = async () => {
    if (busy || !online || cancelInFlight.current) return;
    cancelInFlight.current = true;
    setBusy(true);
    setCancelError('');
    try {
      await staffApi.post(`/staff/bookings/${bookingId}/cancel`);
      setCancelOpen(false);
      navigation.goBack();
    } catch (e) {
      setCancelError(e.message);
      if (e?.status === 404) setBookingRemoved(true);
    } finally {
      cancelInFlight.current = false;
      setBusy(false);
    }
  };
  const requestBill = () => setConfirmKind('bill');

  const submitConfirm = async () => {
    const kind = confirmKind;
    if (kind !== 'bill' || busy || !tab) return;
    await run(async () => {
      await staffApi.post(`/staff/sessions/${tab.session.id}/request-bill`);
      setConfirmKind(null);
      await load();
    });
  };

  const selectPanel = (next) => {
    Keyboard.dismiss();
    setView(next);
    if (next !== 'order') {
      const type = next === 'food' ? 'FOOD' : next === 'beverages' ? 'BEVERAGES' : next === 'tobacco' ? 'TOBACCO' : 'BAR';
      if (menuType !== type) {
        setMenuType(type);
        setCat(null);
        setBarOriginFilter('ALL');
      }
      scrollYRef.current = 0;
      topOrderHiddenRef.current = false;
      setTopOrderHidden(false);
      requestAnimationFrame(() => mainScrollRef.current?.scrollTo({ y: 0, animated: false }));
    }
  };

  const qrUrl = qrToken ? `${getApiOrigin()}/r/${qrToken}` : '';
  const visibleProducts = products.filter((m) => m.category === activeCat);


  const goBack = useGuardedPress(() => navigation.goBack(), false, 500);
  const openActions = useGuardedPress(() => setActionsOpen(true), false, 450);
  const openOrderTab = useGuardedPress(() => selectPanel('order'), false, 400);
  const openPrint = useGuardedPress(() => {
    if (!tab) return;
    setPaidNote(false);
    setPrintId(tab.session.id);
  }, false, 500);
  const guardedRequestBill = useGuardedPress(requestBill, busy || !online || needsVerification, 550);
  const syncFloatingOrderBar = useCallback((y = scrollYRef.current) => {
    const threshold = menuAreaYRef.current + searchRowBottomOffsetRef.current;
    const nextHidden = threshold > 0 && y >= threshold - 12;
    if (nextHidden !== topOrderHiddenRef.current) {
      topOrderHiddenRef.current = nextHidden;
      setTopOrderHidden(nextHidden);
    }
  }, []);

  const canFloatDraftBar = !bookingEnded && view !== 'order' && draftCount > 0 && !readyToVerify.length;
  const showFloatingDraftBar = canFloatDraftBar && topOrderHidden;
  const floatingBarOffset = readyToVerify.length > 0 && !r.isTablet ? 64 : showFloatingDraftBar ? 78 : 0;
  const floatingPadActive = readyToVerify.length > 0 || canFloatDraftBar;

  useEffect(() => {
    Animated.timing(floatingBarAnim, {
      toValue: showFloatingDraftBar ? 1 : 0,
      duration: showFloatingDraftBar ? 230 : 160,
      easing: showFloatingDraftBar ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [showFloatingDraftBar, floatingBarAnim]);

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />

      {flash ? (
        <View
          style={{
            marginHorizontal: 16,
            marginTop: 8,
            borderRadius: 999,
            backgroundColor: theme.mint,
            paddingVertical: 10,
            paddingHorizontal: 16,
            alignSelf: 'center',
          }}
        >
          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: theme.isDark ? '#04140D' : '#FFFFFF' }}>
            {flash}
          </Text>
        </View>
      ) : null}

      <AppScrollView
        ref={mainScrollRef}
        keyboardShouldPersistTaps="always"
        fabBottomOffset={floatingBarOffset}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          scrollYRef.current = y;
          syncFloatingOrderBar(y);
        }}
        contentContainerStyle={r.scrollContentStyle({
          gap: 9,
          paddingTop: 10,
          paddingBottom: Math.max(r.insets.bottom + (floatingPadActive ? 96 : 28), floatingPadActive ? 110 : 40),
        })}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        {/* Booking Header */}
        <GlassCard style={{ gap: 6, padding: 9 }}>
          {(() => {
            const statusChip = bookingRemoved
              ? {
                  label: 'Removed',
                  text: 'This booking is no longer active',
                  bg: theme.roseBg,
                  dot: theme.rose,
                  fg: theme.rose,
                }
              : bookingCancelled
                ? {
                    label: 'Cancelled',
                    text: 'Booking cancelled · seats are free',
                    bg: theme.roseBg,
                    dot: theme.rose,
                    fg: theme.rose,
                  }
                : bookingClosed
                  ? {
                      label: 'Closed',
                      text: 'Session closed · seats are free',
                      bg: theme.surfaceSoft,
                      dot: theme.contentMuted,
                      fg: theme.contentMuted,
                    }
                  : tab
                    ? billing
                      ? {
                          label: 'Billing',
                          text: `${tab.totals.pendingCount} pending · ${rupees(tab.totals.confirmedTotal)} confirmed`,
                          bg: theme.skyBg,
                          dot: theme.isDark ? '#38BDF8' : '#0284C7',
                          fg: theme.sky,
                        }
                      : {
                          label: 'Active',
                          text: `${tab.totals.pendingCount} pending · ${rupees(tab.totals.confirmedTotal)} confirmed`,
                          bg: theme.mintBg,
                          dot: theme.isDark ? '#34D399' : '#059669',
                          fg: theme.mint,
                        }
                    : data?.sent?.length
                      ? {
                          label: 'QR sent',
                          text: 'Waiting for customer scan',
                          bg: theme.amberBg,
                          dot: '#F59E0B',
                          fg: theme.amber,
                        }
                      : draftCount > 0
                        ? {
                            label: 'Draft',
                            text: `${draftCount} ${draftCount === 1 ? 'item' : 'items'} (${rupees(draftTotal)}) · Ready to place`,
                            bg: theme.accentBg,
                            dot: theme.isDark ? '#A78BFA' : '#6366F1',
                            fg: theme.accent,
                          }
                        : {
                            label: 'Seated',
                            text: 'Ready to take order',
                            bg: theme.mintBg,
                            dot: theme.isDark ? '#34D399' : '#059669',
                            fg: theme.mint,
                          };

            const showAddSeats = !bookingEnded && data?.booking.status === 'ACTIVE' && !billing;
            const showCancel = !bookingEnded && data && !tab && !data.sent.length;
            const showActionsBtn = !bookingEnded && tab && tab.session.status !== 'CLOSED';
            const showTimer = !bookingEnded && data?.booking.status === 'ACTIVE' && !showCancel;
            const hasGuestMeta = Boolean(data?.booking.customerName || data?.booking.customerPhone || data?.booking.partySize);

            return (
              <>
                {/* Top row: Circular Back + Table/Seats + Status Pill */}
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                  <Pressable
                    unstable_pressDelay={0}
                    onPress={goBack}
                    style={({ pressed }) => ({
                      width: 40,
                      height: 40,
                      borderRadius: 999,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: theme.isDark ? 'rgba(139, 92, 246, 0.14)' : '#F5F3FF',
                      borderWidth: 1,
                      borderColor: theme.isDark ? 'rgba(167, 139, 250, 0.25)' : '#EDE9FE',
                      transform: [{ scale: pressed ? 0.95 : 1 }],
                    })}
                  >
                    <Ionicons name="arrow-back-outline" size={19} color={theme.isDark ? '#C4B5FD' : '#4C1D95'} />
                  </Pressable>

                  <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        {data?.booking.layout?.length === 1 && data.booking.layout[0].seats?.length ? (
                          <>
                            <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 19, lineHeight: 23, color: theme.content }}>
                              Table {data.booking.layout[0].table}
                            </Text>
                            <View
                              style={{
                                borderRadius: 999,
                                backgroundColor: theme.isDark ? 'rgba(129, 140, 248, 0.18)' : '#EDE9FE',
                                paddingHorizontal: 9,
                                paddingVertical: 3,
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: FONTS.sansBold,
                                  fontSize: 11.5,
                                  color: theme.isDark ? '#C7D2FE' : '#4338CA',
                                }}
                              >
                                {data.booking.layout[0].seats.length > 1 ? 'Seats' : 'Seat'}{' '}
                                {data.booking.layout[0].seats.join(', ')}
                              </Text>
                            </View>
                          </>
                        ) : (
                          <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 19, lineHeight: 23, color: theme.content }}>
                            {data ? layoutLabel(data.booking.layout) : 'Loading…'}
                          </Text>
                        )}
                      </View>

                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          borderRadius: 999,
                          backgroundColor: statusChip.bg,
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                        }}
                      >
                        <View style={{ width: 6, height: 6, borderRadius: 999, backgroundColor: statusChip.dot }} />
                        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11.5, color: statusChip.fg }}>
                          {statusChip.label}
                        </Text>
                      </View>
                    </View>

                    {data?.booking.partySize ? (
                      <View style={{ flexDirection: 'row' }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            borderRadius: 999,
                            backgroundColor: theme.isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
                            paddingHorizontal: 9,
                            paddingVertical: 3,
                          }}
                        >
                          <Ionicons name="people" size={13} color={theme.isDark ? '#93C5FD' : '#3B82F6'} />
                          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: theme.content }}>
                            {data.booking.partySize} {data.booking.partySize === 1 ? 'guest' : 'guests'}
                            {data.booking.sponsorPays ? ' · One pays' : ''}
                          </Text>
                        </View>
                      </View>
                    ) : null}

                    {(tab || data?.sent?.length || draftCount > 0) ? (
                      <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12.5, color: theme.contentMuted }}>
                        {statusChip.text}
                      </Text>
                    ) : null}

                    {hasGuestMeta && (data?.booking.customerName || data?.booking.customerPhone) ? (
                      <View style={{ gap: 3 }}>
                        {data.booking.customerName ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Ionicons name="person-outline" size={14} color={theme.isDark ? '#A5B4FC' : '#4F46E5'} />
                            <Text numberOfLines={1} style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.isDark ? '#A5B4FC' : '#4338CA' }}>
                              {data.booking.customerName}
                            </Text>
                          </View>
                        ) : null}
                        {data.booking.customerPhone ? (
                          <Pressable
                            onPress={() => Linking.openURL(`tel:${data.booking.customerPhone}`)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                          >
                            <Ionicons name="call-outline" size={14} color={theme.isDark ? '#5EEAD4' : '#0F766E'} />
                            <Text
                              style={{
                                fontFamily: FONTS.sansBold,
                                fontSize: 13.5,
                                color: theme.isDark ? '#5EEAD4' : '#0F766E',
                                fontVariant: ['tabular-nums'],
                              }}
                            >
                              {data.booking.customerPhone}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </View>

                {/* Divider + Client-matched Action Row */}
                {(showAddSeats || showCancel || showTimer || showActionsBtn) ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      paddingTop: 10,
                      borderTopWidth: 1,
                      borderTopColor: theme.line,
                    }}
                  >
                    {showAddSeats ? (
                      <Pressable
                        disabled={!online || busy}
                        unstable_pressDelay={0}
                        onPress={() => setAddSeatsOpen(true)}
                        style={({ pressed }) => ({
                          flex: 1,
                          minHeight: 40,
                          borderRadius: 12,
                          borderWidth: 1.5,
                          borderColor: theme.isDark ? 'rgba(96, 165, 250, 0.35)' : '#93C5FD',
                          backgroundColor: theme.isDark ? 'rgba(59, 130, 246, 0.14)' : '#EFF6FF',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          paddingHorizontal: 10,
                          opacity: !online || busy ? 0.5 : pressed ? 0.88 : 1,
                        })}
                      >
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={theme.isDark ? '#93C5FD' : '#1E40AF'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <Rect x={6} y={3} width={12} height={10} rx={2} />
                          <Path d="M5 10H3v8h18v-8h-2M5 18v4m14-4v4M6 13h12v5" />
                        </Svg>
                        <Text numberOfLines={1} style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: theme.isDark ? '#93C5FD' : '#1E3A8A' }}>
                          Add Table
                        </Text>
                      </Pressable>
                    ) : null}

                    {showCancel ? (
                      <Pressable
                        disabled={busy || !online}
                        unstable_pressDelay={0}
                        onPress={() => {
                          setCancelError('');
                          setCancelOpen(true);
                        }}
                        style={({ pressed }) => ({
                          flex: 1,
                          minHeight: 40,
                          borderRadius: 12,
                          borderWidth: 1.5,
                          borderColor: theme.isDark ? 'rgba(251, 113, 133, 0.35)' : '#FCA5A5',
                          backgroundColor: theme.isDark ? 'rgba(244, 63, 94, 0.14)' : '#FEF2F2',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          paddingHorizontal: 10,
                          opacity: busy || !online ? 0.5 : pressed ? 0.88 : 1,
                        })}
                      >
                        <Ionicons name="close-circle-outline" size={16} color={theme.isDark ? '#FDA4AF' : '#BE123C'} />
                        <Text numberOfLines={1} style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: theme.isDark ? '#FDA4AF' : '#BE123C' }}>
                          Cancel
                        </Text>
                      </Pressable>
                    ) : null}

                    {showTimer ? (
                      <BookingTimer
                        startedAt={data.booking.createdAt}
                        style={{ minHeight: 38, paddingHorizontal: 12, justifyContent: 'center' }}
                      />
                    ) : null}

                    {showActionsBtn ? (
                      <Pressable
                        unstable_pressDelay={0}
                        onPress={openActions}
                        accessibilityLabel="More booking actions"
                        style={({ pressed }) => ({
                          width: 40,
                          height: 40,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: theme.surfaceSoft,
                          borderWidth: 1,
                          borderColor: theme.line,
                          transform: [{ scale: pressed ? 0.95 : 1 }],
                        })}
                      >
                        <Ionicons name="ellipsis-horizontal" size={18} color={theme.contentMuted} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                {!bookingEnded && tab && tab.session.status !== 'CLOSED' ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      paddingTop: 10,
                      borderTopWidth: 1,
                      borderTopColor: theme.line,
                    }}
                  >
                    {tab.session.status === 'OPEN' ? (
                      <Pressable
                        disabled={busy || !online || needsVerification}
                        unstable_pressDelay={0}
                        onPress={guardedRequestBill}
                        style={({ pressed }) => {
                          const dis = busy || !online || needsVerification;
                          return {
                            flex: 1,
                            minHeight: 42,
                            borderRadius: 12,
                            borderWidth: 1.5,
                            borderColor: dis
                              ? theme.isDark ? 'transparent' : '#E2E8F0'
                              : theme.isDark ? 'rgba(52, 211, 153, 0.35)' : 'rgba(52, 211, 153, 0.75)',
                            backgroundColor: dis
                              ? theme.isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9'
                              : theme.isDark ? 'rgba(16, 185, 129, 0.15)' : 'rgba(236, 253, 245, 0.95)',
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            paddingHorizontal: 14,
                            elevation: dis ? 0 : 1,
                            shadowColor: '#059669',
                            shadowOpacity: dis ? 0 : 0.1,
                            shadowRadius: 4,
                            shadowOffset: { width: 0, height: 2 },
                            transform: [{ scale: pressed && !dis ? 0.98 : 1 }],
                          };
                        }}
                      >
                        <Ionicons
                          name="receipt-outline"
                          size={16}
                          color={
                            busy || !online || needsVerification
                              ? theme.isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8'
                              : theme.isDark ? '#A7F3D0' : '#065F46'
                          }
                        />
                        <Text
                          numberOfLines={1}
                          style={{
                            fontFamily: FONTS.sansBold,
                            fontSize: 14,
                            color:
                              busy || !online || needsVerification
                                ? theme.isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8'
                                : theme.isDark ? '#A7F3D0' : '#065F46',
                          }}
                        >
                          Close & Bill
                        </Text>
                        <Ionicons
                          name="chevron-forward-outline"
                          size={16}
                          color={
                            busy || !online || needsVerification
                              ? theme.isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8'
                              : theme.isDark ? '#A7F3D0' : '#065F46'
                          }
                        />
                      </Pressable>
                    ) : null}

                    <Pressable
                      accessibilityLabel="Print Bill"
                      unstable_pressDelay={0}
                      onPress={openPrint}
                      style={({ pressed }) => ({
                        width: 42,
                        height: 42,
                        borderRadius: 12,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 1.5,
                        borderColor: theme.isDark ? 'rgba(255,255,255,0.2)' : 'rgba(203, 213, 225, 0.85)',
                        backgroundColor: theme.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(248, 250, 252, 0.95)',
                        transform: [{ scale: pressed ? 0.95 : 1 }],
                      })}
                    >
                      <Ionicons name="print-outline" size={20} color={theme.isDark ? '#FFFFFF' : '#334155'} />
                    </Pressable>
                  </View>
                ) : null}
              </>
            );
          })()}
        </GlassCard>

        {bookingEnded ? (
          <GlassCard style={{ gap: 14, padding: 18, alignItems: 'center' }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 999,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: bookingClosed ? theme.mintBg : theme.roseBg,
                borderWidth: 1,
                borderColor: bookingClosed ? theme.mintBorder : theme.roseBorder,
              }}
            >
              <Ionicons
                name={bookingClosed ? 'checkmark-circle-outline' : 'close-circle-outline'}
                size={26}
                color={bookingClosed ? theme.mint : theme.rose}
              />
            </View>
            <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content, textAlign: 'center' }}>
              {bookingClosed ? 'Session already closed' : bookingCancelled ? 'Booking cancelled' : 'Booking no longer active'}
            </Text>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: 20, color: theme.contentMuted, textAlign: 'center' }}>
              {bookingClosed
                ? 'This table session has already been closed and its seats are now free.'
                : 'This booking is no longer active and its seats are now free.'}
            </Text>
            <View style={{ width: '100%', gap: 10, alignItems: 'center' }}>
              <PrimaryButton
                title="Back to Tables"
                icon="arrow-back-outline"
                style={{ width: r.isTablet ? 280 : '100%', alignSelf: 'center' }}
                onPress={() => navigation.goBack()}
              />
              {receiptSessionId && !bookingRemoved ? (
                <GhostButton
                  title="View / Print Receipt"
                  icon="print-outline"
                  style={{ width: r.isTablet ? 280 : '100%', alignSelf: 'center' }}
                  onPress={() => {
                    setPaidNote(false);
                    setPrintId(receiptSessionId);
                  }}
                />
              ) : null}
            </View>
          </GlassCard>
        ) : (
        <>
        <View style={{ gap: r.gap }}>
        {billing ? (
          <View style={{ borderRadius: 16, backgroundColor: theme.skyBg, borderWidth: 1, borderColor: theme.skyBorder, padding: 12 }}>
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.sky, textAlign: 'center' }}>
              Bill requested — adding items is locked.
            </Text>
          </View>
        ) : null}

        {billing ? (
          <View style={{ gap: 6 }}>
            <ForestPillButton
              title="Collect payment & close"
              icon="checkmark-outline"
              disabled={busy || needsVerification || tab.items.some((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED')}
              onPress={() => setPaying(true)}
            />
            {tab.items.some((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED') ? (
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted, textAlign: 'center' }}>
                Resolve disputed / void-pending items first.
              </Text>
            ) : null}
          </View>
        ) : null}
        </View>

        {/* Segmented Menu Tabs + Order Button */}
        <SegmentedMenuTabs view={view} onSelect={selectPanel} theme={theme} isCompact={r.isCompact} isTablet={r.isTablet} />

        <View
          onLayout={(e) => {
            menuAreaYRef.current = e.nativeEvent.layout.y;
            syncFloatingOrderBar(scrollYRef.current);
          }}
        >
        <PanelMotionView motionKey={view} order={['bar', 'beverages', 'food', 'tobacco', 'order']}>
        {view !== 'order' ? (
          <View style={{ gap: 8 }}>
            <View
              onLayout={(e) => {
                searchRowBottomOffsetRef.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
                syncFloatingOrderBar(scrollYRef.current);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <Pressable
                unstable_pressDelay={0}
                onPress={() => setSearchOpen(true)}
                accessibilityLabel="Search all menu items"
                style={({ pressed }) => ({
                  flex: 1,
                  minWidth: 0,
                  height: r.isTablet ? 48 : 42,
                  borderRadius: 999,
                  borderWidth: 1.5,
                  borderColor: theme.isDark ? 'rgba(167,139,250,0.35)' : '#C4B5FD',
                  backgroundColor: theme.isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF',
                  paddingLeft: 7,
                  paddingRight: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  elevation: 2,
                  shadowColor: '#6D28D9',
                  shadowOpacity: 0.08,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 3 },
                  opacity: pressed ? 0.88 : 1,
                })}
              >
                <View
                  style={{
                    width: r.isTablet ? 32 : 28,
                    height: r.isTablet ? 32 : 28,
                    borderRadius: 11,
                    backgroundColor: theme.isDark ? 'rgba(167,139,250,0.2)' : 'rgba(139,92,246,0.1)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="search-outline" size={r.isTablet ? 17 : 15} color={theme.isDark ? '#C4B5FD' : '#6D28D9'} />
                </View>
                <Text
                  numberOfLines={1}
                  style={{ flex: 1, fontFamily: FONTS.sansMedium, fontSize: r.isTablet ? 15 : 13.5, color: theme.placeholder }}
                >
                  Search Beer, Whisky, Food…
                </Text>
              </Pressable>

              {!r.isTablet ? (
                <Pressable
                  unstable_pressDelay={0}
                  onPress={openOrderTab}
                  accessibilityLabel={`View order (${draftCount} items)`}
                  style={({ pressed }) => ({
                    height: 42,
                    borderRadius: 999,
                    overflow: 'hidden',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingHorizontal: 13,
                    borderWidth: draftCount > 0 ? 0 : 1,
                    borderColor: theme.isDark ? 'rgba(255,255,255,0.15)' : '#DDD6F5',
                    backgroundColor: draftCount > 0 ? 'transparent' : theme.isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
                    elevation: draftCount > 0 ? 5 : theme.isDark ? 0 : 2,
                    shadowColor: draftCount > 0 ? '#15803D' : '#6D28D9',
                    shadowOpacity: draftCount > 0 ? 0.28 : theme.isDark ? 0 : 0.08,
                    shadowRadius: 8,
                    shadowOffset: { width: 0, height: 3 },
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  })}
                >
                  {draftCount > 0 ? (
                    <LinearGradient
                      colors={['#16A34A', '#15803D']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                    />
                  ) : null}
                  <Ionicons name="cart-outline" size={16} color={draftCount > 0 ? '#FFFFFF' : theme.isDark ? theme.content : '#25213A'} />
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: draftCount > 0 ? '#FFFFFF' : theme.isDark ? theme.content : '#25213A' }}>
                    {draftCount}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  unstable_pressDelay={0}
                  onPress={openOrderTab}
                  style={({ pressed }) => ({
                    height: 48,
                    borderRadius: 14,
                    overflow: 'hidden',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    paddingHorizontal: 16,
                    elevation: 4,
                    shadowColor: '#15803D',
                    shadowOpacity: 0.24,
                    shadowRadius: 8,
                    shadowOffset: { width: 0, height: 4 },
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                  })}
                >
                  <LinearGradient
                    colors={['#16A34A', '#15803D']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                  />
                  <Ionicons name="cart-outline" size={17} color="#FFFFFF" />
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 15, color: '#FFFFFF' }}>
                    {draftCount > 0 ? `Place Order · ${rupees(draftTotal)}` : 'Place Order'}
                  </Text>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      backgroundColor: '#FFFFFF',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 12, color: '#15803D' }}>{draftCount}</Text>
                  </View>
                  <Ionicons name="chevron-forward-outline" size={15} color="#FFFFFF" />
                </Pressable>
              )}
            </View>

            {(() => {
              const renderCategoryButton = (c, fromSheet = false) => {
                const active = c === activeCat;
                const textColor = active ? '#FFFFFF' : theme.isDark ? theme.content : '#25213A';
                return (
                  <Pressable
                    key={c}
                    unstable_pressDelay={0}
                    onPress={() => {
                      setCat(c);
                      if (fromSheet) setCatSheetOpen(false);
                    }}
                    style={({ pressed }) => ({
                      borderRadius: 999,
                      overflow: 'hidden',
                      borderWidth: 1.5,
                      borderColor: active
                        ? 'transparent'
                        : theme.isDark
                          ? 'rgba(167, 139, 250, 0.4)'
                          : '#DDD6F5',
                      backgroundColor: active
                        ? '#6D28D9'
                        : theme.isDark
                          ? 'rgba(255, 255, 255, 0.06)'
                          : '#FFFFFF',
                      elevation: active ? 5 : theme.isDark ? 0 : 2,
                      shadowColor: active ? '#7C3AED' : '#6D28D9',
                      shadowOpacity: active ? 0.3 : theme.isDark ? 0 : 0.08,
                      shadowRadius: 8,
                      shadowOffset: { width: 0, height: 3 },
                      transform: [{ scale: pressed ? 0.97 : 1 }],
                    })}
                  >
                    {active ? (
                      <LinearGradient
                        colors={theme.selectedGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{
                          paddingLeft: 10,
                          paddingRight: 8,
                          paddingVertical: 5,
                          minHeight: 34,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <Text style={{ fontSize: 14, lineHeight: 17, color: '#FFFFFF' }}>{subCategoryEmoji(c, menuType)}</Text>
                        <Text numberOfLines={1} style={{ fontFamily: FONTS.sansBold, fontSize: 12.5, color: '#FFFFFF', flexShrink: 1 }}>{c}</Text>
                        <View
                          style={{
                            width: 17,
                            height: 17,
                            borderRadius: 999,
                            backgroundColor: '#FFFFFF',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="#5B21B6" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M20 6 9 17l-5-5" />
                          </Svg>
                        </View>
                      </LinearGradient>
                    ) : (
                      <View
                        style={{
                          paddingHorizontal: 11,
                          paddingVertical: 5,
                          minHeight: 34,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <Text style={{ fontSize: 14, lineHeight: 17, color: textColor }}>{subCategoryEmoji(c, menuType)}</Text>
                        <Text numberOfLines={1} style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: textColor, flexShrink: 1 }}>{c}</Text>
                      </View>
                    )}
                  </Pressable>
                );
              };

              const orderedCats = menuType === 'BAR' ? barCategoryGroups.flat() : cats;
              if (orderedCats.length === 0) return null;

              if (r.isTablet && menuType === 'BAR') {
                return (
                  <View
                    style={{
                      borderRadius: 15,
                      borderWidth: 1,
                      borderColor: theme.line,
                      backgroundColor: theme.isDark ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.88)',
                      padding: 10,
                      gap: 8,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderBottomWidth: 1,
                        borderBottomColor: theme.line,
                        paddingBottom: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={theme.isDark ? '#818CF8' : '#4F46E5'} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                          <Line x1="4" x2="4" y1="21" y2="14" />
                          <Line x1="4" x2="4" y1="10" y2="3" />
                          <Line x1="12" x2="12" y1="21" y2="12" />
                          <Line x1="12" x2="12" y1="8" y2="3" />
                          <Line x1="20" x2="20" y1="21" y2="16" />
                          <Line x1="20" x2="20" y1="12" y2="3" />
                          <Line x1="2" x2="6" y1="14" y2="14" />
                          <Line x1="10" x2="14" y1="8" y2="8" />
                          <Line x1="18" x2="22" y1="16" y2="16" />
                        </Svg>
                        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: theme.contentMuted }}>
                          Filter by Category
                        </Text>
                      </View>
                      {activeCat ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: theme.mintBorder,
                            backgroundColor: theme.mintBg,
                            paddingHorizontal: 9,
                            paddingVertical: 2.5,
                          }}
                        >
                          <View style={{ width: 6, height: 6, borderRadius: 999, backgroundColor: '#10B981' }} />
                          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, color: theme.mint }}>
                            Active: {activeCat}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {barCategoryGroups.map((categories, index) =>
                      categories.length > 0 ? (
                        <View key={index} style={{ gap: 5 }}>
                          <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 10.5, letterSpacing: 0.7, color: theme.contentMuted }}>
                            {index ? `IMPORTED (${categories.length})` : `DOMESTIC (${categories.length})`}
                          </Text>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                            {categories.map((category) => renderCategoryButton(category, false))}
                          </View>
                        </View>
                      ) : null
                    )}
                  </View>
                );
              }

              return (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {orderedCats.length > 1 ? (
                    <Pressable
                      unstable_pressDelay={0}
                      onPress={() => setCatSheetOpen(true)}
                      accessibilityLabel="Open all categories"
                      style={({ pressed }) => ({
                        height: 34,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: theme.isDark ? 'rgba(129,140,248,0.35)' : 'rgba(165,180,252,0.8)',
                        backgroundColor: theme.isDark ? 'rgba(99,102,241,0.2)' : '#EEF2FF',
                        paddingHorizontal: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        elevation: theme.isDark ? 0 : 2,
                        shadowColor: '#6D28D9',
                        shadowOpacity: theme.isDark ? 0 : 0.08,
                        shadowRadius: 5,
                        shadowOffset: { width: 0, height: 2 },
                        transform: [{ scale: pressed ? 0.95 : 1 }],
                      })}
                    >
                      <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={theme.isDark ? '#C7D2FE' : '#3730A3'} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round">
                        <Rect width={7} height={7} x={3} y={3} rx={1} />
                        <Rect width={7} height={7} x={14} y={3} rx={1} />
                        <Rect width={7} height={7} x={14} y={14} rx={1} />
                        <Rect width={7} height={7} x={3} y={14} rx={1} />
                      </Svg>
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: theme.isDark ? '#C7D2FE' : '#3730A3' }}>
                        All ({orderedCats.length})
                      </Text>
                    </Pressable>
                  ) : null}

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    style={{ flex: 1, overflow: 'visible' }}
                    contentContainerStyle={{ alignItems: 'center', gap: 6, paddingVertical: 4, paddingRight: 8 }}
                  >
                    {orderedCats.map((category) => renderCategoryButton(category, false))}
                  </ScrollView>
                </View>
              );
            })()}

            {/* Menu Products */}
            <PanelMotionView motionKey={activeCat} order={menuType === 'BAR' ? barCategoryGroups.flat() : cats} style={{ gap: 8 }}>
            {visibleProducts.length === 0 ? (
              <GlassCard style={{ paddingVertical: 24, alignItems: 'center' }}>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted, textAlign: 'center' }}>
                  No available items in this selection.
                </Text>
              </GlassCard>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {visibleProducts.map((m) => (
                <MenuProductCard
                  key={`${m.type}-${m.category}-${m.name}-${m.origin}`}
                  product={m}
                  icon={subCategoryEmoji(m.category, m.type)}
                  quantities={quantities}
                  pendingVariants={pendingVariants}
                  busy={busy}
                  canAdd={canAdd}
                  compact={!r.isTablet}
                  onQuantityChange={changeQuantity}
                  style={{ width: r.colWidth(r.twoColOnTablet) }}
                />
              ))}
              </View>
            )}
            </PanelMotionView>
          </View>
        ) : (
          /* Order Pane */
          <View style={{ gap: 14 }}>
            <Pressable
              unstable_pressDelay={0}
              onPress={() => selectPanel('bar')}
              style={({ pressed }) => ({
                minHeight: 66,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: theme.isDark ? 'rgba(129, 140, 248, 0.35)' : '#C7D2FE',
                backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.2)' : '#EEF2FF',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingHorizontal: 16,
                paddingVertical: 10,
                transform: [{ scale: pressed ? 0.985 : 1 }],
              })}
            >
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: theme.isDark ? 'rgba(129, 140, 248, 0.3)' : '#C7D2FE',
                  backgroundColor: theme.isDark ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.9)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="arrow-back-outline" size={20} color={theme.isDark ? '#FFFFFF' : '#4338CA'} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 16, color: theme.isDark ? '#FFFFFF' : '#1E1B4B' }}>
                  Back to menu
                </Text>
                <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: theme.isDark ? '#C7D2FE' : '#4338CA' }}>
                  Browse drinks & food · Add more items
                </Text>
              </View>
            </Pressable>

            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: '#6366F1' }} />
                <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 12, letterSpacing: 0.9, textTransform: 'uppercase', color: theme.contentMuted }}>
                  New order (not sent)
                </Text>
              </View>
              {!draft ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    borderRadius: 24,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderColor: theme.isDark ? 'rgba(129, 140, 248, 0.25)' : 'rgba(165, 180, 252, 0.6)',
                    backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.05)' : 'rgba(238, 242, 255, 0.45)',
                    paddingVertical: 18,
                    paddingHorizontal: 16,
                  }}
                >
                  <Text style={{ fontSize: 18 }}>🍹</Text>
                  <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: theme.contentMuted }}>
                    Pick items from the menu to start a new order
                  </Text>
                </View>
              ) : (
                <GlassCard borderColor={theme.accentBorder} style={{ gap: 12, borderRadius: 24 }}>
                  {draft.items.map((i, idx) => {
                    const lineTotal = i.amount ?? i.price * i.qty;
                    return (
                      <View
                        key={i.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 12,
                          paddingBottom: idx < draft.items.length - 1 ? 10 : 0,
                          borderBottomWidth: idx < draft.items.length - 1 ? 1 : 0,
                          borderBottomColor: theme.line,
                        }}
                      >
                        <Text style={{ fontSize: 26, lineHeight: 30, color: theme.content }}>{iconFor(i.name, i.type)}</Text>
                        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                            <View
                              style={{
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: theme.isDark ? 'rgba(251, 113, 133, 0.3)' : 'rgba(136, 19, 55, 0.2)',
                                backgroundColor: theme.isDark ? 'rgba(244, 63, 94, 0.2)' : 'rgba(136, 19, 55, 0.1)',
                                paddingHorizontal: 10,
                                paddingVertical: 2,
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: FONTS.displayExtra,
                                  fontSize: 16,
                                  color: theme.isDark ? '#FECDD3' : '#881337',
                                  fontVariant: ['tabular-nums'],
                                }}
                              >
                                {i.qty} ×
                              </Text>
                            </View>
                            <Text style={{ flexShrink: 1, fontFamily: FONTS.sansBold, fontSize: 15, color: theme.content }}>
                              {i.name}
                            </Text>
                            {i.offer ? <Chip label={i.offer.label} tone="mint" /> : null}
                          </View>
                          {i.waiterNote ? (
                            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12.5, color: theme.isDark ? '#FCD34D' : '#B45309' }}>
                              📝 {i.waiterNote}
                            </Text>
                          ) : null}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text
                              style={{
                                fontFamily: FONTS.displayExtra,
                                fontSize: 16.5,
                                color: theme.isDark ? '#7DD3FC' : '#1D4ED8',
                                fontVariant: ['tabular-nums'],
                              }}
                            >
                              {rupees(lineTotal)}
                            </Text>
                            {i.discount > 0 ? (
                              <Text
                                style={{
                                  fontFamily: FONTS.sans,
                                  fontSize: 12,
                                  color: theme.contentSubtle,
                                  textDecorationLine: 'line-through',
                                  fontVariant: ['tabular-nums'],
                                }}
                              >
                                {rupees(i.price * i.qty)}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                        <Pressable
                          onPress={() => {
                            setNoting(i);
                            setText(i.waiterNote || '');
                          }}
                          accessibilityLabel="Note"
                          style={({ pressed }) => ({
                            width: 42,
                            height: 42,
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: theme.isDark ? 'rgba(251, 191, 36, 0.25)' : 'rgba(252, 211, 77, 0.65)',
                            backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255, 251, 235, 0.9)',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transform: [{ scale: pressed ? 0.95 : 1 }],
                          })}
                        >
                          <Text style={{ fontSize: 16 }}>📝</Text>
                        </Pressable>
                      </View>
                    );
                  })}

                  {draft.offerDiscount > 0 ? (
                    <View
                      style={{
                        borderTopWidth: 1,
                        borderTopColor: theme.line,
                        paddingTop: 10,
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}
                    >
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.mint }}>Offer discount</Text>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.mint, fontVariant: ['tabular-nums'] }}>
                        −{rupees(draft.offerDiscount)}
                      </Text>
                    </View>
                  ) : null}

                  <View
                    style={{
                      ...(draft.offerDiscount > 0 ? { paddingTop: 2 } : { borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 12 }),
                      gap: 2,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 18, color: theme.content }}>Total</Text>
                      <Text
                        style={{
                          fontFamily: FONTS.displayExtra,
                          fontSize: 19,
                          color: theme.isDark ? '#7DD3FC' : '#1D4ED8',
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {rupees(draftTotal)}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 11.5, color: theme.contentMuted }}>
                      Excludes GST & VAT · applied on final bill
                    </Text>
                  </View>

                  <ForestPillButton
                    title={busy ? 'Sending…' : 'Confirm with Customer'}
                    icon="send-outline"
                    pulseIcon
                    loading={busy}
                    disabled={busy || !online}
                    style={r.isTablet ? { alignSelf: 'flex-end' } : undefined}
                    onPress={sendOrder}
                  />
                </GlassCard>
              )}
            </View>

            {data?.sent?.length > 0 ? (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: '#F59E0B' }} />
                  <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 12, letterSpacing: 0.9, textTransform: 'uppercase', color: theme.isDark ? '#FCD34D' : '#B45309' }}>
                    Waiting for customer to scan
                  </Text>
                </View>
                {data.sent.map((sentRound) => {
                  const scanCount = sentRound.items.reduce((n, item) => n + item.qty, 0);
                  return (
                    <Pressable
                      key={sentRound.id}
                      unstable_pressDelay={0}
                      onPress={() => {
                        setQrJoin(false);
                        setQrToken(sentRound.token);
                      }}
                      style={({ pressed }) => ({
                        transform: [{ scale: pressed ? 0.985 : 1 }],
                      })}
                    >
                      <GlassCard
                        borderColor={theme.isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(251, 191, 36, 0.7)'}
                        style={{
                          gap: 10,
                          borderRadius: 24,
                          backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.08)' : '#FFFFFF',
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            paddingBottom: 10,
                            borderBottomWidth: 1,
                            borderBottomColor: theme.line,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                            <View
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: 10,
                                backgroundColor: 'rgba(245, 158, 11, 0.15)',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Text style={{ fontSize: 14 }}>📲</Text>
                            </View>
                            <Text numberOfLines={1} style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 13, color: theme.isDark ? '#FCD34D' : '#B45309' }}>
                              {scanCount} {scanCount === 1 ? 'item' : 'items'} · Scan pending
                            </Text>
                          </View>
                          <View style={{ borderRadius: 999, overflow: 'hidden', elevation: 2, shadowColor: '#7C3AED', shadowOpacity: 0.25, shadowRadius: 6 }}>
                            <LinearGradient
                              colors={['#7C3AED', '#5B21B6']}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 0 }}
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 5 }}
                            >
                              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: '#FFFFFF' }}>Show QR</Text>
                              <Ionicons name="chevron-forward-outline" size={13} color="#FFFFFF" />
                            </LinearGradient>
                          </View>
                        </View>
                        <View style={{ gap: 6 }}>
                          {sentRound.items.map((item, idx) => (
                            <View key={item.id || idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <View
                                style={{
                                  borderRadius: 999,
                                  borderWidth: 1,
                                  borderColor: theme.isDark ? 'rgba(251, 113, 133, 0.3)' : 'rgba(136, 19, 55, 0.2)',
                                  backgroundColor: theme.isDark ? 'rgba(244, 63, 94, 0.2)' : 'rgba(136, 19, 55, 0.1)',
                                  paddingHorizontal: 10,
                                  paddingVertical: 2,
                                }}
                              >
                                <Text
                                  style={{
                                    fontFamily: FONTS.displayExtra,
                                    fontSize: 15.5,
                                    color: theme.isDark ? '#FECDD3' : '#881337',
                                    fontVariant: ['tabular-nums'],
                                  }}
                                >
                                  {item.qty} ×
                                </Text>
                              </View>
                              <Text style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 14.5, color: theme.content }}>
                                {item.name}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </GlassCard>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: tab ? '#10B981' : '#94A3B8' }} />
                <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 12, letterSpacing: 0.9, textTransform: 'uppercase', color: theme.contentMuted }}>
                  Live tab{' '}
                  {tab ? (
                    <Text style={{ color: theme.isDark ? '#7DD3FC' : '#1D4ED8' }}>
                      · {rupees(tab.totals.confirmedTotal)} confirmed
                    </Text>
                  ) : null}
                </Text>
              </View>
              {!tab ? (
                <View
                  style={{
                    borderRadius: 24,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderColor: theme.line,
                    backgroundColor: theme.isDark ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.75)',
                    paddingVertical: 20,
                    paddingHorizontal: 16,
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Text style={{ fontSize: 20 }}>🧾</Text>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.content }}>
                    No tab yet
                  </Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted, textAlign: 'center' }}>
                    It opens when the customer scans the first QR.
                  </Text>
                </View>
              ) : (
                [...tab.rounds].reverse().map((r, idx) => {
                  const list = tab.items.filter((i) => i.roundId === r.id);
                  const pendingN = list.filter((i) => i.status === 'PENDING').length;
                  const isLatest = idx === 0;
                  return (
                    <View key={r.id} style={{ gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View
                            style={{
                              borderRadius: 999,
                              paddingHorizontal: 10,
                              paddingVertical: 3,
                              borderWidth: isLatest ? 1 : 0,
                              borderColor: isLatest ? theme.accentBorder : 'transparent',
                              backgroundColor: isLatest ? theme.accentBg : theme.surfaceSoft,
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: isLatest ? FONTS.sansBold : FONTS.sansSemi,
                                fontSize: 12,
                                textTransform: 'uppercase',
                                letterSpacing: 0.6,
                                color: isLatest ? theme.accent : theme.contentMuted,
                              }}
                            >
                              Round {r.n}
                            </Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            {isLatest ? (
                              <Ionicons name="time-outline" size={14} color={theme.contentMuted} />
                            ) : null}
                            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.contentMuted }}>
                              {timeOf(r.claimedAt)}
                            </Text>
                          </View>
                        </View>
                        {r.ackedAt ? (
                          <Chip label="Verified" icon="checkmark-circle-outline" tone="mint" />
                        ) : pendingN > 0 ? (
                          <Chip label={`${pendingN} not confirmed yet`} tone="amber" />
                        ) : (
                          <Chip label="Ready to verify" tone="mint" />
                        )}
                      </View>

                      {list.map((i) => (
                        <GlassCard key={i.id} style={{ gap: 10, borderRadius: 24 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                            <Text style={{ fontSize: 25, lineHeight: 30, marginTop: 1, color: theme.content }}>{iconFor(i.name, i.type)}</Text>
                            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                                <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                                  <View
                                    style={{
                                      borderRadius: 999,
                                      borderWidth: 1,
                                      borderColor: theme.isDark ? 'rgba(251, 113, 133, 0.3)' : 'rgba(136, 19, 55, 0.2)',
                                      backgroundColor: theme.isDark ? 'rgba(244, 63, 94, 0.2)' : 'rgba(136, 19, 55, 0.1)',
                                      paddingHorizontal: 9,
                                      paddingVertical: 2,
                                    }}
                                  >
                                    <Text
                                      style={{
                                        fontFamily: FONTS.displayExtra,
                                        fontSize: 15.5,
                                        color: theme.isDark ? '#FECDD3' : '#881337',
                                        fontVariant: ['tabular-nums'],
                                      }}
                                    >
                                      {i.qty} ×
                                    </Text>
                                  </View>
                                  <Text style={{ flexShrink: 1, fontFamily: FONTS.sansBold, fontSize: 15, color: theme.content }}>
                                    {i.name}
                                  </Text>
                                  {i.offer ? <Chip label={i.offer.label} tone="mint" /> : null}
                                </View>
                                <StatusBadge status={i.status} />
                              </View>
                              <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                                <Text
                                  style={{
                                    fontFamily: FONTS.displayExtra,
                                    fontSize: 15.5,
                                    color: theme.isDark ? '#7DD3FC' : '#1D4ED8',
                                    fontVariant: ['tabular-nums'],
                                    ...(i.status === 'VOIDED' ? { textDecorationLine: 'line-through', opacity: 0.6 } : null),
                                  }}
                                >
                                  {rupees(i.amount ?? i.price * i.qty)}
                                </Text>
                                {i.discount > 0 ? (
                                  <Text
                                    style={{
                                      fontFamily: FONTS.sans,
                                      fontSize: 11.5,
                                      color: theme.contentSubtle,
                                      textDecorationLine: 'line-through',
                                      fontVariant: ['tabular-nums'],
                                    }}
                                  >
                                    {' '}
                                    {rupees(i.price * i.qty)}
                                  </Text>
                                ) : null}{' '}
                                · {timeOf(i.createdAt)} · {i.waiter}
                              </Text>
                            </View>
                          </View>

                          {i.waiterNote ? (
                            <View style={{ borderRadius: 10, backgroundColor: theme.surfaceSoft, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Ionicons name="create-outline" size={14} color={theme.content} />
                              <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.content, flex: 1 }}>
                                {i.waiterNote}
                              </Text>
                            </View>
                          ) : null}
                          {i.voidReason ? (
                            <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.sky }}>
                              {i.status === 'VOIDED' ? 'Cancelled' : 'Cancellation requested'}: “{i.voidReason}”
                            </Text>
                          ) : null}

                          <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
                            {r.ackedAt ? (
                              <Pressable
                                disabled={!canAdd || busy}
                                unstable_pressDelay={0}
                                onPress={() => {
                                  setRepeating(i);
                                  setRepeatQty(i.qty);
                                }}
                                style={({ pressed }) => ({
                                  flex: 1,
                                  minHeight: 38,
                                  borderRadius: 12,
                                  borderWidth: 1.5,
                                  borderColor: theme.isDark ? 'rgba(56, 189, 248, 0.35)' : '#7DD3FC',
                                  backgroundColor: theme.isDark ? 'rgba(14, 165, 233, 0.12)' : '#F0F9FF',
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 5,
                                  paddingHorizontal: 8,
                                  opacity: !canAdd || busy ? 0.5 : pressed ? 0.88 : 1,
                                })}
                              >
                                <Ionicons name="repeat-outline" size={15} color={theme.isDark ? '#7DD3FC' : '#0369A1'} />
                                <Text numberOfLines={1} style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: theme.isDark ? '#7DD3FC' : '#0369A1' }}>
                                  Repeat
                                </Text>
                              </Pressable>
                            ) : null}
                            {i.status === 'PENDING' || i.status === 'CONFIRMED' ? (
                              <Pressable
                                unstable_pressDelay={0}
                                onPress={() => {
                                  setVoiding(i);
                                  setVoidReason('');
                                  setVoidDropdownOpen(false);
                                  setText('');
                                }}
                                style={({ pressed }) => ({
                                  flex: 1,
                                  minHeight: 38,
                                  borderRadius: 12,
                                  borderWidth: 1.5,
                                  borderColor: theme.isDark ? 'rgba(251, 113, 133, 0.35)' : '#FDA4AF',
                                  backgroundColor: theme.isDark ? 'rgba(244, 63, 94, 0.12)' : '#FFF1F2',
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 5,
                                  paddingHorizontal: 8,
                                  opacity: pressed ? 0.88 : 1,
                                })}
                              >
                                <Ionicons name="trash-outline" size={15} color={theme.isDark ? '#FDA4AF' : '#BE123C'} />
                                <Text numberOfLines={1} style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: theme.isDark ? '#FDA4AF' : '#BE123C' }}>
                                  Void
                                </Text>
                              </Pressable>
                            ) : null}
                            {i.status !== 'VOIDED' ? (
                              <Pressable
                                unstable_pressDelay={0}
                                onPress={() => {
                                  setNoting(i);
                                  setText(i.waiterNote || '');
                                }}
                                style={({ pressed }) => ({
                                  flex: 1,
                                  minHeight: 38,
                                  borderRadius: 12,
                                  borderWidth: 1.5,
                                  borderColor: theme.isDark ? 'rgba(251, 191, 36, 0.35)' : '#FCD34D',
                                  backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.12)' : '#FEFCE8',
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 5,
                                  paddingHorizontal: 8,
                                  opacity: pressed ? 0.88 : 1,
                                })}
                              >
                                <Ionicons name="create-outline" size={15} color={theme.isDark ? '#FCD34D' : '#92400E'} />
                                <Text numberOfLines={1} style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: theme.isDark ? '#FCD34D' : '#92400E' }}>
                                  Note
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </GlassCard>
                      ))}
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}
        </PanelMotionView>
        </View>
        </>
        )}
      </AppScrollView>

      {/* Floating draft order bar (slides up smoothly once top Place Order scrolls off screen) */}
      {canFloatDraftBar ? (
        <Animated.View
          pointerEvents={showFloatingDraftBar ? 'box-none' : 'none'}
          style={{
            position: 'absolute',
            left: r.padL,
            right: r.padR,
            bottom: r.insets.bottom + 14,
            opacity: floatingBarAnim,
            transform: [
              {
                translateY: floatingBarAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [92, 0],
                }),
              },
            ],
          }}
        >
          <View
            style={{
              borderRadius: 22,
              borderWidth: 1,
              borderColor: theme.isDark ? theme.glassBorder : '#FFFFFF',
              backgroundColor: theme.isDark ? 'rgba(9, 11, 24, 0.94)' : 'rgba(255, 255, 255, 0.96)',
              paddingHorizontal: 14,
              paddingVertical: 10,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              elevation: 8,
              shadowColor: '#141432',
              shadowOpacity: 0.16,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 6 },
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: theme.accentBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="cart-outline" size={18} color={theme.accent} />
              </View>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                {draftCount} {draftCount === 1 ? 'item' : 'items'}
              </Text>
              <View style={{ width: 1, height: 18, backgroundColor: theme.line }} />
              <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 15, color: theme.content, fontVariant: ['tabular-nums'] }}>
                {rupees(draftTotal)}
              </Text>
            </View>

            <Pressable
              unstable_pressDelay={0}
              onPress={openOrderTab}
              style={({ pressed }) => ({
                height: 44,
                borderRadius: 14,
                overflow: 'hidden',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 14,
                transform: [{ scale: pressed ? 0.98 : 1 }],
              })}
            >
              <LinearGradient
                colors={['#16A34A', '#15803D']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
              />
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: '#FFFFFF' }}>Place Order</Text>
              <Ionicons name="chevron-forward-outline" size={15} color="#FFFFFF" />
            </Pressable>
          </View>
        </Animated.View>
      ) : null}

      {/* Floating Verify Customer button */}
      {!bookingEnded && readyToVerify.length > 0 ? (
        <VerifyCustomerButton
          roundNumber={readyToVerify[0].n}
          disabled={busy || !online}
          onPress={() => setVerifying(readyToVerify[0])}
        />
      ) : null}

      <AddSeatsSheet open={addSeatsOpen} onClose={() => setAddSeatsOpen(false)} bookingId={bookingId} online={online} onSaved={load} />
      {/* Sheets */}
      <Sheet open={actionsOpen} onClose={() => setActionsOpen(false)} title="More booking actions">
        <View style={{ gap: 10 }}>
          {tab && tab.session.status !== 'CLOSED' ? (
            <>
              <GhostButton
                danger
                title="Customer left without paying"
                icon="log-out-outline"
                onPress={() => {
                  setActionsOpen(false);
                  setEscReason('');
                  setEscaping(true);
                }}
              />
              <GhostButton
                title="Restore customer access"
                icon="shield-checkmark-outline"
                disabled={!online}
                onPress={() => {
                  setActionsOpen(false);
                  setRecoveryOpen(true);
                  setRecovery(null);
                  setRecoveryPhone('');
                }}
              />
            </>
          ) : null}
          {data?.joinToken && !billing ? (
            <GhostButton
              title="Show QR again (customer lost it)"
              icon="qr-code-outline"
              onPress={() => {
                setActionsOpen(false);
                setQrJoin(true);
                setQrToken(data.joinToken);
              }}
            />
          ) : null}
        </View>
      </Sheet>

      <Sheet open={recoveryOpen} onClose={() => setRecoveryOpen(false)} title="Restore customer access">
        <View style={{ gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
            Verify the customer at this table and enter their booking mobile number. Their existing orders and bill will continue.
          </Text>
          {!recovery ? (
            <>
              <AppInput
                keyboardType="phone-pad"
                placeholder="Booking mobile number"
                value={recoveryPhone}
                onChangeText={setRecoveryPhone}
              />
              <PrimaryButton
                title="Verified customer · Show recovery QR"
                disabled={busy || !online || !recoveryPhone.trim()}
                onPress={() =>
                  run(async () =>
                    setRecovery(await staffApi.post(`/staff/bookings/${bookingId}/recovery`, { customerPhone: recoveryPhone }))
                  )
                }
              />
            </>
          ) : (
            <View style={{ alignItems: 'center', gap: 12 }}>
              <View style={{ backgroundColor: '#FFFFFF', padding: 14, borderRadius: 20 }}>
                <QRCode value={`${getApiOrigin()}/recover/${recovery.token}`} size={220} />
              </View>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted, textAlign: 'center' }}>
                Customer scans on their phone. One use only; expires at {timeOf(recovery.expiresAt)}.
              </Text>
              <GhostButton title="Generate a new QR" onPress={() => setRecovery(null)} />
            </View>
          )}
        </View>
      </Sheet>

      <Sheet open={!!qrToken} onClose={() => setQrToken(null)} title={qrJoin ? 'Re-join this tab' : (data?.booking?.customerName?.trim() ? `Welcome ${data.booking.customerName.trim()}! Scan to view your order` : 'Welcome! Scan to view your order')}>
        <View style={{ alignItems: 'center', gap: 14 }}>
          <LinearGradient
            colors={['rgba(99,102,241,0.32)', 'rgba(168,85,247,0.28)', 'rgba(34,211,238,0.32)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ padding: 6, borderRadius: 26 }}
          >
            <View style={{ backgroundColor: '#FFFFFF', padding: 14, borderRadius: 20, position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
              {qrUrl ? <QRCode value={qrUrl} size={r.isCompact ? 190 : 240} color="#312E81" backgroundColor="#FFFFFF" ecl="H" /> : null}
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  backgroundColor: '#FEF3C7',
                  borderColor: '#F59E0B',
                  borderWidth: 1.5,
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  maxWidth: 120,
                  elevation: 3,
                }}
              >
                <Text numberOfLines={1} style={{ fontFamily: FONTS.displayBold, fontSize: 13, color: '#451A03' }}>
                  {data?.booking?.customerName || 'Welcome'}
                </Text>
              </View>
            </View>
          </LinearGradient>
          {qrJoin ? (
            <View style={{ borderRadius: 14, backgroundColor: theme.surfaceSoft, padding: 12, width: '100%' }}>
              <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: theme.contentMuted, textAlign: 'center' }}>
                Scanning on a new phone sends a join request. The tab owner must approve it.
              </Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <PulsingDot color={theme.accent} />
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: theme.accent }}>
                Waiting for scan…
              </Text>
            </View>
          )}
          <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentSubtle, textAlign: 'center' }}>
            {qrUrl}
          </Text>
        </View>
      </Sheet>

      <Sheet
        open={!!verifying}
        onClose={() => setVerifying(null)}
        title={verifying ? `Scan customer · Round ${verifying.n}` : ''}
      >
        <View style={{ borderRadius: 16, backgroundColor: theme.surfaceSoft, padding: 12, marginBottom: 10 }}>
          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: theme.content }}>
            {data ? layoutLabel(data.booking.layout) : ''}
          </Text>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 17, color: theme.content, marginTop: 2 }}>
            {data?.booking?.customerName || 'Guest'}
          </Text>
        </View>
        <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted, marginBottom: 12 }}>
          Scan the QR on the customer's phone, or type the 6-digit code shown there. The customer's page shows it once every item is confirmed or rejected.
        </Text>
        {verifying ? <CodeScanner key={verifying.id} busy={busy || !online} onCode={verifyWithCode} /> : null}
      </Sheet>

      <Sheet open={escaping} onClose={() => setEscaping(false)} title="Customer left without paying">
        <View style={{ gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
            Closes the tab and frees the seats. Confirmed items {tab ? rupees(tab.totals.confirmedTotal) : ''} are recorded as unpaid.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {['Left without paying', 'Ran away', 'Refused to pay'].map((r) => (
              <Chip
                key={r}
                label={r}
                tone={escReason === r ? 'rose' : 'neutral'}
                selected={escReason === r}
                onPress={() => setEscReason(r)}
                style={{ paddingVertical: 8, paddingHorizontal: 12 }}
              />
            ))}
          </View>
          <AppInput placeholder="Reason (required)" value={escReason} onChangeText={setEscReason} />
          <GhostButton danger title="Close as unpaid" disabled={busy || escReason.trim().length < 3} onPress={markEscaped} />
        </View>
      </Sheet>

      <Sheet open={paying} onClose={() => setPaying(false)} title="Collect payment">
        <View style={{ gap: 14 }}>
          <BillCharges bill={payBill} card />

          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content }}>Discount (%)</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {['5', '10', '15'].map((pct) => {
                  const active = discount === pct;
                  return (
                    <Pressable
                      key={pct}
                      unstable_pressDelay={0}
                      onPress={() => setDiscount(pct)}
                      style={({ pressed }) => ({
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: active ? theme.accentBorder : theme.line,
                        backgroundColor: active ? theme.accentBg : theme.surfaceSoft,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        transform: [{ scale: pressed ? 0.95 : 1 }],
                      })}
                    >
                      <Text
                        style={{
                          fontFamily: FONTS.sansSemi,
                          fontSize: 12,
                          color: active ? theme.accent : theme.contentMuted,
                        }}
                      >
                        {pct}%
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: theme.line,
                backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.05)' : '#FFFFFF',
                paddingLeft: 14,
                paddingRight: 5,
                paddingVertical: 4,
              }}
            >
              <AppInput
                style={{
                  flex: 1,
                  minHeight: 38,
                  borderWidth: 0,
                  backgroundColor: 'transparent',
                  paddingHorizontal: 0,
                  paddingVertical: 6,
                }}
                keyboardType="decimal-pad"
                placeholder="Enter %"
                value={discount}
                onChangeText={(value) => {
                  if (value === '' || (/^\d{1,3}(\.\d{0,2})?$/.test(value) && Number(value) >= 1 && Number(value) <= 100)) {
                    setDiscount(value);
                  }
                }}
              />
              <Pressable
                unstable_pressDelay={0}
                disabled={
                  busy ||
                  !payBill ||
                  discount === '' ||
                  !Number.isFinite(Number(discount)) ||
                  Number(discount) < 1 ||
                  Number(discount) > 100
                }
                onPress={() =>
                  run(async () => {
                    const bill = await staffApi.patch(`/staff/sessions/${tab.session.id}/discount`, {
                      percent: Number(discount),
                    });
                    setPayBill(bill);
                    setDiscount('');
                    setShowQr(false);
                  })
                }
                style={({ pressed }) => {
                  const dis =
                    busy ||
                    !payBill ||
                    discount === '' ||
                    !Number.isFinite(Number(discount)) ||
                    Number(discount) < 1 ||
                    Number(discount) > 100;
                  return {
                    borderRadius: 999,
                    backgroundColor: theme.accentSolid,
                    paddingHorizontal: 18,
                    paddingVertical: 9,
                    opacity: dis ? 0.45 : 1,
                    transform: [{ scale: pressed && !dis ? 0.96 : 1 }],
                  };
                }}
              >
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: '#FFFFFF' }}>Apply</Text>
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
                Applied before tax
              </Text>
              {payBill?.discountPercent > 0 ? (
                <Pressable
                  unstable_pressDelay={0}
                  disabled={busy}
                  onPress={() =>
                    run(async () => {
                      const bill = await staffApi.patch(`/staff/sessions/${tab.session.id}/discount`, { percent: 0 });
                      setPayBill(bill);
                      setDiscount('');
                      setShowQr(false);
                    })
                  }
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: theme.roseBorder,
                    backgroundColor: theme.roseBg,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    opacity: busy ? 0.45 : 1,
                    transform: [{ scale: pressed && !busy ? 0.96 : 1 }],
                  })}
                >
                  <Ionicons name="close-outline" size={13} color={theme.rose} />
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.rose }}>
                    Remove {payBill.discountPercent}% discount
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <View
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: theme.accentBorder,
              backgroundColor: theme.accentBg,
              padding: 14,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>Amount due</Text>
                <Text
                  style={{
                    fontFamily: FONTS.displayExtra,
                    fontSize: 24,
                    color: theme.isDark ? '#7DD3FC' : '#1D4ED8',
                    fontVariant: ['tabular-nums'],
                    marginTop: 2,
                  }}
                >
                  {payBill ? rupees(payBill.total) : tab ? rupees(tab.totals.confirmedTotal) : ''}
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted, marginTop: 2 }}>
                  Confirmed items only
                </Text>
              </View>

              {payBill?.upiUri ? (
                <Pressable
                  unstable_pressDelay={0}
                  onPress={() => setShowQr((v) => !v)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: theme.line,
                    backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.12)' : '#FFFFFF',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  })}
                >
                  <Ionicons name="qr-code-outline" size={16} color={theme.content} />
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12.5, color: theme.content }}>
                    {showQr ? 'Hide QR' : 'Show QR'}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {showQr && payBill?.upiUri ? (
              <View style={{ borderTopWidth: 1, borderTopColor: theme.accentBorder, paddingTop: 12, alignItems: 'center', gap: 8 }}>
                <UpiQr uri={payBill.upiUri} />
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted, textAlign: 'center' }}>
                  Customer scans this with their UPI app. Confirm in your bank app, then record it below.
                </Text>
              </View>
            ) : null}
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.contentMuted }}>
              Select payment method
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {[
                ['CASH', '💵', 'Cash'],
                ['UPI', '📱', 'UPI'],
                ['CARD', '💳', 'Card'],
              ].map(([m, icon, label]) => {
                const selected = payMethod === m;
                return (
                  <Pressable
                    key={m}
                    unstable_pressDelay={0}
                    onPress={() => setPayMethod(m)}
                    style={({ pressed }) => ({
                      flex: 1,
                      position: 'relative',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      borderRadius: 16,
                      borderWidth: selected ? 2 : 1,
                      borderColor: selected ? (theme.isDark ? '#818CF8' : '#4F46E5') : theme.line,
                      backgroundColor: selected
                        ? theme.isDark
                          ? 'rgba(99, 102, 241, 0.22)'
                          : '#EEF2FF'
                        : theme.isDark
                          ? 'rgba(255, 255, 255, 0.04)'
                          : '#FFFFFF',
                      paddingVertical: 14,
                      transform: [{ scale: pressed ? 0.97 : 1 }],
                    })}
                  >
                    {selected ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          width: 17,
                          height: 17,
                          borderRadius: 999,
                          backgroundColor: theme.isDark ? '#818CF8' : '#4F46E5',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: FONTS.sansBold,
                            fontSize: 10,
                            color: theme.isDark ? '#0F172A' : '#FFFFFF',
                          }}
                        >
                          ✓
                        </Text>
                      </View>
                    ) : null}
                    <Text style={{ fontSize: 24, lineHeight: 28, color: theme.content }}>{icon}</Text>
                    <Text
                      style={{
                        fontFamily: FONTS.sansBold,
                        fontSize: 12.5,
                        color: selected ? (theme.isDark ? '#FFFFFF' : '#312E81') : theme.content,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <ForestPillButton
            title={`Confirm Payment · ${payBill ? rupees(payBill.total) : tab ? rupees(tab.totals.confirmedTotal) : ''}`}
            disabled={busy || !payBill || discount !== '' || !payMethod}
            loading={busy}
            onPress={() => closeTab(payMethod)}
          />
        </View>
      </Sheet>

      <PrintBillSheet
        sessionId={printId || tab?.session.id}
        open={!!printId}
        title={paidNote ? 'Payment recorded' : 'Print bill'}
        note={paidNote ? '✓ Payment recorded and the table is free.' : undefined}
        onClose={() => {
          setPrintId(null);
          if (paidNote) {
            setPaidNote(false);
            navigation.goBack();
          }
        }}
      />

      <Sheet open={!!repeating} onClose={() => { if (!busy) setRepeating(null); }} title="Repeat item">
        <View style={{ gap: 14 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: theme.accentBorder,
              backgroundColor: theme.accentBg,
              padding: 12,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.85)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 22, color: theme.content }}>
                {repeating ? iconFor(repeating.name, repeating.type) : '🍸'}
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: FONTS.sansBold, fontSize: 15.5, color: theme.content }}>
                {repeating?.name || ''}
              </Text>
              {repeatServing ? (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted, marginTop: 2 }}>
                  <Text
                    style={{
                      fontFamily: FONTS.displayBold,
                      color: theme.isDark ? '#7DD3FC' : '#1D4ED8',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {rupees(repeatServing.price)}
                  </Text>{' '}
                  each · adds to new round draft
                </Text>
              ) : (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted, marginTop: 2 }}>
                  Choose the quantity to add to the new round draft.
                </Text>
              )}
            </View>
          </View>

          {repeatServing ? (
            <>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: theme.line,
                  backgroundColor: theme.surfaceSoft,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                }}
              >
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content }}>Quantity</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Pressable
                    unstable_pressDelay={0}
                    accessibilityLabel="Decrease repeat quantity"
                    disabled={busy || repeatQty <= 1}
                    onPress={() => setRepeatQty((qty) => Math.max(1, Number(qty) - 1))}
                    style={({ pressed }) => ({
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 1,
                      borderColor: theme.line,
                      backgroundColor: theme.surfaceSoft,
                      opacity: busy || repeatQty <= 1 ? 0.45 : pressed ? 0.8 : 1,
                    })}
                  >
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 20, color: theme.content }}>−</Text>
                  </Pressable>
                  <Text
                    accessibilityLabel="Repeat quantity"
                    style={{
                      minWidth: 36,
                      textAlign: 'center',
                      fontFamily: FONTS.displayExtra,
                      fontSize: 20,
                      color: theme.content,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {repeatQty}
                  </Text>
                  <Pressable
                    unstable_pressDelay={0}
                    accessibilityLabel="Increase repeat quantity"
                    disabled={busy || repeatQty >= 50}
                    onPress={() => setRepeatQty((qty) => Math.min(50, Number(qty) + 1))}
                    style={({ pressed }) => ({
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: theme.accentSolid,
                      opacity: busy || repeatQty >= 50 ? 0.45 : pressed ? 0.85 : 1,
                    })}
                  >
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 20, color: '#FFFFFF' }}>+</Text>
                  </Pressable>
                </View>
              </View>

              <PrimaryButton
                title={`Add to round${
                  Number.isInteger(repeatQty) && repeatQty > 0 && repeatQty <= 50
                    ? ` · ${rupees(repeatServing.price * repeatQty)}`
                    : ''
                }`}
                loading={busy}
                disabled={busy || !canAdd || !Number.isInteger(repeatQty) || repeatQty < 1 || repeatQty > 50}
                onPress={submitRepeat}
              />
            </>
          ) : (
            <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.rose }}>
              This serving is currently unavailable. Choose another item from the menu.
            </Text>
          )}
        </View>
      </Sheet>

      <Sheet
        open={!!voiding}
        onClose={() => {
          setVoidDropdownOpen(false);
          setVoiding(null);
        }}
        title="Return / cancel item"
      >
        <View style={{ gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15.5, color: theme.content }}>
            {voiding?.qty} × {voiding?.name}
          </Text>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: 19, color: theme.contentMuted }}>
            Cancels this entire item quantity and removes its charge from the bill and invoice.
          </Text>

          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.contentMuted }}>
              Reason for cancellation
            </Text>
            <Pressable
              unstable_pressDelay={0}
              onPress={() => setVoidDropdownOpen((v) => !v)}
              style={({ pressed }) => ({
                minHeight: 54,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: voidDropdownOpen ? theme.rose : theme.line,
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC',
                paddingLeft: 14,
                paddingRight: 10,
                paddingVertical: 10,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                opacity: pressed ? 0.9 : 1,
              })}
            >
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  fontFamily: FONTS.sansMedium,
                  fontSize: 15,
                  color: voidReason ? theme.content : theme.placeholder,
                }}
              >
                {voidReason === 'OTHER' ? 'Others' : voidReason || 'Select a reason'}
              </Text>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  backgroundColor: theme.roseBg,
                  borderWidth: 1,
                  borderColor: theme.roseBorder,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name={voidDropdownOpen ? 'chevron-up-outline' : 'chevron-down-outline'}
                  size={18}
                  color={theme.rose}
                />
              </View>
            </Pressable>

            {voidDropdownOpen ? (
              <View
                style={{
                  marginTop: 2,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: theme.line,
                  backgroundColor: theme.isDark ? '#151729' : '#FFFFFF',
                  overflow: 'hidden',
                }}
              >
                {[
                  ...voidReasonsFor(voiding?.type).map((reason) => ({ value: reason, label: reason })),
                  { value: 'OTHER', label: 'Others' },
                ].map((opt, idx, arr) => {
                  const selected = voidReason === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      unstable_pressDelay={0}
                      onPress={() => {
                        setVoidReason(opt.value);
                        setVoidDropdownOpen(false);
                        setText('');
                      }}
                      style={({ pressed }) => ({
                        minHeight: 46,
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        backgroundColor: selected
                          ? theme.roseBg
                          : pressed
                            ? theme.surfaceSoft
                            : theme.isDark
                              ? '#151729'
                              : '#FFFFFF',
                        ...(idx < arr.length - 1
                          ? { borderBottomWidth: 1, borderBottomColor: theme.line }
                          : null),
                      })}
                    >
                      <Text
                        style={{
                          flex: 1,
                          fontFamily: selected ? FONTS.sansBold : FONTS.sansMedium,
                          fontSize: 14.5,
                          color: selected ? theme.rose : theme.isDark ? '#F8FAFC' : '#1E293B',
                        }}
                      >
                        {opt.label}
                      </Text>
                      {selected ? <Ionicons name="checkmark-outline" size={18} color={theme.rose} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {voidReason === 'OTHER' ? (
            <View style={{ gap: 6 }}>
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.contentMuted }}>
                Other reason
              </Text>
              <AppInput
                placeholder="Enter the reason"
                maxLength={200}
                value={text}
                onChangeText={setText}
              />
            </View>
          ) : null}

          <Pressable
            unstable_pressDelay={0}
            disabled={busy || !voidReason || (voidReason === 'OTHER' && !text.trim())}
            onPress={() =>
              run(async () => {
                await staffApi.post(`/staff/items/${voiding.id}/request-void`, {
                  reason: voidReason === 'OTHER' ? text.trim() : voidReason,
                });
                setVoidDropdownOpen(false);
                setVoiding(null);
                setVoidReason('');
                setText('');
                await load();
              })
            }
            style={({ pressed }) => {
              const dis = busy || !voidReason || (voidReason === 'OTHER' && !text.trim());
              return {
                minHeight: 50,
                borderRadius: 16,
                backgroundColor: theme.rose,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 18,
                opacity: dis ? 0.45 : pressed ? 0.88 : 1,
                transform: [{ scale: pressed && !dis ? 0.98 : 1 }],
              };
            }}
          >
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: '#FFFFFF' }}>
              {busy ? 'Cancelling…' : 'Confirm cancellation'}
            </Text>
          </Pressable>
        </View>
      </Sheet>

      <Sheet open={!!noting} onClose={() => setNoting(null)} title="Waiter note">
        <View style={{ gap: 12 }}>
          <AppInput placeholder="e.g. no ice, extra spicy" value={text} onChangeText={setText} />
          <PrimaryButton
            title="Save note"
            disabled={busy || !text.trim()}
            onPress={() =>
              run(async () => {
                await staffApi.post(`/staff/items/${noting.id}/note`, { note: text });
                setNoting(null);
                setText('');
                await load();
              })
            }
          />
        </View>
      </Sheet>

      <Sheet
        open={cancelOpen}
        onClose={() => {
          if (!cancelInFlight.current) setCancelOpen(false);
        }}
        title="Cancel this booking?"
      >
        <View style={{ gap: 14 }}>
          <View
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: theme.roseBorder,
              backgroundColor: theme.roseBg,
              padding: 14,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 999,
                  backgroundColor: theme.isDark ? 'rgba(244, 63, 94, 0.22)' : '#FFE4E6',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="warning-outline" size={22} color={theme.rose} />
              </View>
              <Text style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 15, color: theme.rose }}>
                This will release the selected seats
              </Text>
            </View>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: 20, color: theme.content }}>
              This booking will be cancelled. You cannot continue adding orders to it. To seat these guests again, start a new booking.
            </Text>
          </View>

          {cancelError ? (
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose }}>{cancelError}</Text>
          ) : null}
          {!online ? (
            <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
              Reconnect to cancel this booking.
            </Text>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <GhostButton
              style={{ flex: 1 }}
              title="Keep booking"
              disabled={busy}
              onPress={() => setCancelOpen(false)}
            />
            <Pressable
              disabled={busy || !online}
              unstable_pressDelay={0}
              onPress={cancelBooking}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 50,
                borderRadius: 16,
                backgroundColor: '#DC2626',
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 14,
                opacity: busy || !online ? 0.5 : pressed ? 0.9 : 1,
                transform: [{ scale: pressed && !busy && online ? 0.98 : 1 }],
              })}
            >
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: '#FFFFFF' }}>
                {busy ? 'Cancelling…' : 'Cancel booking'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Sheet>

      <AlertDialog
        open={confirmKind === 'bill'}
        onClose={() => setConfirmKind(null)}
        title="Generate the bill?"
        message="No more items can be added after this."
        icon="receipt-outline"
        cancelLabel="Not yet"
        confirmLabel="Generate bill"
        danger={false}
        loading={busy}
        onConfirm={submitConfirm}
      />

      <MenuSearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onPlaceOrder={openOrderTab}
        allProducts={allProducts}
        groupMenuProducts={groupMenuProducts}
        online={online}
        quantities={quantities}
        pendingVariants={pendingVariants}
        busy={busy}
        canAdd={canAdd}
        draftCount={draftCount}
        draftTotal={draftTotal}
        onQuantityChange={changeQuantity}
      />

      <Sheet
        open={catSheetOpen}
        onClose={() => setCatSheetOpen(false)}
        title={`${menuType === 'BAR' ? 'Bar' : menuType === 'BEVERAGES' ? 'Soft Drinks' : menuType === 'FOOD' ? 'Food' : 'Tobacco'} Categories`}
      >
        {menuType === 'BAR' ? (
          <View style={{ gap: 14 }}>
            {barCategoryGroups.map((categories, index) =>
              categories.length > 0 ? (
                <View key={index} style={{ gap: 8 }}>
                  <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 11, letterSpacing: 0.7, color: theme.contentMuted }}>
                    {index ? `IMPORTED (${categories.length})` : `DOMESTIC (${categories.length})`}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {categories.map((c) => {
                      const active = c === activeCat;
                      const textColor = active ? '#FFFFFF' : theme.isDark ? theme.content : '#25213A';
                      return (
                        <Pressable
                          key={c}
                          unstable_pressDelay={0}
                          onPress={() => {
                            setCat(c);
                            setCatSheetOpen(false);
                          }}
                          style={{
                            width: '48.5%',
                            borderRadius: 999,
                            overflow: 'hidden',
                            borderWidth: 1.5,
                            borderColor: active ? 'transparent' : theme.isDark ? 'rgba(167,139,250,0.4)' : '#DDD6F5',
                            backgroundColor: active ? 'transparent' : theme.isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
                          }}
                        >
                          {active ? (
                            <LinearGradient
                              colors={theme.selectedGradient}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={{ paddingHorizontal: 11, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}
                            >
                              <Text style={{ fontSize: 14 }}>{subCategoryEmoji(c, menuType)}</Text>
                              <Text numberOfLines={1} style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 12.5, color: '#FFFFFF' }}>{c}</Text>
                              <View style={{ width: 17, height: 17, borderRadius: 999, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                                <Svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="#5B21B6" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                                  <Path d="M20 6 9 17l-5-5" />
                                </Svg>
                              </View>
                            </LinearGradient>
                          ) : (
                            <View style={{ paddingHorizontal: 11, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={{ fontSize: 14 }}>{subCategoryEmoji(c, menuType)}</Text>
                              <Text numberOfLines={1} style={{ flex: 1, fontFamily: FONTS.sansSemi, fontSize: 12.5, color: textColor }}>{c}</Text>
                            </View>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null
            )}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {cats.map((c) => {
              const active = c === activeCat;
              const textColor = active ? '#FFFFFF' : theme.isDark ? theme.content : '#25213A';
              return (
                <Pressable
                  key={c}
                  unstable_pressDelay={0}
                  onPress={() => {
                    setCat(c);
                    setCatSheetOpen(false);
                  }}
                  style={{
                    width: '48.5%',
                    borderRadius: 999,
                    overflow: 'hidden',
                    borderWidth: 1.5,
                    borderColor: active ? 'transparent' : theme.isDark ? 'rgba(167,139,250,0.4)' : '#DDD6F5',
                    backgroundColor: active ? 'transparent' : theme.isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
                  }}
                >
                  {active ? (
                    <LinearGradient
                      colors={theme.selectedGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{ paddingHorizontal: 11, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}
                    >
                      <Text style={{ fontSize: 14 }}>{subCategoryEmoji(c, menuType)}</Text>
                      <Text numberOfLines={1} style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: 12.5, color: '#FFFFFF' }}>{c}</Text>
                      <View style={{ width: 17, height: 17, borderRadius: 999, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                        <Svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="#5B21B6" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                          <Path d="M20 6 9 17l-5-5" />
                        </Svg>
                      </View>
                    </LinearGradient>
                  ) : (
                    <View style={{ paddingHorizontal: 11, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 14 }}>{subCategoryEmoji(c, menuType)}</Text>
                      <Text numberOfLines={1} style={{ flex: 1, fontFamily: FONTS.sansSemi, fontSize: 12.5, color: textColor }}>{c}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
      </Sheet>

      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
