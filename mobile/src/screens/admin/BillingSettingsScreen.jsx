import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { buildEscPosTestPage, canDirectWifiPrint, saveWifiPrinter, sendDirectWifiPrint } from '../../lib/escPos';
import { useStaff } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import { AppInput, AppScrollView, AppSwitch, AuroraBg, ErrorToast, GhostButton, GlassCard, PageHeader, PrimaryButton } from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

export default function BillingSettingsScreen({ navigation }) {
  const { theme } = useTheme();
  const { site } = useStaff();
  const r = useResponsive();
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [testingPrint, setTestingPrint] = useState(false);

  useEffect(() => {
    staffApi
      .get('/admin/billing-settings')
      .then(setForm)
      .catch((e) => setErr(e.message));
  }, []);

  const upiTrimmed = (form?.upiId ?? '').trim();
  const upiValid = upiTrimmed === '' || (upiTrimmed.includes('@') && !/\s/.test(upiTrimmed));
  const printerIpTrimmed = (form?.printerIp ?? '').trim();
  const printerIpValid = printerIpTrimmed === '' || /^(\d{1,3}\.){3}\d{1,3}$|^[a-zA-Z0-9.-]+$/.test(printerIpTrimmed);
  const printerPortNum = Number(form?.printerPort ?? 9100);
  const printerPortValid = Number.isInteger(printerPortNum) && printerPortNum >= 1 && printerPortNum <= 65535;

  const invalid =
    !form ||
    !upiValid ||
    !printerIpValid ||
    !printerPortValid ||
    ['gstRate', 'vatRate'].some(
      (k) => form[k] === '' || !Number.isFinite(Number(form[k])) || Number(form[k]) < 0 || Number(form[k]) > 100
    );

  const save = async () => {
    if (busy || invalid) return;
    setBusy(true);
    setMessage('');
    setErr('');
    try {
      const saved = await staffApi.patch('/admin/billing-settings', {
        gstEnabled: !!form.gstEnabled,
        gstRate: Number(form.gstRate),
        vatEnabled: !!form.vatEnabled,
        vatRate: Number(form.vatRate),
        upiId: upiTrimmed,
        showPricesInCustomerApp: form.showPricesInCustomerApp !== false,
        printerIp: printerIpTrimmed,
        printerPort: printerPortNum,
        printerWidth: Number(form?.printerWidth) === 58 ? 58 : 80,
      });
      setForm(saved);
      if (printerIpTrimmed) {
        await saveWifiPrinter({
          ip: printerIpTrimmed,
          port: printerPortNum,
          width: Number(saved?.printerWidth ?? form?.printerWidth) === 58 ? 58 : 80,
        });
      }
      setMessage('Saved. Applies to new bills, payment UPI QR codes, and WiFi printing from now on.');
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const testPrint = async () => {
    if (testingPrint || busy || !printerIpTrimmed || !printerIpValid || !printerPortValid) return;
    setTestingPrint(true);
    setMessage('');
    setErr('');
    const width = Number(form?.printerWidth) === 58 ? 58 : 80;
    try {
      if (canDirectWifiPrint()) {
        await sendDirectWifiPrint(printerIpTrimmed, printerPortNum, buildEscPosTestPage(width, site?.name));
        await saveWifiPrinter({ ip: printerIpTrimmed, port: printerPortNum, width });
        setMessage(`✓ Test print sent directly to ${printerIpTrimmed}:${printerPortNum} (${width}mm).`);
      } else {
        const res = await staffApi.post('/admin/billing-settings/test-print', {
          printerIp: printerIpTrimmed,
          printerPort: printerPortNum,
          printerWidth: width,
        });
        setMessage(`✓ Test print sent to ${res.ip}:${res.port} (${res.width}mm).`);
      }
    } catch (e) {
      setErr(e.message);
    }
    setTestingPrint(false);
  };

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView keyboardShouldPersistTaps="always" contentContainerStyle={r.scrollContentStyle()}>
        <PageHeader
          title="Settings"
          subtitle="Configure UPI payment ID and taxes for new bills. Generated and paid bills keep their original tax rates."
        />

        {!form ? (
          <GlassCard style={{ paddingVertical: 20, alignItems: 'center', gap: 8 }}>
            <ActivityIndicator size="small" color={theme.accent} />
            <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>Loading settings…</Text>
          </GlassCard>
        ) : (
          <GlassCard style={{ gap: 10, padding: 12 }}>
            <View style={{ gap: 5, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: theme.line }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15.5, color: theme.content }}>
                UPI ID (for payment QR)
              </Text>
              <AppInput
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="e.g. business@okicici"
                value={form.upiId ?? ''}
                onChangeText={(v) => setForm((f) => ({ ...f, upiId: v }))}
                style={{ minHeight: 40, paddingVertical: 7, borderRadius: 12, fontSize: 14.5 }}
              />
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 16, color: theme.contentMuted }}>
                Used to generate the UPI QR code on the waiter’s Collect payment screen.
              </Text>
              {!upiValid ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.rose }}>
                  Enter a valid UPI ID (e.g. name@bank) with no spaces.
                </Text>
              ) : null}
            </View>

            {[
              ['gst', 'GST', 'Food, Soft Drinks and Tobacco. Split equally into CGST and SGST.'],
              ['vat', 'VAT', 'Bar items only.'],
            ].map(([key, label, hint]) => (
              <View key={key} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15.5, color: theme.content }}>Enable {label}</Text>
                  <AppSwitch
                    value={!!form[`${key}Enabled`]}
                    accessibilityLabel={`Enable ${label}`}
                    onValueChange={(v) => setForm((f) => ({ ...f, [`${key}Enabled`]: v }))}
                  />
                </View>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 16, color: theme.contentMuted }}>{hint}</Text>
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.content, marginTop: 2 }}>{label} rate (%)</Text>
                <AppInput
                  keyboardType="decimal-pad"
                  value={String(form[`${key}Rate`] ?? '')}
                  onChangeText={(v) => setForm((f) => ({ ...f, [`${key}Rate`]: v }))}
                  style={{ minHeight: 40, paddingVertical: 7, borderRadius: 12, fontSize: 14.5 }}
                />
              </View>
            ))}

            <View style={{ gap: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: theme.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15.5, color: theme.content, flex: 1 }}>
                  Show Prices for Customer to View
                </Text>
                <AppSwitch
                  value={form.showPricesInCustomerApp !== false}
                  accessibilityLabel="Show Prices for Customer to View"
                  onValueChange={(v) => setForm((f) => ({ ...f, showPricesInCustomerApp: v }))}
                />
              </View>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 16, color: theme.contentMuted }}>
                When off, the customer QR view shows ordered items and quantities without prices or totals. Staff billing still shows amounts.
              </Text>
            </View>

            <View style={{ gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: theme.line }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15.5, color: theme.content }}>
                WiFi Thermal Printer (ESC/POS)
              </Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 16, color: theme.contentMuted }}>
                Optional. Enter the thermal printer’s local IP address (port 9100) for 1-tap direct printing on the same WiFi/LAN.
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 2, gap: 3 }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.content }}>Printer IP Address</Text>
                  <AppInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="e.g. 192.168.1.100"
                    value={form.printerIp ?? ''}
                    onChangeText={(v) => setForm((f) => ({ ...f, printerIp: v }))}
                    style={{ minHeight: 40, paddingVertical: 7, borderRadius: 12, fontSize: 14 }}
                  />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.content }}>Port</Text>
                  <AppInput
                    keyboardType="number-pad"
                    value={String(form.printerPort ?? 9100)}
                    onChangeText={(v) => setForm((f) => ({ ...f, printerPort: v.replace(/\D/g, '') }))}
                    style={{ minHeight: 40, paddingVertical: 7, borderRadius: 12, fontSize: 14 }}
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.content }}>Paper:</Text>
                  {[80, 58].map((w) => {
                    const active = (Number(form.printerWidth) || 80) === w;
                    return (
                      <Pressable
                        key={w}
                        unstable_pressDelay={0}
                        onPress={() => setForm((f) => ({ ...f, printerWidth: w }))}
                        style={({ pressed }) => ({
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: active ? theme.accentSolid : theme.line,
                          backgroundColor: active ? theme.accentBg : theme.surfaceSoft,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          opacity: pressed ? 0.75 : 1,
                        })}
                      >
                        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: active ? theme.accent : theme.contentMuted }}>
                          {w} mm
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <GhostButton
                  small
                  icon="print-outline"
                  title={testingPrint ? 'Sending…' : 'Test Print'}
                  disabled={testingPrint || busy || !printerIpTrimmed || !printerIpValid || !printerPortValid}
                  onPress={testPrint}
                  style={{ minHeight: 36, paddingVertical: 6 }}
                />
              </View>
              {!printerIpValid ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.rose }}>
                  Enter a valid IP address (e.g. 192.168.1.100).
                </Text>
              ) : null}
              {!printerPortValid ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.rose }}>
                  Port must be between 1 and 65535.
                </Text>
              ) : null}
            </View>

            <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 16, color: theme.contentMuted }}>
              Tax is added after the waiter’s bill discount. Grand total rounds to the nearest rupee. Enter the rates applicable to your business; both taxes start disabled.
            </Text>

            <PrimaryButton title={busy ? 'Saving…' : 'Save settings'} disabled={busy || invalid} loading={busy} onPress={save} />

            {message ? (
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.mint }}>{message}</Text>
            ) : null}
          </GlassCard>
        )}
      </AppScrollView>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
