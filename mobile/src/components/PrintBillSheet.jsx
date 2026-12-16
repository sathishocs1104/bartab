import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import QRCode from 'react-native-qrcode-svg';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { staffApi } from '../lib/api';
import { printBillToSelectedPrinters } from '../lib/escPos';
import { rupees } from '../lib/format';
import { useStaff } from '../context/StaffContext';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { GhostButton, PrimaryButton, SelectSheet, Sheet } from './ui';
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
  const [format, setFormat] = useState('80');
  const [busy, setBusy] = useState(false);

  const [printers, setPrinters] = useState([]);
  const [printersLoading, setPrintersLoading] = useState(false);
  const [printersErr, setPrintersErr] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [wifiBusy, setWifiBusy] = useState(false);
  const [printResults, setPrintResults] = useState(null);
  const [confirmUncertain, setConfirmUncertain] = useState(false);
  const printingRef = useRef(false);

  const fetchPrinters = useCallback(async () => {
    setPrintersLoading(true);
    setPrintersErr('');
    try {
      const res = await staffApi.get('/printers?activeOnly=true');
      const active = (Array.isArray(res?.printers) ? res.printers : []).filter((p) => p && p.isActive !== false);
      setPrinters(active);
      setSelectedIds((prev) => {
        if (active.length === 1) return [active[0].id];
        const validSet = new Set(active.map((p) => p.id));
        return prev.filter((id) => validSet.has(id));
      });
    } catch (e) {
      setPrintersErr(e.message || 'Could not load printers.');
      setPrinters([]);
      setSelectedIds([]);
    } finally {
      setPrintersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !sessionId) return;
    setBill(null);
    setErr('');
    setPrintResults(null);
    setConfirmUncertain(false);
    printingRef.current = false;

    fetchPrinters();

    staffApi
      .get(`/staff/sessions/${sessionId}/bill`)
      .then((res) => {
        setBill(res);
        if (res?.printerWidth === 58 || res?.printerWidth === 80) {
          setFormat(String(res.printerWidth));
        }
      })
      .catch((e) => setErr(e.message));
  }, [open, sessionId, fetchPrinters]);

  const selectedSet = new Set(selectedIds);
  const allSelected = printers.length > 0 && selectedIds.length === printers.length;
  const someSelected = selectedIds.length > 0 && selectedIds.length < printers.length;

  const togglePrinter = (id) => {
    if (wifiBusy) return;
    setPrintResults(null);
    setConfirmUncertain(false);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (wifiBusy || !printers.length) return;
    setPrintResults(null);
    setConfirmUncertain(false);
    setSelectedIds(allSelected ? [] : printers.map((p) => p.id));
  };

  const runPrintJobs = async (targetPrinters) => {
    if (!bill || !targetPrinters.length || printingRef.current) return;
    printingRef.current = true;
    setWifiBusy(true);
    setErr('');
    try {
      const results = await printBillToSelectedPrinters({
        printers: targetPrinters,
        bill,
        barName: site?.name,
        sessionId,
        staffApi,
      });
      setPrintResults((prev) => {
        if (!prev) return results;
        const byId = new Map(results.map((r) => [r.printerId, r]));
        return prev.map((item) => byId.get(item.printerId) || item);
      });
    } catch (e) {
      setErr(e.message || 'Printing failed.');
    } finally {
      printingRef.current = false;
      setWifiBusy(false);
    }
  };

  const handleWifiPrint = () => {
    const targets = printers.filter((p) => selectedSet.has(p.id));
    if (!targets.length) return;
    setPrintResults(null);
    setConfirmUncertain(false);
    runPrintJobs(targets);
  };

  const failedOnly = (printResults || []).filter((r) => !r.ok && r.status === 'failed');
  const uncertainOnly = (printResults || []).filter((r) => !r.ok && r.status === 'uncertain');

  const handleRetryFailed = () => {
    const retryIds = new Set(failedOnly.map((r) => r.printerId));
    const targets = printers.filter((p) => retryIds.has(p.id));
    if (!targets.length) return;
    runPrintJobs(targets);
  };

  const handleRetryUncertain = () => {
    if (!confirmUncertain) {
      setConfirmUncertain(true);
      return;
    }
    const retryIds = new Set(uncertainOnly.map((r) => r.printerId));
    const targets = printers.filter((p) => retryIds.has(p.id));
    setConfirmUncertain(false);
    if (!targets.length) return;
    runPrintJobs(targets);
  };

  const printButtonTitle = wifiBusy
    ? 'Printing...'
    : selectedIds.length === 0
      ? 'Select a Printer'
      : selectedIds.length === 1
        ? 'Print Bill'
        : `Print Bill (${selectedIds.length} Printers)`;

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

        <View
          style={{
            borderRadius: 14,
            borderWidth: 1,
            borderColor: theme.line,
            backgroundColor: '#FFFFFF',
            padding: 12,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="print-outline" size={16} color="#6D28D9" />
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: '#0F172A' }}>
                Select Printers
              </Text>
              {printers.length > 0 ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: '#6D28D9' }}>
                  ({selectedIds.length}/{printers.length})
                </Text>
              ) : null}
            </View>
            <Pressable
              unstable_pressDelay={0}
              onPress={fetchPrinters}
              disabled={printersLoading || wifiBusy}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4 }}
            >
              <Ionicons name="refresh-outline" size={14} color="#6D28D9" />
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: '#6D28D9' }}>Refresh</Text>
            </Pressable>
          </View>

          {printersLoading ? (
            <View style={{ paddingVertical: 14, alignItems: 'center', gap: 6 }}>
              <ActivityIndicator size="small" color="#6D28D9" />
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: '#64748B' }}>Loading printers…</Text>
            </View>
          ) : printersErr ? (
            <View style={{ gap: 8, paddingVertical: 6 }}>
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.rose }}>{printersErr}</Text>
              <GhostButton small title="Refresh" icon="refresh-outline" onPress={fetchPrinters} />
            </View>
          ) : printers.length === 0 ? (
            <View style={{ gap: 8, paddingVertical: 8, alignItems: 'center' }}>
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: '#475569', textAlign: 'center', lineHeight: 19 }}>
                No printers configured.{'\n'}Please contact your administrator to add a printer.
              </Text>
              <GhostButton small title="Refresh" icon="refresh-outline" onPress={fetchPrinters} />
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <Pressable
                unstable_pressDelay={0}
                onPress={toggleSelectAll}
                disabled={wifiBusy}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 6,
                  paddingHorizontal: 8,
                  borderRadius: 10,
                  backgroundColor: '#F8FAFC',
                }}
              >
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: '#334155' }}>Select All</Text>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    borderWidth: 1.5,
                    borderColor: allSelected || someSelected ? '#6D28D9' : '#CBD5E1',
                    backgroundColor: allSelected || someSelected ? '#6D28D9' : '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {allSelected ? (
                    <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                  ) : someSelected ? (
                    <Ionicons name="remove" size={15} color="#FFFFFF" />
                  ) : null}
                </View>
              </Pressable>

              <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled contentContainerStyle={{ gap: 8 }}>
                {printers.map((p) => {
                  const selected = selectedSet.has(p.id);
                  return (
                    <Pressable
                      key={p.id}
                      unstable_pressDelay={0}
                      onPress={() => togglePrinter(p.id)}
                      disabled={wifiBusy}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        borderRadius: 12,
                        borderWidth: 1.5,
                        borderColor: selected ? '#7C3AED' : '#E2E8F0',
                        backgroundColor: selected ? '#F3EEFF' : '#FFFFFF',
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        minHeight: 54,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <View
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 10,
                            backgroundColor: selected ? '#EDE9FE' : '#F1F5F9',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="print-outline" size={18} color={selected ? '#6D28D9' : '#64748B'} />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: '#0F172A' }} numberOfLines={1}>
                            {p.name}
                          </Text>
                          <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: '#64748B' }}>
                            {p.ipAddress}:{p.port}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View
                          style={{
                            borderRadius: 8,
                            backgroundColor: selected ? '#DDD6FE' : '#F1F5F9',
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                          }}
                        >
                          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, color: selected ? '#5B21B6' : '#475569' }}>
                            {p.paperWidth}mm
                          </Text>
                        </View>
                        <View
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: 6,
                            borderWidth: 1.5,
                            borderColor: selected ? '#6D28D9' : '#CBD5E1',
                            backgroundColor: selected ? '#6D28D9' : '#FFFFFF',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {selected ? <Ionicons name="checkmark" size={15} color="#FFFFFF" /> : null}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}
        </View>

        {printResults ? (
          <View
            style={{
              borderRadius: 14,
              borderWidth: 1,
              borderColor: '#E2E8F0',
              backgroundColor: '#F8FAFC',
              padding: 12,
              gap: 8,
            }}
          >
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: '#0F172A' }}>
              {printResults.filter((r) => r.ok).length} of {printResults.length} print jobs sent.
            </Text>
            <View style={{ gap: 4 }}>
              {printResults.map((r) => (
                <View key={r.printerId} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: '#1E293B', flex: 1 }}>
                    {r.name}
                  </Text>
                  <Text
                    style={{
                      fontFamily: FONTS.sansSemi,
                      fontSize: 12,
                      color: r.ok ? '#047857' : r.status === 'uncertain' ? '#B45309' : theme.rose,
                    }}
                  >
                    {r.ok ? 'Sent' : r.status === 'uncertain' ? 'Timed out (uncertain)' : 'Connection failed'}
                  </Text>
                </View>
              ))}
            </View>
            {uncertainOnly.length > 0 ? (
              <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: '#B45309', lineHeight: 16 }}>
                Timed-out printers may have already printed. Check the printer before tapping reprint to avoid duplicate bills.
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
              {failedOnly.length > 0 ? (
                <PrimaryButton
                  small
                  title={wifiBusy ? 'Retrying…' : 'Retry Failed Printers'}
                  disabled={wifiBusy}
                  loading={wifiBusy}
                  onPress={handleRetryFailed}
                />
              ) : null}
              {uncertainOnly.length > 0 ? (
                <GhostButton
                  small
                  title={confirmUncertain ? 'Confirm Reprint Timed-out' : 'Reprint Timed-out'}
                  disabled={wifiBusy}
                  onPress={handleRetryUncertain}
                />
              ) : null}
              <GhostButton
                small
                title="Done"
                onPress={() => {
                  setPrintResults(null);
                  setConfirmUncertain(false);
                  onClose();
                }}
              />
            </View>
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <PrimaryButton
            title={printButtonTitle}
            icon="print-outline"
            disabled={!bill || busy || wifiBusy || selectedIds.length === 0}
            loading={wifiBusy}
            onPress={handleWifiPrint}
          />
          <View style={{ flexDirection: 'row', gap: 6 }}>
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
      </View>
    </Sheet>
  );
}
