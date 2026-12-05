import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { DEFAULT_API_ORIGIN, staffApi } from '../../lib/api';
import { useStaff } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import { AppInput, AppScrollView, AuroraBg, GhostButton, GlassCard, PrimaryButton, Sheet } from '../../components/ui';
import UnwindLogo from '../../components/UnwindLogo';

export default function LoginScreen() {
  const { theme, isDark, toggleTheme } = useTheme();
  const { login, apiOrigin, setApiOrigin } = useStaff();
  const r = useResponsive();
  const insets = r.insets;
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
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

  const focusBorderColor = theme.isDark ? 'rgba(167, 139, 250, 0.72)' : '#8B5CF6';
  const focusBgColor = theme.isDark ? 'rgba(255, 255, 255, 0.09)' : '#FFFFFF';
  const idleInputBg = theme.isDark ? 'rgba(0, 0, 0, 0.30)' : '#FFFFFF';
  const idleInputBorder = theme.isDark ? 'rgba(255, 255, 255, 0.20)' : '#DCD1EF';

  return (
    <AuroraBg>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View
          style={{
            position: 'absolute',
            top: insets.top + 12,
            right: 16,
            zIndex: 10,
            flexDirection: 'row',
            gap: 8,
          }}
        >
          <Pressable
            onPress={() => {
              setOriginDraft(apiOrigin);
              setServerOpen(true);
            }}
            style={{
              height: 40,
              borderRadius: 999,
              paddingHorizontal: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              backgroundColor: theme.surfaceSoft,
              borderWidth: 1,
              borderColor: theme.glassBorder,
            }}
          >
            <Ionicons name="settings-outline" size={15} color={theme.contentMuted} />
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.contentMuted }}>Server</Text>
          </Pressable>
          <Pressable
            onPress={toggleTheme}
            style={{
              width: 40,
              height: 40,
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
        </View>

        <AppScrollView
          scrollToTop={false}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingLeft: r.padL + 4,
            paddingRight: r.padR + 4,
            paddingTop: insets.top + (r.isCompact || r.isLandscape ? 48 : 60),
            paddingBottom: insets.bottom + 24,
          }}
          keyboardShouldPersistTaps="always"
        >
          <GlassCard
            style={{
              maxWidth: 384,
              width: '100%',
              alignSelf: 'center',
              padding: r.isCompact ? 20 : 28,
              borderRadius: r.isCompact ? 26 : 32,
            }}
          >
            <View style={{ alignItems: 'center', marginBottom: 18 }}>
              <UnwindLogo
                size={r.isCompact ? 58 : 68}
                borderRadius={r.isCompact ? 18 : 22}
                style={{ marginBottom: 10 }}
              />
              <Svg height={r.isCompact ? 34 : 38} width="240">
                <Defs>
                  <SvgLinearGradient id="unwindLoginTitle" x1="0%" y1="0%" x2="100%" y2="0%">
                    {theme.isDark ? (
                      <>
                        <Stop offset="0%" stopColor="#C4B5FD" />
                        <Stop offset="50%" stopColor="#F0ABFC" />
                        <Stop offset="100%" stopColor="#A5F3FC" />
                      </>
                    ) : (
                      <>
                        <Stop offset="0%" stopColor="#6D28D9" />
                        <Stop offset="60%" stopColor="#4338CA" />
                        <Stop offset="100%" stopColor="#0369A1" />
                      </>
                    )}
                  </SvgLinearGradient>
                </Defs>
                <SvgText
                  fill="url(#unwindLoginTitle)"
                  fontSize={r.isCompact ? 26 : 30}
                  fontWeight="800"
                  fontFamily={FONTS.displayExtra}
                  x="120"
                  y={r.isCompact ? 26 : 30}
                  textAnchor="middle"
                >
                  Unwind Staff
                </SvgText>
              </Svg>
              <Text style={{ marginTop: 2, fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>
                Sign in with your name and PIN
              </Text>
            </View>

            <View style={{ gap: 16 }}>
              <AppInput
                placeholder="Name"
                autoCapitalize="words"
                autoCorrect={false}
                value={name}
                onChangeText={setName}
                onFocus={() => setFocusedField('name')}
                onBlur={() => setFocusedField((f) => (f === 'name' ? null : f))}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => pinRef.current?.focus()}
                style={{
                  minHeight: 56,
                  borderRadius: 16,
                  borderWidth: focusedField === 'name' ? 1.5 : 1,
                  borderColor: focusedField === 'name' ? focusBorderColor : idleInputBorder,
                  backgroundColor: focusedField === 'name' ? focusBgColor : idleInputBg,
                  paddingHorizontal: 16,
                  fontSize: 17,
                  fontFamily: FONTS.sans,
                }}
              />

              <View style={{ position: 'relative', justifyContent: 'center' }}>
                <AppInput
                  ref={pinRef}
                  placeholder=""
                  keyboardType="number-pad"
                  returnKeyType="done"
                  secureTextEntry
                  caretHidden
                  selectionColor="transparent"
                  maxLength={4}
                  value={pin}
                  onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))}
                  onFocus={() => setFocusedField('pin')}
                  onBlur={() => setFocusedField((f) => (f === 'pin' ? null : f))}
                  onSubmitEditing={submit}
                  style={{
                    minHeight: 56,
                    height: 56,
                    borderRadius: 16,
                    borderWidth: focusedField === 'pin' ? 1.5 : 1,
                    borderColor: focusedField === 'pin' ? focusBorderColor : idleInputBorder,
                    backgroundColor: focusedField === 'pin' ? focusBgColor : idleInputBg,
                    color: 'transparent',
                    textAlign: 'center',
                    fontSize: 16,
                    paddingHorizontal: 16,
                  }}
                />
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 18,
                  }}
                >
                  {pin.length === 0
                    ? [0, 1, 2, 3].map((idx) => (
                        <View
                          key={idx}
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: 999,
                            backgroundColor: theme.placeholder,
                            opacity: focusedField === 'pin' ? 0.55 : 0.72,
                          }}
                        />
                      ))
                    : Array.from({ length: pin.length }).map((_, idx) => (
                        <View
                          key={idx}
                          style={{
                            width: 15,
                            height: 15,
                            borderRadius: 999,
                            backgroundColor: theme.content,
                          }}
                        />
                      ))}
                </View>
              </View>

              {err ? (
                <View style={{ borderRadius: 12, backgroundColor: theme.roseBg, paddingVertical: 10, paddingHorizontal: 12 }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose, textAlign: 'center' }}>
                    {err}
                  </Text>
                </View>
              ) : null}

              <PrimaryButton
                title={busy ? '…' : 'Sign in'}
                loading={busy}
                disabled={!name.trim() || pin.length !== 4}
                onPress={submit}
                style={{ minHeight: 56, borderRadius: 16, alignSelf: 'stretch' }}
              />

              <Text
                numberOfLines={1}
                style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentSubtle, textAlign: 'center' }}
              >
                {apiOrigin}
              </Text>
            </View>
          </GlassCard>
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
    </AuroraBg>
  );
}
