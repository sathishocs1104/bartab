import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { canDirectWifiPrint, sendDirectWifiTestReceipt } from '../../lib/escPos';
import { useStaff } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import { AppInput, AppScrollView, AppSwitch, AuroraBg, ErrorToast, GhostButton, GlassCard, PageHeader, PrimaryButton } from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

const EMPTY_PRINTER = { name: '', ipAddress: '', port: '9100', paperWidth: 80, isActive: true };

function isValidIpv4(value) {
  const s = String(value || '').trim();
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!match) return false;
  return match.slice(1).every((octet) => {
    const n = Number(octet);
    return n >= 0 && n <= 255 && String(n) === octet;
  });
}

export default function BillingSettingsScreen({ navigation }) {
  const { theme } = useTheme();
  const { site } = useStaff();
  const r = useResponsive();
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const [printers, setPrinters] = useState([]);
  const [printersLoading, setPrintersLoading] = useState(true);
  const [printerMsg, setPrinterMsg] = useState('');
  const [printerErr, setPrinterErr] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(EMPTY_PRINTER);
  const [printerBusy, setPrinterBusy] = useState(false);
  const [testingId, setTestingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    staffApi
      .get('/admin/billing-settings')
      .then(setForm)
      .catch((e) => setErr(e.message));
    staffApi
      .get('/printers')
      .then((res) => setPrinters(res?.printers || []))
      .catch((e) => setPrinterErr(e.message))
      .finally(() => setPrintersLoading(false));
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

  const draftName = draft.name.trim();
  const draftIp = draft.ipAddress.trim();
  const draftPortNum = Number(draft.port);
  const draftIpValid = draftIp !== '' && isValidIpv4(draftIp);
  const draftPortValid = Number.isInteger(draftPortNum) && draftPortNum >= 1 && draftPortNum <= 65535;
  const draftDuplicate = printers.some(
    (p) => p.id !== editingId && p.ipAddress === draftIp && Number(p.port) === draftPortNum
  );
  const draftValid = !!draftName && draftIpValid && draftPortValid && !draftDuplicate;

  const savePrinter = async () => {
    if (!draftValid || printerBusy) return;
    setPrinterBusy(true);
    setPrinterErr('');
    setPrinterMsg('');
    const payload = {
      name: draftName,
      ipAddress: draftIp,
      port: draftPortNum,
      paperWidth: Number(draft.paperWidth) === 58 ? 58 : 80,
      isActive: !!draft.isActive,
    };
    try {
      if (editingId === 'new') {
        const res = await staffApi.post('/printers', payload);
        setPrinters((prev) => [...prev, res.printer]);
        setPrinterMsg(`✓ Added "${res.printer.name}".`);
      } else {
        const res = await staffApi.put(`/printers/${editingId}`, payload);
        setPrinters((prev) => prev.map((p) => (p.id === editingId ? res.printer : p)));
        setPrinterMsg(`✓ Updated "${res.printer.name}".`);
      }
      setEditingId(null);
      setDraft(EMPTY_PRINTER);
    } catch (e) {
      setPrinterErr(e.message);
    }
    setPrinterBusy(false);
  };

  const toggleActive = async (p) => {
    if (printerBusy) return;
    setPrinterErr('');
    setPrinterMsg('');
    try {
      const res = await staffApi.put(`/printers/${p.id}`, { isActive: !p.isActive });
      setPrinters((prev) => prev.map((item) => (item.id === p.id ? res.printer : item)));
    } catch (e) {
      setPrinterErr(e.message);
    }
  };

  const deletePrinter = async (p) => {
    if (printerBusy) return;
    setPrinterBusy(true);
    setPrinterErr('');
    setPrinterMsg('');
    try {
      await staffApi.del(`/printers/${p.id}`);
      setPrinters((prev) => prev.filter((item) => item.id !== p.id));
      setConfirmDeleteId(null);
      setPrinterMsg(`✓ Deleted "${p.name}".`);
    } catch (e) {
      setPrinterErr(e.message);
    }
    setPrinterBusy(false);
  };

  const testPrint = async (p) => {
    if (testingId) return;
    setTestingId(p.id);
    setPrinterErr('');
    setPrinterMsg('');
    try {
      if (canDirectWifiPrint()) {
        await sendDirectWifiTestReceipt(p.ipAddress, p.port, p.paperWidth, site?.name);
        setPrinterMsg(`✓ Test print sent directly to ${p.name} (${p.ipAddress}:${p.port}, ${p.paperWidth}mm).`);
      } else {
        await staffApi.post(`/printers/${p.id}/test`, {});
        setPrinterMsg(`✓ Test print sent to ${p.name} (${p.ipAddress}:${p.port}, ${p.paperWidth}mm).`);
      }
    } catch (e) {
      setPrinterErr(`${p.name}: ${e.message}`);
    }
    setTestingId(null);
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

            <View style={{ gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: theme.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15.5, color: theme.content }}>
                  WiFi Thermal Printers (ESC/POS)
                </Text>
                <GhostButton
                  small
                  title="+ Add Printer"
                  onPress={() => {
                    setEditingId('new');
                    setDraft(EMPTY_PRINTER);
                    setPrinterErr('');
                    setPrinterMsg('');
                  }}
                />
              </View>

              {printerErr ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.rose }}>{printerErr}</Text>
              ) : null}
              {printerMsg ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.mint }}>{printerMsg}</Text>
              ) : null}

              {editingId !== null ? (
                <View style={{ gap: 8, borderRadius: 12, borderWidth: 1, borderColor: theme.accentSolid, backgroundColor: theme.accentBg, padding: 10 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.accent }}>
                    {editingId === 'new' ? 'Add Thermal Printer' : 'Edit Thermal Printer'}
                  </Text>
                  <AppInput
                    placeholder="Printer Name (e.g. Kitchen Printer)"
                    value={draft.name}
                    onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))}
                    style={{ minHeight: 38, paddingVertical: 6, borderRadius: 10, fontSize: 13.5 }}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <AppInput
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="192.168.1.204"
                      value={draft.ipAddress}
                      onChangeText={(v) => setDraft((d) => ({ ...d, ipAddress: v }))}
                      style={{ flex: 2, minHeight: 38, paddingVertical: 6, borderRadius: 10, fontSize: 13.5 }}
                    />
                    <AppInput
                      keyboardType="number-pad"
                      placeholder="9100"
                      value={draft.port}
                      onChangeText={(v) => setDraft((d) => ({ ...d, port: v.replace(/\D/g, '') }))}
                      style={{ flex: 1, minHeight: 38, paddingVertical: 6, borderRadius: 10, fontSize: 13.5 }}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {[80, 58].map((w) => {
                        const active = Number(draft.paperWidth) === w;
                        return (
                          <Pressable
                            key={w}
                            onPress={() => setDraft((d) => ({ ...d, paperWidth: w }))}
                            style={{
                              borderRadius: 8,
                              borderWidth: 1,
                              borderColor: active ? theme.accentSolid : theme.line,
                              backgroundColor: active ? theme.surface : 'transparent',
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                            }}
                          >
                            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: active ? theme.accent : theme.contentMuted }}>
                              {w}mm
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.content }}>Active</Text>
                      <AppSwitch value={!!draft.isActive} onValueChange={(v) => setDraft((d) => ({ ...d, isActive: v }))} />
                    </View>
                  </View>
                  {draftIp !== '' && !draftIpValid ? (
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.rose }}>Enter a valid IPv4 address.</Text>
                  ) : null}
                  {!draftPortValid ? (
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.rose }}>Port must be 1–65535.</Text>
                  ) : null}
                  {draftIpValid && draftPortValid && draftDuplicate ? (
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.rose }}>Duplicate IP and port.</Text>
                  ) : null}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <PrimaryButton
                      small
                      title={printerBusy ? 'Saving…' : 'Save Printer'}
                      disabled={!draftValid || printerBusy}
                      loading={printerBusy}
                      onPress={savePrinter}
                      style={{ flex: 1 }}
                    />
                    <GhostButton small title="Cancel" onPress={() => setEditingId(null)} />
                  </View>
                </View>
              ) : null}

              {printersLoading ? (
                <ActivityIndicator size="small" color={theme.accent} />
              ) : printers.length === 0 ? (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                  No printers configured yet. Tap + Add Printer to add one.
                </Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {printers.map((p) => (
                    <View
                      key={p.id}
                      style={{
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: theme.line,
                        backgroundColor: theme.surfaceSoft,
                        padding: 10,
                        gap: 6,
                        opacity: p.isActive ? 1 : 0.65,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>{p.name}</Text>
                          <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
                            {p.ipAddress}:{p.port} · {p.paperWidth}mm
                          </Text>
                        </View>
                        <AppSwitch value={!!p.isActive} onValueChange={() => toggleActive(p)} />
                      </View>
                      {confirmDeleteId === p.id ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.rose, flex: 1 }}>Delete this printer?</Text>
                          <GhostButton small title="Yes" onPress={() => deletePrinter(p)} />
                          <GhostButton small title="No" onPress={() => setConfirmDeleteId(null)} />
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <GhostButton
                            small
                            title={testingId === p.id ? 'Sending…' : 'Test'}
                            disabled={!!testingId || !p.isActive}
                            onPress={() => testPrint(p)}
                            style={{ flex: 1 }}
                          />
                          <GhostButton
                            small
                            title="Edit"
                            onPress={() => {
                              setEditingId(p.id);
                              setDraft({
                                name: p.name,
                                ipAddress: p.ipAddress,
                                port: String(p.port ?? 9100),
                                paperWidth: Number(p.paperWidth) === 58 ? 58 : 80,
                                isActive: p.isActive !== false,
                              });
                            }}
                            style={{ flex: 1 }}
                          />
                          <GhostButton small title="Delete" onPress={() => setConfirmDeleteId(p.id)} style={{ flex: 1 }} />
                        </View>
                      )}
                    </View>
                  ))}
                </View>
              )}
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
