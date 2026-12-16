import { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { elapsedBooking, dateInIndia } from '../lib/format';
import { useResponsive } from '../lib/responsive';


const KeyboardScrollContext = createContext(null);

function useKeyboardMetrics(active = true) {
  const [kb, setKb] = useState({ height: 0, screenY: 0 });
  const baseWindowHeightRef = useRef(Dimensions.get('window').height);

  useEffect(() => {
    if (!active) {
      setKb({ height: 0, screenY: 0 });
      return undefined;
    }
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (e) => {
      const h = e?.endCoordinates?.height || 0;
      const sy = e?.endCoordinates?.screenY || 0;
      setKb({ height: h, screenY: sy });
    };
    const onHide = () => {
      baseWindowHeightRef.current = Dimensions.get('window').height;
      setKb({ height: 0, screenY: 0 });
    };

    const s1 = Keyboard.addListener(showEvent, onShow);
    const s2 = Keyboard.addListener(hideEvent, onHide);
    return () => {
      s1.remove();
      s2.remove();
    };
  }, [active]);

  const currentWindowHeight = Dimensions.get('window').height;
  const windowShrink = kb.height > 0 ? Math.max(0, baseWindowHeightRef.current - currentWindowHeight) : 0;
  const keyboardTopY =
    kb.height > 0
      ? kb.screenY > 0
        ? kb.screenY
        : Math.max(0, Dimensions.get('screen').height - kb.height)
      : 0;

  return { keyboardHeight: kb.height, keyboardTopY, windowShrink };
}

function useKeyboardAutoScroll({ scrollRef, scrollYRef, keyboardHeight, keyboardTopY, topInset = 70, bottomOverlap = 24 }) {
  const focusedNodeRef = useRef(null);

  const ensureVisible = (node) => {
    const target = node || focusedNodeRef.current;
    if (!target || typeof target.measureInWindow !== 'function') return;
    target.measureInWindow((_x, y, _w, h) => {
      if (!Number.isFinite(y) || !Number.isFinite(h) || !scrollRef.current) return;
      const winH = Dimensions.get('window').height;
      const kbTop = keyboardTopY > 0 ? keyboardTopY : keyboardHeight > 0 ? winH - keyboardHeight : winH;
      const safeBottom = kbTop - bottomOverlap;
      const inputBottom = y + h;
      if (inputBottom > safeBottom) {
        const delta = inputBottom - safeBottom;
        scrollRef.current.scrollTo({ y: Math.max(0, scrollYRef.current + delta), animated: true });
      } else if (y < topInset) {
        const delta = topInset - y;
        scrollRef.current.scrollTo({ y: Math.max(0, scrollYRef.current - delta), animated: true });
      }
    });
  };

  useEffect(() => {
    if (keyboardHeight <= 0 || !focusedNodeRef.current) return undefined;
    const t = setTimeout(() => ensureVisible(focusedNodeRef.current), 60);
    return () => clearTimeout(t);
  }, [keyboardHeight, keyboardTopY, bottomOverlap]);

  const notifyFocus = (node) => {
    focusedNodeRef.current = node;
    if (keyboardHeight > 0) {
      setTimeout(() => ensureVisible(node), 60);
    }
  };

  return { notifyFocus };
}

/**
 * Full-screen ScrollView that automatically keeps focused AppInputs above the soft keyboard.
 */
export function AppScrollView({
  ref,
  children,
  contentContainerStyle,
  onScroll,
  onLayout,
  onContentSizeChange,
  style,
  scrollToTop = true,
  fabBottomOffset = 0,
  ...props
}) {
  const { theme } = useTheme();
  const r = useResponsive();
  const scrollRef = useRef(null);
  const setScrollRef = (node) => {
    scrollRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };
  const scrollYRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const showUpRef = useRef(false);
  const [showUp, setShowUp] = useState(false);
  const fabAnim = useRef(new Animated.Value(0)).current;
  const { keyboardHeight, keyboardTopY, windowShrink } = useKeyboardMetrics(!props.horizontal);
  const { notifyFocus } = useKeyboardAutoScroll({
    scrollRef,
    scrollYRef,
    keyboardHeight,
    keyboardTopY,
    topInset: r.insets.top + 68,
    bottomOverlap: 24,
  });

  const isVertical = !props.horizontal && scrollToTop;
  const threshold = Math.max(320, Math.round(r.height * 0.45));

  const syncShowUp = (y = scrollYRef.current) => {
    if (!isVertical) return;
    const scrollable = contentHeightRef.current - viewportHeightRef.current;
    const next = keyboardHeight <= 0 && y >= threshold && scrollable > 160;
    if (next !== showUpRef.current) {
      showUpRef.current = next;
      setShowUp(next);
    }
  };

  useEffect(() => {
    syncShowUp(scrollYRef.current);
  }, [keyboardHeight, threshold, isVertical]);

  useEffect(() => {
    Animated.timing(fabAnim, {
      toValue: showUp ? 1 : 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [showUp, fabAnim]);

  const extraPadBottom = keyboardHeight > 0 ? Math.max(0, keyboardHeight - windowShrink) + 18 : 0;
  const flatContent = StyleSheet.flatten(contentContainerStyle) || {};
  const baseBottom = typeof flatContent.paddingBottom === 'number' ? flatContent.paddingBottom : 40;

  if (props.horizontal) {
    return (
      <KeyboardScrollContext.Provider value={{ notifyFocus }}>
        <ScrollView
          ref={setScrollRef}
          keyboardShouldPersistTaps="always"
          scrollEventThrottle={16}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
            onScroll?.(e);
          }}
          style={[{ flexGrow: 0 }, style]}
          {...props}
          contentContainerStyle={contentContainerStyle}
        >
          {children}
        </ScrollView>
      </KeyboardScrollContext.Provider>
    );
  }

  const fabSize = r.isCompact ? 40 : r.isTablet ? 46 : 42;
  const fabBottom = (r.inTabBar ? 12 : Math.max(r.insets.bottom + 12, 18)) + fabBottomOffset;
  const fabClearBottom = isVertical ? Math.max(baseBottom, fabBottom + fabSize + 14) : baseBottom;
  const finalBottomPad = extraPadBottom > 0 ? baseBottom + extraPadBottom : fabClearBottom;
  const fabScale = fabAnim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] });
  const fabTranslateY = fabAnim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });

  return (
    <KeyboardScrollContext.Provider value={{ notifyFocus }}>
      <View style={[{ flex: 1 }, style]}>
        <ScrollView
          ref={setScrollRef}
          keyboardShouldPersistTaps="always"
          scrollEventThrottle={16}
          onLayout={(e) => {
            viewportHeightRef.current = e.nativeEvent.layout.height;
            syncShowUp(scrollYRef.current);
            onLayout?.(e);
          }}
          onContentSizeChange={(w, h) => {
            contentHeightRef.current = h;
            syncShowUp(scrollYRef.current);
            onContentSizeChange?.(w, h);
          }}
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            scrollYRef.current = y;
            syncShowUp(y);
            onScroll?.(e);
          }}
          {...props}
          contentContainerStyle={[contentContainerStyle, { paddingBottom: finalBottomPad }]}
        >
          {children}
        </ScrollView>

        {isVertical ? (
          <Animated.View
            pointerEvents={showUp ? 'box-none' : 'none'}
            style={{
              position: 'absolute',
              right: r.isTablet ? Math.max(r.padR - 4, 16) : 14,
              bottom: fabBottom,
              zIndex: 40,
              opacity: fabAnim,
              transform: [{ scale: fabScale }, { translateY: fabTranslateY }],
            }}
          >
            <Pressable
              unstable_pressDelay={0}
              accessibilityLabel="Scroll to top"
              onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
              style={({ pressed }) => ({
                width: fabSize,
                height: fabSize,
                borderRadius: 999,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.28)',
                elevation: 8,
                shadowColor: '#4F46E5',
                shadowOpacity: theme.isDark ? 0.45 : 0.28,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 4 },
                transform: [{ scale: pressed ? 0.92 : 1 }],
              })}
            >
              <LinearGradient
                colors={theme.selectedGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name="arrow-up-outline"
                  size={r.isCompact ? 18 : r.isTablet ? 22 : 20}
                  color="#FFFFFF"
                />
              </LinearGradient>
            </Pressable>
          </Animated.View>
        ) : null}
      </View>
    </KeyboardScrollContext.Provider>
  );
}

export function AuroraBg({ children, style }) {
  const { theme } = useTheme();
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 9000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 9000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [drift]);

  const tx1 = drift.interpolate({ inputRange: [0, 1], outputRange: [0, 24] });
  const ty1 = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -30] });
  const s1 = drift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });

  const tx2 = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -22] });
  const ty2 = drift.interpolate({ inputRange: [0, 1], outputRange: [0, 24] });

  return (
    <View style={[{ flex: 1, backgroundColor: theme.ink }, style]}>
      <LinearGradient
        colors={theme.isDark ? [theme.auroraTop, theme.ink, theme.ink] : [theme.auroraTop, '#EEF3FF', theme.ink]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -90,
          left: -70,
          width: 260,
          height: 260,
          borderRadius: 999,
          backgroundColor: theme.auroraGlow1,
          opacity: theme.isDark ? 0.22 : 0.35,
          transform: [{ translateX: tx1 }, { translateY: ty1 }, { scale: s1 }],
        }}
      />
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 120,
          right: -90,
          width: 230,
          height: 230,
          borderRadius: 999,
          backgroundColor: theme.auroraGlow2,
          opacity: theme.isDark ? 0.16 : 0.32,
          transform: [{ translateX: tx2 }, { translateY: ty2 }],
        }}
      />
      {children}
    </View>
  );
}

/**
 * Matches web `animate-rise`: smooth fade + upward settle on mount.
 */
export function GlassCard({ children, style, strong = false, borderColor, delay = 0, animate = true }) {
  const { theme } = useTheme();
  const anim = useRef(new Animated.Value(animate ? 0 : 1)).current;

  useEffect(() => {
    if (!animate) return;
    Animated.timing(anim, {
      toValue: 1,
      duration: 360,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [animate, anim, delay]);

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] });

  return (
    <Animated.View
      style={[
        {
          backgroundColor: strong ? theme.glassStrong : theme.glass,
          borderColor: borderColor || (strong ? theme.glassStrongBorder : theme.glassBorder),
          borderWidth: 1,
          borderRadius: 22,
          padding: 13,
          shadowColor: theme.isDark ? '#000' : '#5B369B',
          shadowOpacity: theme.isDark ? 0.35 : 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: theme.isDark ? 4 : 2,
          opacity: anim,
          transform: [{ translateY }, { scale }],
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Matches web `usePanelMotion`: directional slide + opacity transition when switching tabs or categories.
 */
export function PanelMotionView({ motionKey, order, children, style }) {
  const previous = useRef(motionKey);
  const opacity = useRef(new Animated.Value(1)).current;
  const shift = useRef(new Animated.Value(0)).current;
  const isHorizontal = Array.isArray(order);

  useEffect(() => {
    if (previous.current === motionKey) return;
    const prevIdx = isHorizontal ? order.indexOf(previous.current) : -1;
    const nextIdx = isHorizontal ? order.indexOf(motionKey) : -1;
    const direction = isHorizontal && prevIdx !== -1 && nextIdx !== -1 ? Math.sign(nextIdx - prevIdx) : 0;
    previous.current = motionKey;

    opacity.setValue(0.35);
    shift.setValue(direction !== 0 ? direction * 26 : 10);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(shift, {
        toValue: 0,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [motionKey, isHorizontal, order, opacity, shift]);

  return (
    <Animated.View
      style={[
        {
          opacity,
          transform: isHorizontal ? [{ translateX: shift }] : [{ translateY: shift }],
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Matches web `animate-pulseGlow` (used for BILLING cards and bill alert banners).
 */
export function PulseGlowView({ active = true, color = 'rgba(255, 181, 61, 0.35)', borderRadius = 20, children, style }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      pulse.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.85] });

  return (
    <View style={style}>
      {active ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -3,
            bottom: -3,
            left: -3,
            right: -3,
            borderRadius: borderRadius + 3,
            borderWidth: 2,
            borderColor: color,
            opacity,
          }}
        />
      ) : null}
      {children}
    </View>
  );
}


/**
 * Guards any press handler against accidental double-taps and overlapping async calls.
 */
export function useGuardedPress(onPress, disabled = false, cooldownMs = 500) {
  const lastTapAt = useRef(0);
  const inFlight = useRef(false);

  return (...args) => {
    if (disabled || !onPress || inFlight.current) return;
    const now = Date.now();
    if (now - lastTapAt.current < cooldownMs) return;
    lastTapAt.current = now;
    const res = onPress(...args);
    if (res && typeof res.then === 'function') {
      inFlight.current = true;
      res.finally(() => {
        inFlight.current = false;
      });
    }
  };
}

function renderIcon(icon, size, color) {
  if (!icon) return null;
  if (typeof icon === 'string') return <Ionicons name={icon} size={size} color={color} />;
  return icon;
}

function hasFlexStyle(style) {
  const flat = StyleSheet.flatten(style);
  return !!(flat && (flat.flex != null || flat.width != null));
}

function tabletButtonStyle(isTablet, small, style) {
  if (!isTablet || small || hasFlexStyle(style)) return null;
  return {
    alignSelf: 'center',
    minWidth: 220,
    maxWidth: 360,
  };
}

export function PrimaryButton({ title, icon, onPress, disabled, loading, style, small, numberOfLines }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const isDisabled = disabled || loading;
  const handlePress = useGuardedPress(onPress, isDisabled, 550);
  const fgColor = isDisabled ? theme.disabledText : '#FFFFFF';
  const flatStyle = StyleSheet.flatten(style) || {};
  const btnRadius = flatStyle.borderRadius ?? 16;
  const { paddingHorizontal: innerPadH, paddingVertical: innerPadV, minHeight: outerMinH, ...outerStyle } = flatStyle;
  return (
    <Pressable
      onPress={handlePress}
      unstable_pressDelay={0}
      disabled={isDisabled}
      style={({ pressed }) => [
        {
          borderRadius: btnRadius,
          overflow: 'hidden',
          opacity: pressed && !isDisabled ? 0.9 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
        tabletButtonStyle(r.isTablet, small, style),
        outerStyle,
      ]}
    >
      <LinearGradient
        colors={isDisabled ? [theme.disabledBg, theme.disabledBg] : theme.primaryGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          ...(flatStyle.height != null ? { flex: 1 } : null),
          ...(hasFlexStyle(style) ? { width: '100%' } : null),
          borderRadius: btnRadius,
          minHeight: outerMinH ?? (small ? 44 : 52),
          paddingHorizontal: innerPadH ?? (small ? 14 : r.isTablet ? 26 : 18),
          paddingVertical: innerPadV ?? (small ? 10 : 13),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: small ? 6 : 8,
        }}
      >
        {loading ? (
          <ActivityIndicator color={fgColor} />
        ) : (
          <>
            {renderIcon(icon, small ? 16 : 19, fgColor)}
            <Text
              numberOfLines={numberOfLines}
              adjustsFontSizeToFit={numberOfLines === 1}
              minimumFontScale={0.82}
              style={{
                fontFamily: FONTS.sansBold,
                fontSize: small ? 13.5 : 16,
                color: fgColor,
                textAlign: 'center',
                flexShrink: 1,
              }}
            >
              {title}
            </Text>
          </>
        )}
      </LinearGradient>
    </Pressable>
  );
}

export function GreenButton({ title, icon, onPress, disabled, loading, style, small }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const isDisabled = disabled || loading;
  const handlePress = useGuardedPress(onPress, isDisabled, 550);
  const fgColor = isDisabled ? theme.disabledText : theme.greenText;
  return (
    <Pressable
      onPress={handlePress}
      unstable_pressDelay={0}
      disabled={isDisabled}
      style={({ pressed }) => [
        {
          borderRadius: 16,
          overflow: 'hidden',
          opacity: pressed && !isDisabled ? 0.9 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
        tabletButtonStyle(r.isTablet, small, style),
        style,
      ]}
    >
      <LinearGradient
        colors={isDisabled ? [theme.disabledBg, theme.disabledBg] : theme.greenGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          minHeight: small ? 44 : 52,
          paddingHorizontal: small ? 14 : r.isTablet ? 26 : 18,
          paddingVertical: small ? 10 : 13,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        {loading ? (
          <ActivityIndicator color={fgColor} />
        ) : (
          <>
            {renderIcon(icon, small ? 17 : 19, fgColor)}
            <Text
              style={{
                fontFamily: FONTS.sansBold,
                fontSize: small ? 14 : 16,
                color: fgColor,
                textAlign: 'center',
              }}
            >
              {title}
            </Text>
          </>
        )}
      </LinearGradient>
    </Pressable>
  );
}

export function GhostButton({ title, icon, onPress, disabled, style, small, danger = false, numberOfLines }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const handlePress = useGuardedPress(onPress, disabled, 450);
  const fgColor = danger ? theme.rose : theme.content;
  return (
    <Pressable
      onPress={handlePress}
      unstable_pressDelay={0}
      disabled={disabled}
      style={({ pressed }) => [
        {
          minHeight: small ? 44 : 50,
          paddingHorizontal: small ? 12 : r.isTablet ? 24 : 16,
          paddingVertical: small ? 8 : 12,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: danger ? theme.roseBorder : theme.glassBorder,
          backgroundColor: danger ? theme.roseBg : theme.surfaceSoft,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: small ? 5 : 7,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        tabletButtonStyle(r.isTablet, small, style),
        style,
      ]}
    >
      {renderIcon(icon, small ? 16 : 18, fgColor)}
      <Text
        numberOfLines={numberOfLines}
        adjustsFontSizeToFit={numberOfLines === 1}
        minimumFontScale={0.82}
        style={{
          fontFamily: FONTS.sansSemi,
          fontSize: small ? 13.5 : 15,
          color: fgColor,
          textAlign: 'center',
          flexShrink: 1,
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Chip({ label, icon, tone = 'neutral', selected = false, style, onPress }) {
  const { theme } = useTheme();
  const tones = {
    neutral: { bg: theme.surfaceSoft, border: theme.line, text: theme.contentMuted },
    accent: {
      bg: selected ? theme.accentSolid : theme.accentBg,
      border: selected ? theme.accentSolid : theme.accentBorder,
      text: selected ? '#FFFFFF' : theme.accent,
    },
    mint: { bg: theme.mintBg, border: theme.mintBorder, text: theme.mint },
    amber: { bg: theme.amberBg, border: theme.amberBorder, text: theme.amber },
    rose: {
      bg: selected ? theme.rose : theme.roseBg,
      border: selected ? theme.rose : theme.roseBorder,
      text: selected ? (theme.isDark ? '#0F172A' : '#FFFFFF') : theme.rose,
    },
    sky: { bg: theme.skyBg, border: theme.skyBorder, text: theme.sky },
  };
  const c = tones[tone] || tones.neutral;
  const leadingIcon = icon || (selected ? 'checkmark' : undefined);
  const handlePress = useGuardedPress(onPress, !onPress, 240);
  const Comp = onPress ? Pressable : View;
  return (
    <Comp
      onPress={onPress ? handlePress : undefined}
      unstable_pressDelay={onPress ? 0 : undefined}
      style={[
        {
          alignSelf: 'flex-start',
          borderRadius: 999,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.bg,
          paddingHorizontal: 10,
          paddingVertical: 4,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
        },
        style,
      ]}
    >
      {renderIcon(leadingIcon, 14, c.text)}
      <Text style={{ fontFamily: selected ? FONTS.sansBold : FONTS.sansSemi, fontSize: 12, color: c.text }}>{label}</Text>
    </Comp>
  );
}

export function StatusBadge({ status }) {
  const map = {
    PENDING: { label: 'Pending', icon: 'time-outline', tone: 'amber' },
    CONFIRMED: { label: 'Delivered', icon: 'checkmark-circle-outline', tone: 'mint' },
    DISPUTED: { label: 'Disputed', icon: 'alert-circle-outline', tone: 'rose' },
    VOID_REQUESTED: { label: 'Void req', icon: 'help-circle-outline', tone: 'sky' },
    VOIDED: { label: 'Cancelled', icon: 'close-circle-outline', tone: 'neutral' },
  };
  const item = map[status] || { label: status, tone: 'neutral' };
  return <Chip label={item.label} icon={item.icon} tone={item.tone} />;
}

export function AppInput({ style, ref, onFocus, disableAutoScroll = false, ...props }) {
  const { theme } = useTheme();
  const localRef = useRef(null);
  const kbScroll = useContext(KeyboardScrollContext);

  const setCombinedRef = (node) => {
    localRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };

  return (
    <TextInput
      ref={setCombinedRef}
      placeholderTextColor={theme.placeholder}
      selectionColor={theme.accentSolid}
      {...props}
      onFocus={(e) => {
        if (!disableAutoScroll) kbScroll?.notifyFocus(localRef.current);
        onFocus?.(e);
      }}
      style={[
        {
          minHeight: 50,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: theme.inputBorder,
          backgroundColor: theme.inputBg,
          paddingHorizontal: 14,
          paddingVertical: 12,
          fontFamily: FONTS.sansMedium,
          fontSize: 16,
          color: theme.content,
        },
        style,
      ]}
    />
  );
}

export function PageHeader({ title, subtitle, right }) {
  const { theme } = useTheme();
  return (
    <View style={{ marginBottom: 2, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 190 }}>
        <Text style={{ fontFamily: FONTS.displayBold, fontSize: 22, color: theme.content, letterSpacing: -0.4 }}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ marginTop: 2, fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{right}</View> : null}
    </View>
  );
}

export function BookingTimer({ startedAt, style }) {
  const { theme } = useTheme();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const label = elapsedBooking(startedAt, now);
  if (!label) return null;
  return (
    <View
      style={[
        {
          alignSelf: 'center',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: theme.accentBorder,
          backgroundColor: theme.accentBg,
          paddingHorizontal: 10,
          paddingVertical: 4,
        },
        style,
      ]}
    >
      <Ionicons name="time-outline" size={13} color={theme.accent} />
      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: theme.accent, fontVariant: ['tabular-nums'] }}>
        Live · {label}
      </Text>
    </View>
  );
}

export function OfflineBanner({ show, text = 'Offline — reconnecting. Adding items is disabled.' }) {
  const { theme } = useTheme();
  if (!show) return null;
  return (
    <View style={{ backgroundColor: theme.rose, paddingVertical: 7, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      <Ionicons name="warning-outline" size={15} color="#FFFFFF" />
      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: '#FFFFFF' }}>{text}</Text>
    </View>
  );
}

export function ErrorToast({ message, onDone }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!message) return undefined;
    const id = setTimeout(() => onDone?.(), 4000);
    return () => clearTimeout(id);
  }, [message, onDone]);

  if (!message) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: insets.top + 12, left: 16, right: 16, zIndex: 200 }}
    >
      <Pressable
        onPress={onDone}
        style={{
          backgroundColor: theme.glassStrong,
          borderColor: theme.roseBorder,
          borderWidth: 1,
          borderRadius: 16,
          paddingVertical: 12,
          paddingHorizontal: 16,
        }}
      >
        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.rose, textAlign: 'center' }}>
          {message}
        </Text>
      </Pressable>
    </View>
  );
}

const AnimatedSvgView = Animated.createAnimatedComponent(View);

/**
 * Google Pay-style QR scan bracket icon with animated horizontal sweep line,
 * matching client/src/pages/staff/AddItems.jsx.
 */
export function ScanIcon({ size = 20, color = '#FFFFFF' }) {
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(sweep, {
          toValue: 0,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);

  const translateY = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-(size * 0.16), size * 0.16],
  });
  const opacity = sweep.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.65, 1, 0.65],
  });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 8V6a2 2 0 0 1 2-2h2"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M16 4h2a2 2 0 0 1 2 2v2"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M20 16v2a2 2 0 0 1-2 2h-2"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M8 20H6a2 2 0 0 1-2-2v-2"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <AnimatedSvgView
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: size * 0.48,
          height: 2.2,
          borderRadius: 999,
          backgroundColor: color,
          opacity,
          transform: [{ translateY }],
        }}
      />
    </View>
  );
}

/**
 * Floating Verify Customer action with dashed border, theme-matched surface, and pulsing glow.
 */
export function VerifyCustomerButton({ roundNumber, disabled, onPress }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const handlePress = useGuardedPress(onPress, disabled, 550);
  const glow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (disabled) {
      glow.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [disabled, glow]);

  const accentColor = theme.isDark ? '#FDBA74' : '#7C2D12';
  const borderColor = '#FB923C';
  const fillColors = theme.isDark ? ['#2C1608', '#1F1007'] : ['#FFF7ED', '#FFEDD5'];
  const glowBg = theme.isDark ? 'rgba(251, 146, 60, 0.34)' : 'rgba(234, 88, 12, 0.24)';

  const haloOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.85] });
  const haloScale = glow.interpolate({ inputRange: [0, 1], outputRange: [0.99, 1.045] });

  return (
    <View
      style={{
        position: 'absolute',
        bottom: Math.max(r.insets.bottom + 14, 24),
        alignSelf: 'center',
        maxWidth: r.usableWidth - 24,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -6,
          bottom: -6,
          left: -7,
          right: -7,
          borderRadius: 999,
          backgroundColor: glowBg,
          opacity: haloOpacity,
          transform: [{ scale: haloScale }],
        }}
      />
      <Pressable
        disabled={disabled}
        unstable_pressDelay={0}
        onPress={handlePress}
        style={({ pressed }) => ({
          borderRadius: 999,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor,
          overflow: 'hidden',
          opacity: pressed ? 0.88 : 1,
          transform: [{ scale: pressed ? 0.96 : 1 }],
          elevation: 8,
          shadowColor: '#EA580C',
          shadowOpacity: theme.isDark ? 0.45 : 0.22,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 4 },
        })}
      >
        <LinearGradient
          colors={fillColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: r.isCompact ? 7 : 10,
            paddingHorizontal: r.isCompact ? 16 : 24,
            paddingVertical: r.isCompact ? 12 : 14,
          }}
        >
          <ScanIcon size={r.isCompact ? 18 : 20} color={accentColor} />
          <Text numberOfLines={1} style={{ fontFamily: FONTS.sansBold, fontSize: r.isCompact ? 14 : 15.5, color: accentColor }}>
            Verify Customer
          </Text>
          <View
            style={{
              borderRadius: 999,
              backgroundColor: '#EA580C',
              paddingHorizontal: 8,
              paddingVertical: 2,
            }}
          >
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11.5, color: '#FFFFFF' }}>
              R{roundNumber}
            </Text>
          </View>
          <Ionicons name="chevron-forward-outline" size={16} color={accentColor} />
        </LinearGradient>
      </Pressable>
    </View>
  );
}

/**
 * Forest-green pill action matching commit 21511769 (`bg-[#14532D] rounded-full`).
 */
export function ForestPillButton({ title, icon = 'checkmark-outline', onPress, disabled, loading, style, pulseIcon = false }) {
  const r = useResponsive();
  const isDisabled = disabled || loading;
  const handlePress = useGuardedPress(onPress, isDisabled, 600);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!pulseIcon || isDisabled) {
      pulse.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseIcon, isDisabled, pulse]);

  const tx = pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 2.5] });
  const ty = pulse.interpolate({ inputRange: [0, 1], outputRange: [0, -2.5] });

  return (
    <Pressable
      disabled={isDisabled}
      unstable_pressDelay={0}
      onPress={handlePress}
      style={({ pressed }) => [
        {
          alignSelf: r.isTablet ? 'center' : 'stretch',
          minWidth: r.isTablet ? 240 : undefined,
          maxWidth: r.isTablet ? 360 : undefined,
          minHeight: 50,
          borderRadius: 999,
          overflow: 'hidden',
          backgroundColor: isDisabled ? '#D1D5DB' : '#16A34A',
          paddingHorizontal: r.isTablet ? 28 : 20,
          paddingVertical: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          opacity: pressed && !isDisabled ? 0.92 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.97 : 1 }],
          elevation: isDisabled ? 0 : 4,
          shadowColor: '#15803D',
          shadowOpacity: isDisabled ? 0 : 0.28,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
        },
        style,
      ]}
    >
      {!isDisabled ? (
        <LinearGradient
          colors={['#16A34A', '#15803D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      ) : null}
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.15)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Animated.View style={pulseIcon ? { transform: [{ translateX: tx }, { translateY: ty }] } : undefined}>
              <Ionicons name={icon} size={17} color="#FFFFFF" />
            </Animated.View>
          </View>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14.5, color: '#FFFFFF' }}>{title}</Text>
          <Ionicons name="chevron-forward-outline" size={16} color="#FFFFFF" />
        </>
      )}
    </Pressable>
  );
}

export function Sheet({ open, onClose, title, children, footer }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const insets = r.insets;
  const modalRootRef = useRef(null);
  const scrollRef = useRef(null);
  const scrollYRef = useRef(0);
  const [footerHeight, setFooterHeight] = useState(0);
  const [modalBottomY, setModalBottomY] = useState(0);
  const { keyboardHeight, keyboardTopY } = useKeyboardMetrics(!!open);
  const { notifyFocus } = useKeyboardAutoScroll({
    scrollRef,
    scrollYRef,
    keyboardHeight,
    keyboardTopY,
    topInset: insets.top + 84,
    bottomOverlap: (footer ? footerHeight : 0) + 18,
  });

  const measureModalBottom = () => {
    modalRootRef.current?.measureInWindow((_x, wy, _w, wh) => {
      if (Number.isFinite(wy) && Number.isFinite(wh) && wh > 0) {
        const next = wy + wh;
        setModalBottomY((cur) => (Math.abs(cur - next) > 1 ? next : cur));
      }
    });
  };

  useEffect(() => {
    if (!open) {
      setFooterHeight(0);
      setModalBottomY(0);
    }
  }, [open]);

  if (!open) return null;

  const kbActive = keyboardHeight > 0 && keyboardTopY > 0;
  const effectiveBottom = modalBottomY > 0 ? modalBottomY : r.height;
  const androidKbPad = Platform.OS === 'android' && kbActive ? Math.max(0, effectiveBottom - keyboardTopY) : 0;
  const defaultMaxH = Math.round(r.height * (r.isLandscape ? 0.94 : 0.92));
  const kbMaxH = kbActive ? Math.max(220, keyboardTopY - insets.top - 12) : defaultMaxH;
  const sheetH = Math.min(defaultMaxH, kbMaxH);

  return (
    <Modal visible transparent statusBarTranslucent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        ref={modalRootRef}
        onLayout={measureModalBottom}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: androidKbPad }}
      >
        <Pressable
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0, 0, 0, 0.72)' }]}
        />

        <View
          style={{
            width: '100%',
            maxWidth: r.sheetMaxWidth,
            alignSelf: 'center',
            maxHeight: sheetH,
            backgroundColor: theme.sheetBg,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderTopWidth: 1.5,
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderColor: theme.isDark ? 'rgba(196, 181, 253, 0.28)' : theme.glassStrongBorder,
            overflow: 'hidden',
            elevation: 24,
            shadowColor: '#000',
            shadowOpacity: 0.45,
            shadowRadius: 20,
            shadowOffset: { width: 0, height: -8 },
          }}
        >
          <LinearGradient
            colors={theme.sheetHeaderGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flexShrink: 0,
              paddingTop: 8,
              paddingBottom: 14,
              paddingHorizontal: 18,
              borderBottomWidth: 1,
              borderBottomColor: theme.line,
              gap: 10,
            }}
          >
            <View
              style={{
                alignSelf: 'center',
                width: 40,
                height: 4,
                borderRadius: 999,
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.28)' : 'rgba(109,40,217,0.25)',
              }}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 }}>
                <View style={{ width: 4, height: 18, borderRadius: 4, backgroundColor: theme.accentSolid }} />
                <Text
                  numberOfLines={2}
                  style={{ fontFamily: FONTS.displayBold, fontSize: 17, color: theme.sheetHeadingColor, flex: 1 }}
                >
                  {title || ''}
                </Text>
              </View>
              <Pressable
                unstable_pressDelay={0}
                onPress={onClose}
                hitSlop={8}
                style={({ pressed }) => ({
                  borderRadius: 999,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text
                  style={{
                    fontFamily: FONTS.sansSemi,
                    fontSize: 13,
                    color: theme.content,
                  }}
                >
                  Close
                </Text>
                <Ionicons name="close-outline" size={16} color={theme.contentMuted} />
              </Pressable>
            </View>
          </LinearGradient>

          <KeyboardScrollContext.Provider value={{ notifyFocus }}>
            <ScrollView
              ref={scrollRef}
              style={{ flexShrink: 1 }}
              keyboardShouldPersistTaps="always"
              scrollEventThrottle={16}
              onScroll={(e) => {
                scrollYRef.current = e.nativeEvent.contentOffset.y;
              }}
              contentContainerStyle={{
                padding: r.isCompact ? 14 : 18,
                paddingBottom: footer ? 14 : Math.max(keyboardHeight > 0 ? 18 : insets.bottom + 18, 24),
              }}
            >
              {children}
            </ScrollView>
          </KeyboardScrollContext.Provider>

          {footer ? (
            <View
              onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
              style={{
                flexShrink: 0,
                borderTopWidth: 1,
                borderTopColor: theme.line,
                paddingHorizontal: 18,
                paddingTop: 12,
                paddingBottom: keyboardHeight > 0 ? 10 : Math.max(insets.bottom + 12, 18),
                backgroundColor: theme.sheetBg,
              }}
            >
              {footer}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SelectSheet({ label, value, options, placeholder = 'Choose…', onChange, disabled = false, compact = false }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const triggerRef = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const selected = options.find((o) => o.value === value);
  const open = !!anchor;

  const openMenu = () => {
    if (disabled) return;
    Keyboard.dismiss();
    const fallback = {
      left: 16,
      width: Math.max(180, r.width - 32),
      top: Math.max(r.insets.top + 60, Math.round(r.height * 0.25)),
      maxHeight: Math.min(320, Math.round(r.height * 0.5)),
    };
    if (!triggerRef.current || typeof triggerRef.current.measureInWindow !== 'function') {
      setAnchor(fallback);
      return;
    }
    triggerRef.current.measureInWindow((x, y, width, height) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || width <= 0) {
        setAnchor(fallback);
        return;
      }
      const winH = r.height || Dimensions.get('window').height;
      const winW = r.width || Dimensions.get('window').width;
      const safeTop = Math.max(r.insets.top + 8, 12);
      const safeBottom = Math.max(r.insets.bottom + 8, 12);
      const spaceBelow = winH - safeBottom - (y + height);
      const spaceAbove = y - safeTop;
      const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(96, Math.min(340, (openUp ? spaceAbove : spaceBelow) - 10));
      const w = Math.max(160, Math.min(width, winW - 16));
      const left = Math.max(8, Math.min(x, winW - w - 8));
      setAnchor(
        openUp
          ? { left, width: w, bottom: Math.max(safeBottom, winH - y + 6), maxHeight }
          : { left, width: w, top: Math.max(safeTop, y + height + 6), maxHeight }
      );
    });
  };

  return (
    <>
      <View ref={triggerRef} collapsable={false}>
        <Pressable
          unstable_pressDelay={0}
          disabled={disabled}
          accessibilityLabel={label || placeholder}
          onPress={() => (open ? setAnchor(null) : openMenu())}
          style={({ pressed }) => ({
            minHeight: compact ? 36 : 42,
            borderRadius: compact ? 11 : 13,
            borderWidth: 1,
            borderColor: open ? theme.accentBorder : theme.inputBorder,
            backgroundColor: theme.inputBg,
            paddingHorizontal: compact ? 10 : 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
            opacity: disabled ? 0.5 : pressed ? 0.88 : 1,
          })}
        >
          <Text
            numberOfLines={1}
            style={{
              fontFamily: FONTS.sansMedium,
              fontSize: compact ? 13 : 14,
              color: selected ? theme.content : theme.placeholder,
              flex: 1,
            }}
          >
            {selected ? selected.label : placeholder}
          </Text>
          <Ionicons
            name={open ? 'chevron-up-outline' : 'chevron-down-outline'}
            size={compact ? 14 : 16}
            color={theme.contentMuted}
          />
        </Pressable>
      </View>

      <Modal visible={open} transparent statusBarTranslucent animationType="none" onRequestClose={() => setAnchor(null)}>
        <View style={{ flex: 1 }}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0, 0, 0, 0.25)' }]}
            onPress={() => setAnchor(null)}
          />
          {anchor ? (
            <View
              style={{
                position: 'absolute',
                left: anchor.left,
                width: anchor.width,
                ...(anchor.top !== undefined ? { top: anchor.top } : { bottom: anchor.bottom }),
                maxHeight: anchor.maxHeight,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: theme.isDark ? 'rgba(196, 181, 253, 0.28)' : theme.glassStrongBorder,
                backgroundColor: theme.isDark ? '#151729' : '#FFFFFF',
                padding: 6,
                elevation: 24,
                shadowColor: '#000',
                shadowOpacity: 0.35,
                shadowRadius: 16,
                shadowOffset: { width: 0, height: 8 },
              }}
            >
              <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="always">
                {options.length === 0 ? (
                  <View style={{ paddingHorizontal: 12, paddingVertical: 12 }}>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>
                      Nothing to choose
                    </Text>
                  </View>
                ) : (
                  options.map((opt) => {
                    const active = opt.value === value;
                    return (
                      <Pressable
                        key={String(opt.value)}
                        unstable_pressDelay={0}
                        onPress={() => {
                          onChange(opt.value);
                          setAnchor(null);
                        }}
                        style={({ pressed }) => ({
                          minHeight: 44,
                          borderRadius: 12,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          backgroundColor: active
                            ? theme.accentBg
                            : pressed
                              ? theme.surfaceSoft
                              : 'transparent',
                        })}
                      >
                        <Text
                          style={{
                            flex: 1,
                            fontFamily: FONTS.sansSemi,
                            fontSize: 14.5,
                            color: active ? theme.accent : theme.content,
                          }}
                        >
                          {opt.label}
                        </Text>
                        {opt.hint ? (
                          <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                            {opt.hint}
                          </Text>
                        ) : null}
                        {active ? <Ionicons name="checkmark-outline" size={17} color={theme.mint} /> : null}
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

/**
 * Material 3 AlertDialog with 28dp rounded corners, fade+scale entrance, and theme awareness.
 */
export function AlertDialog({
  open,
  onClose,
  title,
  message,
  icon,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  loading = false,
  onConfirm,
}) {
  const { theme } = useTheme();
  const r = useResponsive();
  const handleClose = useGuardedPress(onClose, loading, 400);
  const handleConfirm = useGuardedPress(onConfirm, loading, 600);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!open) {
      progress.setValue(0);
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [open, progress]);

  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const toneBg = danger ? theme.roseBg : theme.accentBg;
  const toneBorder = danger ? theme.roseBorder : theme.accentBorder;
  const toneFg = danger ? theme.rose : theme.accent;

  return (
    <Modal visible={!!open} transparent statusBarTranslucent animationType="none" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: r.isCompact ? 16 : 24,
        }}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: 'rgba(0, 0, 0, 0.6)', opacity: progress },
          ]}
        >
          <Pressable style={{ flex: 1 }} onPress={loading ? undefined : onClose} />
        </Animated.View>

        <Animated.View
          style={{
            width: '100%',
            minWidth: 280,
            maxWidth: r.isTablet ? 400 : 340,
            borderRadius: 28,
            backgroundColor: theme.sheetBg,
            borderWidth: 1,
            borderColor: theme.glassStrongBorder,
            padding: 24,
            elevation: 24,
            shadowColor: '#000',
            shadowOpacity: 0.38,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 12 },
            opacity: progress,
            transform: [{ scale }],
          }}
        >
          {icon ? (
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 999,
                backgroundColor: toneBg,
                borderWidth: 1,
                borderColor: toneBorder,
                alignItems: 'center',
                justifyContent: 'center',
                alignSelf: 'center',
                marginBottom: 14,
              }}
            >
              <Ionicons name={icon} size={24} color={toneFg} />
            </View>
          ) : null}

          <Text
            style={{
              fontFamily: FONTS.displayBold,
              fontSize: 20,
              lineHeight: 26,
              color: theme.content,
              textAlign: icon ? 'center' : 'left',
            }}
          >
            {title}
          </Text>

          {message ? (
            <Text
              style={{
                marginTop: 10,
                fontFamily: FONTS.sans,
                fontSize: 14.5,
                lineHeight: 21,
                color: theme.contentMuted,
                textAlign: icon ? 'center' : 'left',
              }}
            >
              {message}
            </Text>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: 10,
              marginTop: 22,
            }}
          >
            <Pressable
              disabled={loading}
              unstable_pressDelay={0}
              onPress={handleClose}
              style={({ pressed }) => ({
                minHeight: 42,
                borderRadius: 999,
                paddingHorizontal: 16,
                paddingVertical: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.surfaceSoft,
                borderWidth: 1,
                borderColor: theme.glassBorder,
                opacity: loading ? 0.5 : pressed ? 0.8 : 1,
              })}
            >
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.content }}>
                {cancelLabel}
              </Text>
            </Pressable>

            <Pressable
              disabled={loading}
              unstable_pressDelay={0}
              onPress={handleConfirm}
              style={({ pressed }) => ({
                minHeight: 42,
                borderRadius: 999,
                paddingHorizontal: 20,
                paddingVertical: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: danger ? theme.rose : theme.accentSolid,
                opacity: loading ? 0.65 : pressed ? 0.88 : 1,
                transform: [{ scale: pressed && !loading ? 0.97 : 1 }],
              })}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: '#FFFFFF' }}>
                  {confirmLabel}
                </Text>
              )}
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

/**
 * Compact iOS-style pill toggle switch with clear contrast in both light and dark themes.
 */
export function AppSwitch({ value, onValueChange, disabled = false, accessibilityLabel }) {
  const { theme } = useTheme();
  const checked = !!value;
  const anim = useRef(new Animated.Value(checked ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: checked ? 1 : 0,
      duration: 150,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [checked, anim]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 18],
  });

  const trackBg = checked
    ? theme.isDark
      ? '#16A34A'
      : '#10B981'
    : theme.isDark
      ? '#334155'
      : '#CBD5E1';

  const trackBorder = checked
    ? theme.isDark
      ? '#4ADE80'
      : '#059669'
    : theme.isDark
      ? '#64748B'
      : '#94A3B8';

  return (
    <Pressable
      unstable_pressDelay={0}
      hitSlop={8}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked, disabled }}
      onPress={() => {
        if (!disabled) onValueChange?.(!checked);
      }}
      style={({ pressed }) => ({
        width: 42,
        height: 24,
        borderRadius: 999,
        padding: 2,
        justifyContent: 'center',
        backgroundColor: trackBg,
        borderWidth: 1,
        borderColor: trackBorder,
        opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      <Animated.View
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          backgroundColor: checked ? '#FFFFFF' : theme.isDark ? '#F1F5F9' : '#FFFFFF',
          transform: [{ translateX }],
          shadowColor: '#000000',
          shadowOpacity: 0.25,
          shadowRadius: 2,
          shadowOffset: { width: 0, height: 1 },
          elevation: 2,
        }}
      />
    </Pressable>
  );
}

/**
 * Compact square icon button for row-level edit actions.
 */
export function EditIconButton({ onPress, disabled = false, accessibilityLabel = 'Edit' }) {
  const { theme } = useTheme();
  return (
    <Pressable
      unstable_pressDelay={0}
      hitSlop={6}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 34,
        height: 34,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.isDark ? 'rgba(255, 255, 255, 0.18)' : theme.glassBorder,
        backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.08)' : '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.45 : pressed ? 0.72 : 1,
      })}
    >
      <Ionicons name="pencil" size={16} color={theme.content} />
    </Pressable>
  );
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEK_DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIsoParts(str, fallbackStr) {
  const src = /^\d{4}-\d{2}-\d{2}$/.test(str || '') ? str : fallbackStr;
  const [y, m, d] = src.split('-').map(Number);
  return { year: y, month: m - 1, day: d };
}

function toIsoDate(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Compact date picker trigger opening a calendar bottom sheet (outputs YYYY-MM-DD).
 */
export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select date',
  minDate,
  maxDate,
  compact = true,
  allowClear = false,
  style,
}) {
  const { theme } = useTheme();
  const todayIso = dateInIndia();
  const [open, setOpen] = useState(false);
  const initial = parseIsoParts(value, todayIso);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);

  useEffect(() => {
    if (open) {
      const next = parseIsoParts(value, todayIso);
      setViewYear(next.year);
      setViewMonth(next.month);
    }
  }, [open, value, todayIso]);

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const stepMonth = (delta) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const selectIso = (iso) => {
    if ((minDate && iso < minDate) || (maxDate && iso > maxDate)) return;
    onChange?.(iso);
    setOpen(false);
  };

  return (
    <>
      <Pressable
        unstable_pressDelay={0}
        accessibilityRole="button"
        accessibilityLabel={label || placeholder}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => [
          {
            minHeight: compact ? 36 : 42,
            borderRadius: compact ? 11 : 13,
            borderWidth: 1,
            borderColor: open ? theme.accentBorder : theme.inputBorder,
            backgroundColor: theme.inputBg,
            paddingHorizontal: compact ? 10 : 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            opacity: pressed ? 0.85 : 1,
          },
          style,
        ]}
      >
        <Ionicons name="calendar-outline" size={compact ? 15 : 17} color={theme.accent} />
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontFamily: FONTS.sansMedium,
            fontSize: compact ? 13 : 14,
            color: value ? theme.content : theme.placeholder,
            fontVariant: ['tabular-nums'],
          }}
        >
          {(() => {
            if (!value) return placeholder;
            const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
            return m ? `${m[3]}/${m[2]}/${m[1]}` : value;
          })()}
        </Text>
        {allowClear && value ? (
          <Pressable
            unstable_pressDelay={0}
            hitSlop={8}
            onPress={(e) => {
              e.stopPropagation?.();
              onChange?.('');
            }}
          >
            <Ionicons name="close" size={15} color={theme.contentMuted} />
          </Pressable>
        ) : null}
      </Pressable>

      <Sheet open={open} onClose={() => setOpen(false)} title={label ? `Choose ${label}` : 'Choose date'}>
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Pressable
              unstable_pressDelay={0}
              onPress={() => stepMonth(-1)}
              hitSlop={8}
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.line,
                backgroundColor: theme.surfaceSoft,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Ionicons name="chevron-back" size={18} color={theme.content} />
            </Pressable>

            <Text style={{ fontFamily: FONTS.displayBold, fontSize: 16, color: theme.content }}>
              {MONTH_NAMES[viewMonth]} {viewYear}
            </Text>

            <Pressable
              unstable_pressDelay={0}
              onPress={() => stepMonth(1)}
              hitSlop={8}
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.line,
                backgroundColor: theme.surfaceSoft,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Ionicons name="chevron-forward" size={18} color={theme.content} />
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row' }}>
            {WEEK_DAYS.map((wd) => (
              <Text
                key={wd}
                style={{
                  flex: 1,
                  textAlign: 'center',
                  fontFamily: FONTS.sansBold,
                  fontSize: 12,
                  color: theme.contentSubtle,
                  paddingVertical: 4,
                }}
              >
                {wd}
              </Text>
            ))}
          </View>

          <View style={{ gap: 4 }}>
            {Array.from({ length: cells.length / 7 }, (_, rowIdx) => (
              <View key={rowIdx} style={{ flexDirection: 'row', gap: 4 }}>
                {cells.slice(rowIdx * 7, rowIdx * 7 + 7).map((dayNum, colIdx) => {
                  if (!dayNum) return <View key={`empty-${colIdx}`} style={{ flex: 1, height: 38 }} />;
                  const iso = toIsoDate(viewYear, viewMonth, dayNum);
                  const isSelected = iso === value;
                  const isToday = iso === todayIso;
                  const outOfRange = !!((minDate && iso < minDate) || (maxDate && iso > maxDate));
                  return (
                    <Pressable
                      key={iso}
                      unstable_pressDelay={0}
                      disabled={outOfRange}
                      onPress={() => selectIso(iso)}
                      style={({ pressed }) => ({
                        flex: 1,
                        height: 38,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: isSelected
                          ? theme.accentSolid
                          : isToday
                            ? theme.accentBg
                            : 'transparent',
                        borderWidth: isToday && !isSelected ? 1 : 0,
                        borderColor: theme.accentBorder,
                        opacity: outOfRange ? 0.28 : pressed ? 0.72 : 1,
                      })}
                    >
                      <Text
                        style={{
                          fontFamily: isSelected || isToday ? FONTS.sansBold : FONTS.sansMedium,
                          fontSize: 14,
                          color: isSelected ? '#FFFFFF' : isToday ? theme.accent : theme.content,
                        }}
                      >
                        {dayNum}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
            <Chip label="Today" icon="today-outline" tone="accent" onPress={() => selectIso(todayIso)} />
            {allowClear && value ? (
              <Chip
                label="Clear"
                tone="neutral"
                onPress={() => {
                  onChange?.('');
                  setOpen(false);
                }}
              />
            ) : null}
          </View>
        </View>
      </Sheet>
    </>
  );
}
