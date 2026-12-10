import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import { AppInput, AppScrollView, AuroraBg, ErrorToast, GlassCard, PageHeader, PrimaryButton } from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

export default function BillingSettingsScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    staffApi
      .get('/admin/billing-settings')
      .then(setForm)
      .catch((e) => setErr(e.message));
  }, []);

  const upiTrimmed = (form?.upiId ?? '').trim();
  const upiValid = upiTrimmed === '' || (upiTrimmed.includes('@') && !/\s/.test(upiTrimmed));

  const invalid =
    !form ||
    !upiValid ||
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
      });
      setForm(saved);
      setMessage('Saved. Applies to new bills and payment UPI QR codes from now on.');
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView keyboardShouldPersistTaps="always" contentContainerStyle={r.scrollContentStyle()}>
        <PageHeader
          title="Settings"
          subtitle="Configure UPI payment ID and taxes for new bills. Generated and paid bills keep their original tax rates."
        />

        {form ? (
          <GlassCard style={{ gap: 16 }}>
            <View style={{ gap: 8, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: theme.line }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16.5, color: theme.content }}>
                UPI ID (for payment QR)
              </Text>
              <AppInput
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="e.g. business@okicici"
                value={form.upiId ?? ''}
                onChangeText={(v) => setForm((f) => ({ ...f, upiId: v }))}
              />
              <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                Used to generate the UPI QR code on the waiter’s Collect payment screen.
              </Text>
              {!upiValid ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.rose }}>
                  Enter a valid UPI ID (e.g. name@bank) with no spaces.
                </Text>
              ) : null}
            </View>

            {[
              ['gst', 'GST', 'Food, Soft Drinks and Tobacco. Split equally into CGST and SGST.'],
              ['vat', 'VAT', 'Bar items only.'],
            ].map(([key, label, hint]) => (
              <View key={key} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16.5, color: theme.content }}>Enable {label}</Text>
                  <Switch
                    value={!!form[`${key}Enabled`]}
                    onValueChange={(v) => setForm((f) => ({ ...f, [`${key}Enabled`]: v }))}
                    trackColor={{ false: theme.surfaceMuted, true: theme.accentSolid }}
                    thumbColor="#FFFFFF"
                  />
                </View>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>{hint}</Text>
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>{label} rate (%)</Text>
                <AppInput
                  keyboardType="decimal-pad"
                  value={String(form[`${key}Rate`] ?? '')}
                  onChangeText={(v) => setForm((f) => ({ ...f, [`${key}Rate`]: v }))}
                />
              </View>
            ))}

            <View style={{ gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16.5, color: theme.content, flex: 1 }}>
                  Show Prices for Customer to View
                </Text>
                <Switch
                  value={form.showPricesInCustomerApp !== false}
                  onValueChange={(v) => setForm((f) => ({ ...f, showPricesInCustomerApp: v }))}
                  trackColor={{ false: theme.surfaceMuted, true: theme.mint }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 13, lineHeight: 18, color: theme.contentMuted }}>
                When off, the customer QR view shows ordered items and quantities without prices or totals. Staff billing still shows amounts.
              </Text>
            </View>

            <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
              Tax is added after the waiter’s bill discount. Grand total rounds to the nearest rupee. Enter the rates applicable to your business; both taxes start disabled.
            </Text>

            <PrimaryButton title={busy ? 'Saving…' : 'Save settings'} disabled={busy || invalid} loading={busy} onPress={save} />

            {message ? (
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.mint }}>{message}</Text>
            ) : null}
          </GlassCard>
        ) : null}
      </AppScrollView>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
