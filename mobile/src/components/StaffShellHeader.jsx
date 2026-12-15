import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useStaff } from '../context/StaffContext';
import { FONTS } from '../theme/tokens';
import { useResponsive } from '../lib/responsive';
import { GhostButton, GreenButton, OfflineBanner, PulseGlowView, Sheet, useGuardedPress } from './ui';
import ChangePinSheet from './ChangePinSheet';
import UnwindLogo from './UnwindLogo';

export default function StaffShellHeader({ navigation }) {
  const { theme, isDark, toggleTheme } = useTheme();
  const { staff, site, online, logout, billAlerts, dismissBillAlert } = useStaff();
  const pinLabel = site?.passwordLogin && staff?.role === 'MANAGER' ? 'Change password' : 'Change PIN';
  const r = useResponsive();
  const insets = r.insets;
  const [accountOpen, setAccountOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const guardedToggleTheme = useGuardedPress(toggleTheme, false, 300);
  const guardedOpenAccount = useGuardedPress(() => setAccountOpen(true), false, 450);

  const openAlert = useGuardedPress((ev) => {
    dismissBillAlert(ev.sessionId);
    if (staff?.role === 'MANAGER') {
      navigation.navigate('Sessions', { sessionId: ev.sessionId });
    } else {
      navigation.navigate('BookingOrder', {
        bookingId: ev.bookingId,
        collectPaymentSessionId: ev.sessionId,
        collectTrigger: Date.now(),
      });
    }
  }, false, 500);

  return (
    <>
      <View
        style={{
          paddingTop: insets.top,
          backgroundColor: theme.isDark ? 'rgba(6, 7, 15, 0.88)' : 'rgba(245, 247, 252, 0.94)',
          borderBottomWidth: 1,
          borderBottomColor: theme.line,
        }}
      >
        <OfflineBanner show={!online} />
        <View
          style={{
            width: '100%',
            maxWidth: r.contentMaxWidth,
            alignSelf: 'center',
            height: r.isCompact ? 50 : 54,
            paddingLeft: r.padL,
            paddingRight: r.padR,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, paddingRight: 8 }}>
            <UnwindLogo size={34} borderRadius={11} />
            <Text numberOfLines={1} style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content, flexShrink: 1 }}>
              {site?.name || 'Bar Easy'}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              unstable_pressDelay={0} onPress={guardedToggleTheme}
              accessibilityLabel="Toggle dark or light theme"
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.surfaceSoft,
                borderWidth: 1,
                borderColor: theme.glassBorder,
              }}
            >
              <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={18} color={theme.content} />
            </Pressable>

            <Pressable
              unstable_pressDelay={0} onPress={guardedOpenAccount}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4 }}
            >
              <View style={{ alignItems: 'flex-end' }}>
                <Text
                  numberOfLines={1}
                  style={{ maxWidth: r.isCompact ? 82 : r.isTablet ? 200 : 120, fontFamily: FONTS.sansSemi, fontSize: r.isCompact ? 12.5 : 13.5, color: theme.content }}
                >
                  {staff?.name}
                </Text>
                <Text
                  style={{
                    fontFamily: FONTS.sansSemi,
                    fontSize: 10.5,
                    textTransform: 'uppercase',
                    letterSpacing: 0.6,
                    color: theme.contentMuted,
                  }}
                >
                  {staff?.role?.toLowerCase()}
                </Text>
              </View>
              <LinearGradient
                colors={theme.primaryGradient}
                style={{ width: 34, height: 34, borderRadius: 999, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: '#FFFFFF' }}>
                  {staff?.name?.[0]?.toUpperCase() || '?'}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </View>

      {billAlerts.length > 0 ? (
        <View style={{ paddingHorizontal: 14, paddingTop: 10, gap: 8 }}>
          {billAlerts.map((ev) => (
            <PulseGlowView key={ev.sessionId} active color={theme.amber} borderRadius={20}>
              <View
                style={{
                  backgroundColor: theme.glassStrong,
                  borderColor: theme.amberBorder,
                  borderWidth: 1.5,
                  borderRadius: 20,
                  padding: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Ionicons name="receipt-outline" size={24} color={theme.amber} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: theme.content }}>
                    {ev.table}
                    {ev.seats?.length ? ` · Seat ${ev.seats.join(', ')}` : ''} wants the bill
                  </Text>
                  {ev.customerName ? (
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                      {ev.customerName}
                    </Text>
                  ) : null}
                </View>
                <GreenButton small title="Open" onPress={() => openAlert(ev)} />
                <Pressable onPress={() => dismissBillAlert(ev.sessionId)} style={{ padding: 6 }}>
                  <Ionicons name="close-outline" size={20} color={theme.contentMuted} />
                </Pressable>
              </View>
            </PulseGlowView>
          ))}
        </View>
      ) : null}

      <Sheet open={accountOpen} onClose={() => setAccountOpen(false)} title={`${staff?.name || 'Account'} (${staff?.role?.toLowerCase()})`}>
        <View style={{ gap: 10 }}>
          <GhostButton
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            icon={isDark ? 'sunny-outline' : 'moon-outline'}
            onPress={toggleTheme}
          />
          <GhostButton
            title={pinLabel}
            icon="key-outline"
            onPress={() => {
              setAccountOpen(false);
              setPinOpen(true);
            }}
          />
          <GhostButton
            danger
            title="Logout"
            icon="log-out-outline"
            onPress={() => {
              setAccountOpen(false);
              logout();
            }}
          />
        </View>
      </Sheet>

      <ChangePinSheet open={pinOpen} onClose={() => setPinOpen(false)} />
    </>
  );
}
