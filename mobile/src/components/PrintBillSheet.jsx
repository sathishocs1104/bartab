import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import QRCode from 'react-native-qrcode-svg';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { staffApi } from '../lib/api';
import {
  canDirectWifiPrint,
  getSavedPrinters,
  removeWifiPrinter,
  saveWifiPrinter,
  sendDirectWifiReceipt,
} from '../lib/escPos';
import { rupees } from '../lib/format';
import { useStaff } from '../context/StaffContext';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { AppInput, GhostButton, PrimaryButton, SelectSheet, Sheet } from './ui';
import BillCharges from './BillCharges';

const FORMATS = [
  { value: '80', label: '80 mm thermal receipt', width: '72mm', fontSize: '12px' },
  { value: '58', label: '58 mm thermal receipt', width: '48mm', fontSize: '10.5px' },
  { value: 'a4', label: 'A4 paper', width: '170mm', fontSize: '14px' },
];

const fmtDateFull = (d) =>
  new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtTime12 = (d) =>
  new Date(d).toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase();

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function buildReceiptDisplay(bill) {
  const rawLines = bill.receiptLines || (bill.rounds?.length ? bill.rounds.flatMap((r) => r.lines) : bill.lines) || [];
  let bogoFreeValue = 0;
  const displayLines = rawLines.flatMap((line) => {
    const isBogo = line.offer?.kind === 'BOGO' && line.price > 0 && (line.discount || 0) > 0;
    const freeQty = isBogo ? Math.min(line.qty, Math.floor(line.discount / line.price)) : 0;
    if (freeQty <= 0) {
      return [
        {
          label: `${line.name}${line.offer?.kind !== 'BOGO' && line.offer?.label ? ` (${line.offer.label})` : ''}`,
          qty: line.qty,
          price: line.price,
          amount: line.amount,
        },
      ];
    }
    const freeAmount = freeQty * line.price;
    bogoFreeValue += freeAmount;
    const paidQty = line.qty - freeQty;
    const rows = [];
    if (paidQty > 0) {
      rows.push({ label: line.name, qty: paidQty, price: line.price, amount: line.amount - (line.discount - freeAmount) });
    }
    rows.push({
      label: `${line.name} (${line.offer.label || 'BUY X GET Y'})`,
      qty: freeQty,
      price: 0,
      amount: 0,
    });
    return rows;
  });
  return {
    displayLines,
    displayQty: displayLines.reduce((sum, l) => sum + l.qty, 0),
    displaySubtotal: Math.max(0, (bill.subtotal ?? bill.total) - bogoFreeValue),
    remainingOfferDiscount: Math.max(0, (bill.offerDiscount || 0) - bogoFreeValue),
  };
}

function buildReceiptHtml(bill, formatKey) {
  const fmt = FORMATS.find((f) => f.value === formatKey) || FORMATS[0];
  const is58 = formatKey === '58';
  const s = bill.session;
  const date = s.billingGeneratedAt || s.closedAt || s.createdAt;
  const paid = s.paymentMethod && s.paymentMethod !== 'ESCAPED';
  const dineIn = s.layout?.map((t) => t.name || t.table).join(', ') || s.table;
  const roundNos = (bill.rounds || []).map((r) => r.n).filter(Boolean).join(', ') || '—';
  const { displayLines, displayQty, displaySubtotal, remainingOfferDiscount } = buildReceiptDisplay(bill);
  const statusLine = paid
    ? `Paid via ${s.paymentMethod.replaceAll('_', ' ')}`
    : s.paymentMethod === 'ESCAPED'
      ? 'UNPAID'
      : s.status === 'OPEN'
        ? 'PROVISIONAL'
        : 'TO PAY';

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      @page { margin: ${is58 ? '2mm' : '3mm'}; }
      body { font-family: Verdana, Arial, sans-serif; color: #000000; background: #ffffff; margin: 0; padding: 4px; font-variant-numeric: tabular-nums; }
      * { box-sizing: border-box; color: #000000; text-shadow: none; }
      .receipt { width: ${fmt.width}; font-size: ${is58 ? '11px' : '14px'}; line-height: 1.2; letter-spacing: normal; font-weight: 500; margin: 0 auto; }
      .rule { border-top: 1.5px solid #000000; margin: 5px 0; }
      .row { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; margin-bottom: 2px; }
      .shop-name { font-size: ${is58 ? '18px' : '24px'}; font-weight: 900; letter-spacing: 0.5px; text-align: center; line-height: 1.15; }
      .date-time { font-size: ${is58 ? '10.5px' : '13px'}; font-weight: 500; text-align: center; margin-top: 3px; }
      .shop-meta { font-size: ${is58 ? '10px' : '12px'}; font-weight: 500; text-align: center; }
      .customer { font-size: ${is58 ? '12px' : '15px'}; font-weight: 500; }
      .meta { font-size: ${is58 ? '11px' : '14px'}; font-weight: 500; }
      .dine-in { font-size: ${is58 ? '12px' : '15px'}; font-weight: 700; }
      .round { font-size: ${is58 ? '12px' : '15px'}; font-weight: 700; }
      .summary { font-size: ${is58 ? '11px' : '14px'}; font-weight: 500; }
      .round-off { font-size: ${is58 ? '10px' : '12px'}; font-weight: 500; }
      .grand-total { font-size: ${is58 ? '14.5px' : '18px'}; font-weight: 800; margin-top: 2px; }
      .payment { font-size: ${is58 ? '10px' : '12px'}; font-weight: 500; text-align: center; margin-top: 2px; }
      .thankyou { font-size: ${is58 ? '11px' : '13px'}; font-weight: 700; text-align: center; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      th { border-bottom: 1.5px solid #000000; padding: 3px 0; font-size: ${is58 ? '10.5px' : '14px'}; font-weight: 600; text-align: right; }
      td { padding: 3.5px 0 3.5px 2px; font-size: ${is58 ? '10.5px' : '14px'}; font-weight: 500; text-align: right; vertical-align: top; overflow-wrap: anywhere; line-height: 1.2; }
      th:nth-child(1), td:nth-child(1) { width: 44%; text-align: left; padding-right: 4px; padding-left: 0; }
      th:nth-child(2), td:nth-child(2) { width: 10%; text-align: center; white-space: nowrap; }
      th:nth-child(3), td:nth-child(3) { width: 22%; text-align: right; white-space: nowrap; }
      th:nth-child(4), td:nth-child(4) { width: 24%; text-align: right; white-space: nowrap; }
    </style>
  </head>
  <body>
    <div class="receipt">
      <div>
        <div class="shop-name">${esc(bill.business.name)}</div>
        <div class="date-time">${esc(fmtDateFull(date))} | ${esc(fmtTime12(date))}</div>
        ${bill.business.address ? `<div class="shop-meta">${esc(bill.business.address)}</div>` : ''}
        ${bill.business.phone ? `<div class="shop-meta">Ph: ${esc(bill.business.phone)}</div>` : ''}
        ${bill.business.gstin ? `<div class="shop-meta">GSTIN: ${esc(bill.business.gstin)}</div>` : ''}
      </div>
      <div class="rule"></div>
      <div class="row"><span class="customer">Name: ${esc(s.customerName || '—')}</span><span class="dine-in">Dine In: ${esc(dineIn)}</span></div>
      <div class="row"><span class="meta">Cashier: ${esc(bill.cashier || bill.waiters.join(', ') || '—')}</span><span class="round">Round No: ${esc(roundNos)}</span></div>
      <div class="meta">Bill No: ${esc(bill.billNo)}</div>
      <div class="rule"></div>
      <table>
        <thead><tr><th>Item</th><th>Qty.</th><th>Price</th><th>Amount</th></tr></thead>
        <tbody>
          ${displayLines
            .map(
              (line) =>
                `<tr><td>${esc(line.label)}</td><td>${line.qty}</td><td>${(line.price / 100).toFixed(2)}</td><td>${(line.amount / 100).toFixed(2)}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
      <div class="rule"></div>
      <div class="row summary"><span>Total Qty: ${displayQty}</span><span>Sub Total ${(displaySubtotal / 100).toFixed(2)}</span></div>
      ${remainingOfferDiscount > 0 ? `<div class="row summary"><span>Offer Discount</span><span>-${(remainingOfferDiscount / 100).toFixed(2)}</span></div>` : ''}
      ${bill.discountPercent > 0 ? `<div class="row summary"><span>Discount ${bill.discountPercent}%</span><span>(${(bill.discountAmount / 100).toFixed(2)})</span></div>` : ''}
      ${bill.gstRate > 0 ? `<div class="row summary"><span>CGST ${bill.gstRate / 2}%</span><span>${(bill.cgst / 100).toFixed(2)}</span></div><div class="row summary"><span>SGST ${bill.gstRate / 2}%</span><span>${(bill.sgst / 100).toFixed(2)}</span></div>` : ''}
      ${bill.vatRate > 0 ? `<div class="row summary"><span>VAT ${bill.vatRate}%</span><span>${(bill.vat / 100).toFixed(2)}</span></div>` : ''}
      <div class="rule"></div>
      <div class="row round-off"><span>Round off</span><span>${bill.roundOff >= 0 ? '+' : ''}${((bill.roundOff || 0) / 100).toFixed(2)}</span></div>
      <div class="row grand-total"><span>Grand Total</span><span>₹ ${(bill.total / 100).toFixed(2)}</span></div>
      <div class="payment">${esc(statusLine)}</div>
      <div class="rule"></div>
      <div class="thankyou">Thank you! Visit again.</div>
    </div>
  </body>
</html>`;
}

export function UpiQr({ uri, size = 200 }) {
  return (
    <View
      style={{
        alignSelf: 'center',
        backgroundColor: '#FFFFFF',
        padding: 14,
        borderRadius: 20,
      }}
    >
      <QRCode value={uri} size={size} />
    </View>
  );
}

export default function PrintBillSheet({ sessionId, open, onClose, title = 'Print bill', note }) {
  const { theme } = useTheme();
  const { site } = useStaff();
  const [bill, setBill] = useState(null);
  const [err, setErr] = useState('');
  const [wifiMsg, setWifiMsg] = useState('');
  const [wifiBusy, setWifiBusy] = useState(false);
  const [format, setFormat] = useState('80');
  const [busy, setBusy] = useState(false);
  const [printers, setPrinters] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [addingPrinter, setAddingPrinter] = useState(false);
  const [newIp, setNewIp] = useState('');
  const [newPort, setNewPort] = useState('9100');

  useEffect(() => {
    if (!open || !sessionId) return;
    setBill(null);
    setErr('');
    setWifiMsg('');
    setAddingPrinter(false);

    (async () => {
      let saved = await getSavedPrinters();
      if (!saved.length) {
        const settings = await staffApi.get('/admin/billing-settings').catch(() => null);
        if (settings?.printerIp) {
          saved = await saveWifiPrinter({
            ip: settings.printerIp,
            port: settings.printerPort || 9100,
            width: settings.printerWidth || 80,
          });
        }
      }
      setPrinters(saved);
      setSelectedIdx(0);
    })();

    staffApi
      .get(`/staff/sessions/${sessionId}/bill`)
      .then((res) => {
        setBill(res);
        if (res?.printerWidth === 58 || res?.printerWidth === 80) {
          setFormat(String(res.printerWidth));
        }
      })
      .catch((e) => setErr(e.message));
  }, [open, sessionId]);

  const activePrinter = printers[selectedIdx] || printers[0] || null;

  const handleWifiPrint = async () => {
    if (!bill || wifiBusy) return;
    const width = format === '58' ? 58 : 80;
    if (canDirectWifiPrint() && !activePrinter) {
      setAddingPrinter(true);
      return;
    }
    setWifiBusy(true);
    setErr('');
    setWifiMsg('');
    try {
      if (canDirectWifiPrint() && activePrinter) {
        await sendDirectWifiReceipt(activePrinter.ip, activePrinter.port, bill, width, site?.name);
        setWifiMsg(`✓ Printed to ${activePrinter.ip}:${activePrinter.port} (${width}mm)`);
      } else {
        await staffApi.post(`/staff/sessions/${sessionId}/print`, { width });
        setWifiMsg('✓ Sent to WiFi printer');
      }
    } catch (e) {
      setErr(e.message);
    }
    setWifiBusy(false);
  };

  const handleSaveAndPrint = async () => {
    const ip = newIp.trim();
    const port = Number(newPort) || 9100;
    if (!/^(\d{1,3}\.){3}\d{1,3}$|^[a-zA-Z0-9.-]+$/.test(ip)) {
      setErr('Enter a valid printer IP (e.g. 192.168.1.204).');
      return;
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      setErr('Port must be between 1 and 65535.');
      return;
    }
    const width = format === '58' ? 58 : 80;
    const next = await saveWifiPrinter({ ip, port, width });
    setPrinters(next);
    setSelectedIdx(0);
    setAddingPrinter(false);
    setNewIp('');
    if (!bill) return;
    setWifiBusy(true);
    setErr('');
    setWifiMsg('');
    try {
      await sendDirectWifiReceipt(ip, port, bill, width, site?.name);
      setWifiMsg(`✓ Printed to ${ip}:${port} (${width}mm)`);
    } catch (e) {
      setErr(e.message);
    }
    setWifiBusy(false);
  };

  const handlePrint = async () => {
    if (!bill) return;
    setBusy(true);
    try {
      await Print.printAsync({ html: buildReceiptHtml(bill, format) });
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const handleSharePdf = async () => {
    if (!bill) return;
    setBusy(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: buildReceiptHtml(bill, format) });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Bill ${bill.billNo}` });
      }
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const preview = bill ? buildReceiptDisplay(bill) : { displayLines: [], displaySubtotal: 0, remainingOfferDiscount: 0 };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <View style={{ gap: 12 }}>
        {note ? (
          <View style={{ borderRadius: 14, backgroundColor: theme.mintBg, padding: 12 }}>
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.mint }}>{note}</Text>
          </View>
        ) : null}
        {err ? (
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose }}>{err}</Text>
        ) : null}
        {wifiMsg ? (
          <View style={{ borderRadius: 12, backgroundColor: theme.mintBg, padding: 10 }}>
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.mint }}>{wifiMsg}</Text>
          </View>
        ) : null}

        <SelectSheet
          label="Paper / printer type"
          value={format}
          options={FORMATS.map((f) => ({ value: f.value, label: f.label }))}
          onChange={setFormat}
        />

        <View style={{ borderRadius: 16, backgroundColor: '#FFFFFF', padding: 14, borderWidth: 1, borderColor: '#E2E8F0' }}>
          {!bill ? (
            <ActivityIndicator color="#6D28D9" style={{ paddingVertical: 24 }} />
          ) : (
            <View style={{ gap: 5 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: '#000', textAlign: 'center' }}>
                {bill.business.name}
              </Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#334155', textAlign: 'center' }}>
                Bill #{bill.billNo} · Dine In: {bill.session.layout?.map((t) => t.name || t.table).join(', ') || bill.session.table}
              </Text>
              <View style={{ borderTopWidth: 1, borderColor: '#0F172A', marginVertical: 4 }} />
              {preview.displayLines.map((line, i) => (
                <View key={`${line.label}-${i}`} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#1E293B', flex: 1 }}>
                    {line.qty} × {line.label}
                  </Text>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: '#0F172A' }}>
                    {rupees(line.amount)}
                  </Text>
                </View>
              ))}
              <View style={{ borderTopWidth: 1, borderColor: '#0F172A', marginVertical: 4 }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#334155' }}>Sub Total</Text>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: '#0F172A' }}>
                  {rupees(preview.displaySubtotal)}
                </Text>
              </View>
              {preview.remainingOfferDiscount > 0 ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#047857' }}>Offer Discount</Text>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: '#047857' }}>-{rupees(preview.remainingOfferDiscount)}</Text>
                </View>
              ) : null}
              {bill.discountPercent > 0 ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#334155' }}>Discount ({bill.discountPercent}%)</Text>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: '#0F172A' }}>-{rupees(bill.discountAmount)}</Text>
                </View>
              ) : null}
              {bill.gstRate > 0 ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#334155' }}>GST ({bill.gstRate}%)</Text>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: '#0F172A' }}>{rupees((bill.cgst || 0) + (bill.sgst || 0))}</Text>
                </View>
              ) : null}
              {bill.vatRate > 0 ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#334155' }}>VAT ({bill.vatRate}%)</Text>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: '#0F172A' }}>{rupees(bill.vat)}</Text>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#334155' }}>Round off</Text>
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: '#0F172A' }}>{rupees(bill.roundOff || 0)}</Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: '#000' }}>Grand Total</Text>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: '#000' }}>{rupees(bill.total)}</Text>
              </View>
            </View>
          )}
        </View>

        {bill ? (
          <View style={{ paddingHorizontal: 4 }}>
            <BillCharges bill={bill} />
          </View>
        ) : null}

        {canDirectWifiPrint() || bill?.printerConfigured ? (
          <View
            style={{
              borderRadius: 14,
              borderWidth: 1,
              borderColor: theme.line,
              backgroundColor: theme.surfaceSoft,
              padding: 10,
              gap: 8,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Ionicons name="wifi-outline" size={16} color={theme.accent} />
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: theme.content }}>
                  WiFi Thermal Printer
                </Text>
              </View>
              <Pressable
                unstable_pressDelay={0}
                onPress={() => setAddingPrinter((v) => !v)}
                style={{ paddingHorizontal: 8, paddingVertical: 3 }}
              >
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: theme.accent }}>
                  {addingPrinter ? 'Cancel' : '+ Add IP'}
                </Text>
              </Pressable>
            </View>

            {printers.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {printers.map((p, idx) => {
                  const selected = idx === selectedIdx;
                  return (
                    <Pressable
                      key={`${p.ip}:${p.port}`}
                      unstable_pressDelay={0}
                      onPress={() => setSelectedIdx(idx)}
                      onLongPress={async () => {
                        const next = await removeWifiPrinter(p.ip, p.port);
                        setPrinters(next);
                        setSelectedIdx(0);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: selected ? theme.accentSolid : theme.line,
                        backgroundColor: selected ? theme.accentBg : theme.inputBg,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                      }}
                    >
                      <Ionicons name={selected ? 'checkmark-circle' : 'print-outline'} size={14} color={selected ? theme.accent : theme.contentMuted} />
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: selected ? theme.accent : theme.content }}>
                        {p.ip}:{p.port}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : !addingPrinter ? (
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
                Tap + Add IP (e.g. 192.168.1.204:9100) to print directly from your phone over WiFi.
              </Text>
            ) : null}

            {addingPrinter ? (
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <AppInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="Printer IP (e.g. 192.168.1.204)"
                    value={newIp}
                    onChangeText={setNewIp}
                    style={{ flex: 2, minHeight: 38, paddingVertical: 6, borderRadius: 10, fontSize: 13.5 }}
                  />
                  <AppInput
                    keyboardType="number-pad"
                    placeholder="9100"
                    value={newPort}
                    onChangeText={(v) => setNewPort(v.replace(/\D/g, ''))}
                    style={{ flex: 1, minHeight: 38, paddingVertical: 6, borderRadius: 10, fontSize: 13.5 }}
                  />
                </View>
                <PrimaryButton
                  small
                  title={wifiBusy ? 'Printing…' : 'Save & WiFi Print'}
                  disabled={!newIp.trim() || wifiBusy}
                  loading={wifiBusy}
                  onPress={handleSaveAndPrint}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 6 }}>
          {canDirectWifiPrint() || bill?.printerConfigured ? (
            <PrimaryButton
              small
              numberOfLines={1}
              style={{ flex: 1.2, paddingHorizontal: 10 }}
              title={wifiBusy ? 'Printing…' : activePrinter ? 'Print' : 'Setup WiFi'}
              icon="wifi-outline"
              disabled={!bill || busy || wifiBusy}
              loading={wifiBusy}
              onPress={handleWifiPrint}
            />
          ) : null}
          <GhostButton
            small
            numberOfLines={1}
            style={{ flex: 1, paddingHorizontal: 10 }}
            title="System"
            icon="print-outline"
            disabled={!bill || busy || wifiBusy}
            onPress={handlePrint}
          />
          <GhostButton
            small
            numberOfLines={1}
            style={{ flex: 1, paddingHorizontal: 10 }}
            title="Share PDF"
            icon="share-outline"
            disabled={!bill || busy || wifiBusy}
            onPress={handleSharePdf}
          />
        </View>
      </View>
    </Sheet>
  );
}
