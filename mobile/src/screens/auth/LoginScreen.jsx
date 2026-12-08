import { useRef, useState } from 'react';
import { ImageBackground, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { DEFAULT_API_ORIGIN, staffApi } from '../../lib/api';
import { useStaff } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import { AppInput, AppScrollView, GhostButton, PrimaryButton, Sheet } from '../../components/ui';
import UnwindLogo from '../../components/UnwindLogo';

const LOUNGE_BG = require('../../../assets/restaurant-lounge.webp');

export default function LoginScreen() {
  const { theme, isDark, toggleTheme } = useTheme();
  const { login, apiOrigin, setApiOrigin } = useStaff();
  const r = useResponsive();
  const insets = r.insets;
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const [serverOpen, setServerOpen] = useState(false);
  const [originDraft, setOriginDraft] = useState(apiOrigin);
  const pinRef = useRef(null);

  const submit = async () => {
    if (busy || !name.trim() || pin.length !== 4) return;
    setBusy(true);
    setErr('');
    try {
      const res = await staffApi.post('/staff/login', { name: name.trim(), pin });
      await login({ token: res.token, staff: res.staff });
    } catch (e) {
      setErr(e.message);
      setPin('');
    }
    setBusy(false);
  };

  const saveServer = async () => {
    await setApiOrigin(originDraft || DEFAULT_API_ORIGIN);
    setServerOpen(false);
  };

  const canSubmit = !busy && name.trim().length > 0 && pin.length === 4;
  const focusBorderColor = isDark ? 'rgba(167, 139, 250, 0.78)' : '#8B5CF6';
  const idleInputBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : '#DDD6F2';
  const inputBg = isDark ? 'rgba(255, 255, 255, 0.06)' : '#FFFFFF';
  const cardColors = isDark ? ['rgba(33, 25, 46, 0.94)', 'rgba(21, 18, 32, 0.95)'] : ['rgba(255, 255, 255, 0.96)', 'rgba(252, 249, 255, 0.94)'];
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : '#E9E4F5';

  return (
    <View style={{ flex: 1, backgroundColor: isDark ? '#100D20' : '#E8DDFF' }}>
      <LinearGradient
        colors={isDark ? ['#2C184F', '#100D20', '#090B18'] : ['#E8DDFF', '#F5F0FF', '#DDC9FF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <ImageBackground
        source={LOUNGE_BG}
        resizeMode="cover"
        style={StyleSheet.absoluteFill}
        imageStyle={{ opacity: isDark ? 0.14 : 0.28 }}
      />

      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={240} height={160} viewBox="0 0 400 260" style={{ position: 'absolute', left: -40, top: -30, opacity: isDark ? 0.15 : 0.35 }}>
          <Defs>
            <SvgLinearGradient id="loginWaveTop" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#A78BFA" />
              <Stop offset="100%" stopColor="#DDD6FE" stopOpacity={0} />
            </SvgLinearGradient>
          </Defs>
          <Path d="M0 0H400C340 120 190 190 0 210V0Z" fill="url(#loginWaveTop)" />
        </Svg>

        <Svg
          width="100%"
          height={150}
          viewBox="0 0 1200 220"
          preserveAspectRatio="none"
          style={{ position: 'absolute', bottom: 0, left: 0, right: 0, opacity: isDark ? 0.16 : 0.32 }}
        >
          <Defs>
            <SvgLinearGradient id="loginWaveBot" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#DDD6FE" stopOpacity={0} />
              <Stop offset="100%" stopColor="#8B5CF6" />
            </SvgLinearGradient>
          </Defs>
          <Path d="M0 190C340 120 740 210 1200 80V220H0V190Z" fill="url(#loginWaveBot)" />
        </Svg>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View
          style={{
            position: 'absolute',
            top: insets.top + 14,
            right: 16,
            zIndex: 20,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Pressable
            unstable_pressDelay={0}
            onPress={() => {
              setOriginDraft(apiOrigin);
              setServerOpen(true);
            }}
            style={{
              height: 44,
              borderRadius: 999,
              paddingHorizontal: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: isDark ? 'rgba(15, 23, 43, 0.90)' : 'rgba(255, 255, 255, 0.95)',
              borderWidth: 1,
              borderColor: cardBorder,
              shadowColor: '#141432',
              shadowOpacity: 0.12,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 3 },
              elevation: 3,
            }}
          >
            <Ionicons name="settings-outline" size={16} color={theme.contentMuted} />
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.contentMuted }}>Server</Text>
          </Pressable>

          <Pressable
            unstable_pressDelay={0}
            onPress={toggleTheme}
            accessibilityLabel="Toggle dark or light theme"
            style={{
              width: 46,
              height: 46,
              borderRadius: 999,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isDark ? 'rgba(15, 23, 43, 0.90)' : 'rgba(255, 255, 255, 0.95)',
              borderWidth: 1,
              borderColor: cardBorder,
              shadowColor: '#141432',
              shadowOpacity: 0.14,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 3 },
              elevation: 4,
            }}
          >
            <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={20} color={theme.content} />
          </Pressable>
        </View>

        <AppScrollView
          scrollToTop={false}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingLeft: r.padL + 4,
            paddingRight: r.padR + 4,
            paddingTop: insets.top + (r.isLandscape ? 56 : 72),
            paddingBottom: insets.bottom + 24,
          }}
          keyboardShouldPersistTaps="always"
        >
          <View
            style={{
              maxWidth: 420,
              width: '100%',
              alignSelf: 'center',
              borderRadius: 28,
              borderWidth: 1,
              borderColor: cardBorder,
              overflow: 'hidden',
              shadowColor: isDark ? '#000000' : '#7C3AED',
              shadowOpacity: isDark ? 0.45 : 0.2,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 14 },
              elevation: 10,
            }}
          >
            <LinearGradient
              colors={cardColors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ padding: r.isCompact ? 22 : 28, gap: 18 }}
            >
              <View style={{ alignItems: 'center' }}>
                {!r.isLandscape ? (
                  <UnwindLogo size={58} borderRadius={18} style={{ marginBottom: 14 }} />
                ) : null}

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <Text
                    style={{
                      fontFamily: FONTS.displayExtra,
                      fontSize: r.isCompact ? 27 : 31,
                      letterSpacing: -0.6,
                      color: isDark ? '#FFFFFF' : '#141432',
                    }}
                  >
                    Unwind{' '}
                  </Text>
                  <Svg height={r.isCompact ? 34 : 38} width={86}>
                    <Defs>
                      <SvgLinearGradient id="unwindStaffWord" x1="0%" y1="0%" x2="100%" y2="0%">
                        {isDark ? (
                          <>
                            <Stop offset="0%" stopColor="#C4B5FD" />
                            <Stop offset="100%" stopColor="#A5B4FC" />
                          </>
                        ) : (
                          <>
                            <Stop offset="0%" stopColor="#7C3AED" />
                            <Stop offset="100%" stopColor="#5B21B6" />
                          </>
                        )}
                      </SvgLinearGradient>
                    </Defs>
                    <SvgText
                      fill="url(#unwindStaffWord)"
                      fontSize={r.isCompact ? 27 : 31}
                      fontWeight="800"
                      fontFamily={FONTS.displayExtra}
                      x="0"
                      y={r.isCompact ? 27 : 30}
                    >
                      Staff
                    </SvgText>
                  </Svg>
                </View>

                <Text style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 14.5, color: theme.contentMuted }}>
                  Sign in with your name and PIN
                </Text>
              </View>

              <View style={{ gap: 12 }}>
                <View style={{ position: 'relative', justifyContent: 'center' }}>
                  <View style={{ position: 'absolute', left: 15, zIndex: 2 }} pointerEvents="none">
                    <Ionicons
                      name="person-outline"
                      size={19}
                      color={focusedField === 'name' ? '#8B5CF6' : theme.placeholder}
                    />
                  </View>
                  <AppInput
                    placeholder="Enter your name"
                    autoCapitalize="words"
                    autoCorrect={false}
                    autoComplete="username"
                    value={name}
                    onChangeText={setName}
                    onFocus={() => setFocusedField('name')}
                    onBlur={() => setFocusedField((f) => (f === 'name' ? null : f))}
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => pinRef.current?.focus()}
                    style={{
                      minHeight: 50,
                      borderRadius: 14,
                      borderWidth: 1.5,
                      borderColor: focusedField === 'name' ? focusBorderColor : idleInputBorder,
                      backgroundColor: inputBg,
                      paddingLeft: 44,
                      paddingRight: 16,
                      fontSize: 16,
                      fontFamily: FONTS.sansMedium,
                    }}
                  />
                </View>

                <View style={{ position: 'relative', justifyContent: 'center' }}>
                  <View style={{ position: 'absolute', left: 15, zIndex: 2 }} pointerEvents="none">
                    <Ionicons
                      name="lock-closed-outline"
                      size={19}
                      color={focusedField === 'pin' ? '#8B5CF6' : theme.placeholder}
                    />
                  </View>
                  <AppInput
                    ref={pinRef}
                    placeholder="Enter 4-digit PIN"
                    keyboardType="number-pad"
                    returnKeyType="done"
                    secureTextEntry={!showPin}
                    maxLength={4}
                    autoComplete="current-password"
                    value={pin}
                    onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))}
                    onFocus={() => setFocusedField('pin')}
                    onBlur={() => setFocusedField((f) => (f === 'pin' ? null : f))}
                    onSubmitEditing={submit}
                    style={{
                      minHeight: 50,
                      borderRadius: 14,
                      borderWidth: 1.5,
                      borderColor: focusedField === 'pin' ? focusBorderColor : idleInputBorder,
                      backgroundColor: inputBg,
                      paddingLeft: 44,
                      paddingRight: 48,
                      fontSize: 16,
                      fontFamily: FONTS.sansMedium,
                      letterSpacing: pin && !showPin ? 4 : 0,
                    }}
                  />
                  <Pressable
                    unstable_pressDelay={0}
                    accessibilityLabel={showPin ? 'Hide PIN' : 'Show PIN'}
                    onPress={() => setShowPin((v) => !v)}
                    hitSlop={6}
                    style={{
                      position: 'absolute',
                      right: 6,
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons
                      name={showPin ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={theme.contentMuted}
                    />
                  </Pressable>
                </View>
              </View>

              {err ? (
                <View
                  style={{
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: theme.roseBorder,
                    backgroundColor: theme.roseBg,
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                  }}
                >
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose, textAlign: 'center' }}>
                    {err}
                  </Text>
                </View>
              ) : null}

              <Pressable
                disabled={!canSubmit}
                unstable_pressDelay={0}
                onPress={submit}
                style={({ pressed }) => ({
                  height: 50,
                  borderRadius: 14,
                  overflow: 'hidden',
                  opacity: !canSubmit ? 0.5 : 1,
                  transform: [{ scale: pressed && canSubmit ? 0.98 : 1 }],
                  shadowColor: '#7C3AED',
                  shadowOpacity: canSubmit ? 0.38 : 0,
                  shadowRadius: 14,
                  shadowOffset: { width: 0, height: 6 },
                  elevation: canSubmit ? 5 : 0,
                })}
              >
                <LinearGradient
                  colors={['#7C3AED', '#5B21B6']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: '#FFFFFF' }}>
                    {busy ? 'Signing in…' : 'Sign in'}
                  </Text>
                  {!busy ? <Ionicons name="arrow-forward-outline" size={18} color="#FFFFFF" /> : null}
                </LinearGradient>
              </Pressable>

              <Text
                numberOfLines={1}
                style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentSubtle, textAlign: 'center' }}
              >
                {apiOrigin}
              </Text>
            </LinearGradient>
          </View>
        </AppScrollView>
      </KeyboardAvoidingView>

      <Sheet open={serverOpen} onClose={() => setServerOpen(false)} title="Server URL">
        <View style={{ gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
            Use the hosted dev server or your local LAN IP (for example http://192.168.1.50:4100).
          </Text>
          <AppInput
            value={originDraft}
            onChangeText={setOriginDraft}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://bareasy.oclocksoftware.info"
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <GhostButton
              small
              style={{ flex: 1 }}
              title="Use Dev Server"
              onPress={() => setOriginDraft('https://bareasy.oclocksoftware.info')}
            />
            <PrimaryButton small style={{ flex: 1 }} title="Save" onPress={saveServer} />
          </View>
        </View>
      </Sheet>
    </View>
  );
}
