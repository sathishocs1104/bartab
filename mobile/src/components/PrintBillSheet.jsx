import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { staffApi } from '../lib/api';
import { rupees } from '../lib/format';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { GhostButton, PrimaryButton, SelectSheet, Sheet } from './ui';
import BillCharges from './BillCharges';

const FORMATS = [
  { value: '80', label: '80 mm thermal receipt', width: '72mm', fontSize: '12px' },
  { value: '58', label: '58 mm thermal receipt', width: '48mm', fontSize: '10.5px' },
  { value: 'a4', label: 'A4 paper', width: '170mm', fontSize: '14px' },
];

const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: '2-digit' });
const fmtTime = (d) =>
  new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function buildReceiptHtml(bill, formatKey) {
  const fmt = FORMATS.find((f) => f.value === formatKey) || FORMATS[0];
  const s = bill.session;
  const date = s.billingGeneratedAt || s.closedAt || s.createdAt;
  const paid = s.paymentMethod && s.paymentMethod !== 'ESCAPED';
  const dineIn = s.layout?.map((t) => t.name || t.table).join(', ') || s.table;
  const roundNos = (bill.rounds || []).map((r) => r.n).filter(Boolean).join(', ') || '—';
  const lines = bill.receiptLines || (bill.rounds?.length ? bill.rounds.flatMap((r) => r.lines) : bill.lines);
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
      body { font-family: ui-monospace, Menlo, Courier, monospace; color: #000; background: #fff; margin: 12px; }
      .receipt { width: ${fmt.width}; font-size: ${fmt.fontSize}; line-height: 1.35; margin: 0 auto; }
      .rule { border-top: 1px solid #000; margin: 6px 0; }
      .row { display: flex; justify-content: space-between; gap: 6px; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      th { border-bottom: 1px solid #000; padding: 4px 0; text-align: right; }
      td { padding: 6px 0 6px 2px; text-align: right; vertical-align: top; overflow-wrap: anywhere; }
      th:first-child, td:first-child { width: 41%; text-align: left; }
      th:nth-child(2) { width: 12%; white-space: nowrap; }
    </style>
  </head>
  <body>
    <div class="receipt">
      <div style="text-align:center;">
        <div style="font-size:1.35em;font-weight:700;">${esc(bill.business.name)}</div>
        ${bill.business.address ? `<div>${esc(bill.business.address)}</div>` : ''}
        ${bill.business.phone ? `<div>Ph: ${esc(bill.business.phone)}</div>` : ''}
        ${bill.business.gstin ? `<div>GSTIN: ${esc(bill.business.gstin)}</div>` : ''}
      </div>
      <div class="rule"></div>
      <div>Name: ${esc(s.customerName || '')}</div>
      <div class="rule"></div>
      <div class="row"><span>Date: ${esc(fmtDate(date))}</span><b>Dine In: ${esc(dineIn)}</b></div>
      <div>${esc(fmtTime(date))}</div>
      <div>Cashier: ${esc(bill.cashier || bill.waiters.join(', ') || '—')}</div>
      <div>Bill No.: <b>${esc(bill.billNo)}</b></div>
      <div><b>Round No.: ${esc(roundNos)}</b></div>
      <div class="rule"></div>
      <table>
        <thead><tr><th>Item</th><th>Qty.</th><th>Price</th><th>Amount</th></tr></thead>
        <tbody>
          ${lines
            .map(
              (line) =>
                `<tr><td>${esc(line.name)}</td><td>${line.qty}</td><td>${(line.price / 100).toFixed(2)}</td><td>${(line.amount / 100).toFixed(2)}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
      <div class="rule"></div>
      <div class="row"><span>Total Qty: ${bill.itemCount}</span><span>Sub Total <b>${((bill.subtotal ?? bill.total) / 100).toFixed(2)}</b></span></div>
      ${bill.offerDiscount > 0 ? `<div class="row"><span>Offer Discount</span><span>-${(bill.offerDiscount / 100).toFixed(2)}</span></div>` : ''}
      ${bill.discountPercent > 0 ? `<div class="row"><span>Discount</span><span>${bill.discountPercent}% (${(bill.discountAmount / 100).toFixed(2)})</span></div>` : ''}
      ${bill.gstRate > 0 ? `<div class="row"><span>CGST ${bill.gstRate / 2}%</span><span>${(bill.cgst / 100).toFixed(2)}</span></div><div class="row"><span>SGST ${bill.gstRate / 2}%</span><span>${(bill.sgst / 100).toFixed(2)}</span></div>` : ''}
      ${bill.vatRate > 0 ? `<div class="row"><span>VAT ${bill.vatRate}%</span><span>${(bill.vat / 100).toFixed(2)}</span></div>` : ''}
      <div class="rule"></div>
      <div class="row"><span>Round off</span><span>${bill.roundOff >= 0 ? '+' : ''}${((bill.roundOff || 0) / 100).toFixed(2)}</span></div>
      <div class="row" style="font-size:1.25em;font-weight:800;"><span>Grand Total</span><span>₹ ${(bill.total / 100).toFixed(2)}</span></div>
      <div>${esc(statusLine)}</div>
      <div class="rule"></div>
      <div style="text-align:center;">Thank you! Visit again.</div>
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
  const [bill, setBill] = useState(null);
  const [err, setErr] = useState('');
  const [format, setFormat] = useState('80');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !sessionId) return;
    setBill(null);
    setErr('');
    staffApi
      .get(`/staff/sessions/${sessionId}/bill`)
      .then(setBill)
      .catch((e) => setErr(e.message));
  }, [open, sessionId]);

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

  const lines = bill ? bill.receiptLines || (bill.rounds?.length ? bill.rounds.flatMap((r) => r.lines) : bill.lines) : [];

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
              {lines.map((line, i) => (
                <View key={`${line.name}-${i}`} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#1E293B', flex: 1 }}>
                    {line.qty} × {line.name}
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
                  {rupees(bill.subtotal ?? bill.total)}
                </Text>
              </View>
              {bill.offerDiscount > 0 ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#047857' }}>Offer Discount</Text>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: '#047857' }}>-{rupees(bill.offerDiscount)}</Text>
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

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton style={{ flex: 1 }} title="Print" icon="print-outline" disabled={!bill || busy} onPress={handlePrint} />
          <GhostButton style={{ flex: 1 }} title="Share PDF" icon="share-outline" disabled={!bill || busy} onPress={handleSharePdf} />
        </View>
      </View>
    </Sheet>
  );
}
