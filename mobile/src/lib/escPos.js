import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';

const STORAGE_KEY = '@bartab/wifi_printers_v1';
const { WifiPrinter } = NativeModules;

const ESC = 0x1b;
const GS = 0x1d;

function encodeBase64(bytes) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(n >> 18) & 63];
    out += chars[(n >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? chars[n & 63] : '=';
  }
  return out;
}

function pushAscii(buf, str = '') {
  const clean = String(str).replace(/[^\x20-\x7E\n]/g, (ch) => (ch === '₹' ? 'Rs.' : '-'));
  for (let i = 0; i < clean.length; i += 1) {
    buf.push(clean.charCodeAt(i) & 0x7f);
  }
}

function pushLine(buf, str = '', cols = 0) {
  const s = cols > 0 ? String(str).slice(0, cols) : String(str);
  pushAscii(buf, `${s}\n`);
}

function padLeft(str, len) {
  return String(str).slice(0, len).padStart(len, ' ');
}

function padRight(str, len) {
  return String(str).slice(0, len).padEnd(len, ' ');
}

function lr(left, right, cols) {
  const r = String(right).slice(0, Math.max(1, cols - 2));
  const maxL = Math.max(1, cols - r.length - 1);
  return `${padRight(left, maxL)} ${r}`.slice(0, cols);
}

function rightAlignedPair(label, value, cols) {
  const line = `${label} ${value}`.trim();
  return line.length >= cols ? line.slice(0, cols) : line.padStart(cols, ' ');
}

const money = (paise) => (Number(paise || 0) / 100).toFixed(2);
const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: '2-digit' });
const fmtDateFull = (d) =>
  new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtTime = (d) =>
  new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
const fmtTime12 = (d) =>
  new Date(d).toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase();

function wrapWords(text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxWidth) cur += ` ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function buildEscPosTestPage(width = 80, barName = 'Bar Easy') {
  const sampleBill = {
    billNo: 'SAMPLE-001',
    cashier: 'Cashier',
    subtotal: 287600,
    discountPercent: 10,
    discountAmount: 28760,
    gstRate: 18,
    cgst: 11648,
    sgst: 11648,
    vatRate: 14.5,
    vat: 21290,
    roundOff: -26,
    total: 303400,
    business: { name: String(barName || 'Bar Easy').trim() || 'Bar Easy' },
    session: {
      customerName: 'Sample Guest',
      table: 'T1',
      paymentMethod: 'CASH',
      createdAt: Date.now(),
    },
    rounds: [{ n: 1 }],
    receiptLines: [
      { name: 'KF Draught 330ml - Serving', qty: 1, price: 29900, amount: 29900 },
      { name: 'KF Draught 3l - Serving', qty: 1, price: 199900, amount: 199900 },
      { name: 'Chicken 90 - Plate', qty: 1, price: 48900, amount: 48900 },
      { name: 'Soda - Serving', qty: 1, price: 8900, amount: 8900 },
    ],
  };
  return buildEscPosReceipt(sampleBill, width, barName);
}

export function buildEscPosReceipt(bill, width = 80, barName = '') {
  const is58 = Number(width) === 58;
  const cols = is58 ? 30 : 40;
  const pushLeftLine = (buf, str = '') => pushLine(buf, str, cols);
  const rule = '-'.repeat(cols);
  const s = bill.session || {};
  const date = s.billingGeneratedAt || s.closedAt || s.createdAt || Date.now();
  const paid = s.paymentMethod && s.paymentMethod !== 'ESCAPED';
  const dineIn = s.layout?.map((t) => t.name || t.table).join(', ') || s.table || '-';
  const roundNos = (bill.rounds || []).map((r) => r.n).filter(Boolean).join(', ') || '-';
  const headerName = String(bill.business?.name || barName || 'Bar Easy').trim() || 'Bar Easy';
  const cashier = bill.cashier || bill.waiters?.join(', ') || headerName;
  const statusLine = paid
    ? `Paid via ${s.paymentMethod.replaceAll('_', ' ')}`
    : s.paymentMethod === 'ESCAPED'
      ? 'UNPAID'
      : s.status === 'OPEN'
        ? 'PROVISIONAL'
        : 'TO PAY';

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

  const displayQty = displayLines.reduce((sum, l) => sum + l.qty, 0);
  const displaySubtotal = Math.max(0, (bill.subtotal ?? bill.total) - bogoFreeValue);
  const remainingOfferDiscount = Math.max(0, (bill.offerDiscount || 0) - bogoFreeValue);

  const isCompact = cols <= 30;
  const maxPriceLen = Math.max(isCompact ? 6 : 8, ...displayLines.map((l) => money(l.price).length));
  const maxAmtLen = Math.max(isCompact ? 7 : 8, ...displayLines.map((l) => money(l.amount).length));
  const qtyW = isCompact ? 3 : 3;
  const priceW = maxPriceLen;
  const amtW = maxAmtLen;
  const nameW = Math.max(8, cols - qtyW - priceW - amtW - 3);
  const qtyHeader = 'Qty';
  const priceHeader = isCompact ? 'Rate' : 'Price';
  const amtHeader = isCompact ? 'Amt' : 'Amount';

  const buf = [];
  buf.push(ESC, 0x40, ESC, 0x4d, 0x00); // init + Font A
  // Balanced hardware left margin (12 dots) and print area width (360 dots for 58mm, 480 dots for 80mm / 42-col)
  const areaDots = is58 ? 360 : 480;
  buf.push(GS, 0x4c, 12, 0, GS, 0x57, areaDots & 0xff, (areaDots >> 8) & 0xff);
  buf.push(ESC, 0x61, 0x01); // center
  buf.push(ESC, 0x45, 0x01);
  for (const line of wrapWords(headerName, cols)) pushLine(buf, line, cols);
  buf.push(ESC, 0x45, 0x00);
  if (bill.business?.address) {
    for (const line of wrapWords(bill.business.address, cols)) pushLine(buf, line, cols);
  }
  if (bill.business?.phone) pushLine(buf, `Ph: ${bill.business.phone}`, cols);
  if (bill.business?.gstin) pushLine(buf, `GSTIN: ${bill.business.gstin}`, cols);
  buf.push(ESC, 0x61, 0x00); // left with balanced 1-char margin
  pushLeftLine(buf, rule);
  pushLeftLine(buf, `Name: ${s.customerName || '-'}`);
  pushLeftLine(buf, rule);
  pushLeftLine(buf, lr(`Date: ${fmtDate(date)}`, `Dine In: ${dineIn}`, cols));
  pushLeftLine(buf, fmtTime(date));
  const cashierText = `Cashier: ${cashier}`;
  const billNoText = `Bill No.: ${bill.billNo || '-'}`;
  if (cashierText.length + 1 + billNoText.length <= cols) {
    pushLeftLine(buf, lr(cashierText, billNoText, cols));
  } else {
    pushLeftLine(buf, cashierText);
    pushLeftLine(buf, billNoText);
  }
  buf.push(ESC, 0x45, 0x01);
  for (const line of wrapWords(`Round No.: ${roundNos}`, cols)) pushLeftLine(buf, line);
  buf.push(ESC, 0x45, 0x00);
  pushLeftLine(buf, rule);

  buf.push(ESC, 0x45, 0x01);
  pushLeftLine(buf, `${padRight('Item', nameW)} ${padLeft(qtyHeader, qtyW)} ${padLeft(priceHeader, priceW)} ${padLeft(amtHeader, amtW)}`);
  buf.push(ESC, 0x45, 0x00);
  pushLeftLine(buf, rule);

  for (const line of displayLines) {
    const wrapped = wrapWords(line.label, nameW);
    pushLeftLine(
      buf,
      `${padRight(wrapped[0], nameW)} ${padLeft(line.qty, qtyW)} ${padLeft(money(line.price), priceW)} ${padLeft(money(line.amount), amtW)}`
    );
    for (let i = 1; i < wrapped.length; i += 1) {
      pushLeftLine(buf, wrapped[i]);
    }
  }

  pushLeftLine(buf, rule);
  pushLeftLine(buf, `Total Qty: ${displayQty}`);
  pushLeftLine(buf, lr('Sub Total', money(displaySubtotal), cols));
  if (remainingOfferDiscount > 0) {
    pushLeftLine(buf, lr('Offer Discount', `-${money(remainingOfferDiscount)}`, cols));
  }
  if (bill.discountPercent > 0) {
    pushLeftLine(buf, lr(`Discount ${bill.discountPercent}%`, `(${money(bill.discountAmount)})`, cols));
  }
  if (bill.gstRate > 0) {
    const halfGst = bill.gstRate / 2;
    pushLeftLine(buf, lr(`CGST  ${halfGst}%`, money(bill.cgst), cols));
    pushLeftLine(buf, lr(`SGST  ${halfGst}%`, money(bill.sgst), cols));
  }
  if (bill.vatRate > 0) {
    pushLeftLine(buf, lr(`VAT ${bill.vatRate}%`, money(bill.vat), cols));
  }
  pushLeftLine(buf, rule);
  pushLeftLine(buf, lr('Round off', `${(bill.roundOff || 0) >= 0 ? '+' : ''}${money(bill.roundOff || 0)}`, cols));
  buf.push(ESC, 0x45, 0x01);
  pushLeftLine(buf, lr('Grand Total', `Rs.${money(bill.total)}`, cols));
  buf.push(ESC, 0x45, 0x00, ESC, 0x61, 0x01);
  pushLine(buf, statusLine, cols);
  buf.push(ESC, 0x61, 0x00);
  pushLeftLine(buf, rule);
  buf.push(ESC, 0x61, 0x01, ESC, 0x45, 0x01);
  pushLine(buf, 'Thank you! Visit again.', cols);
  buf.push(ESC, 0x45, 0x00);
  buf.push(GS, 0x56, 0x42, 0x00);
  return encodeBase64(buf);
}

export const canDirectWifiPrint = () =>
  typeof WifiPrinter?.sendReceiptRaster === 'function' || typeof WifiPrinter?.sendBase64 === 'function';

export async function sendDirectWifiPrint(ip, port, base64Payload) {
  if (typeof WifiPrinter?.sendBase64 !== 'function') {
    throw new Error('Direct WiFi printing is available on Android devices.');
  }
  return WifiPrinter.sendBase64(String(ip).trim(), Number(port) || 9100, base64Payload);
}

export function buildRasterReceiptPayload(bill, width = 80, barName = '') {
  const s = bill.session || {};
  const date = s.billingGeneratedAt || s.closedAt || s.createdAt || Date.now();
  const paid = s.paymentMethod && s.paymentMethod !== 'ESCAPED';
  const dineIn = s.layout?.map((t) => t.name || t.table).join(', ') || s.table || '-';
  const roundNos = (bill.rounds || []).map((r) => r.n).filter(Boolean).join(', ') || '-';
  const headerName = String(bill.business?.name || barName || 'Bar Easy').trim() || 'Bar Easy';
  const cashier = bill.cashier || bill.waiters?.join(', ') || headerName;
  const statusLine = paid
    ? `Paid via ${s.paymentMethod.replaceAll('_', ' ')}`
    : s.paymentMethod === 'ESCAPED'
      ? 'UNPAID'
      : s.status === 'OPEN'
        ? 'PROVISIONAL'
        : 'TO PAY';

  const rawLines = bill.receiptLines || (bill.rounds?.length ? bill.rounds.flatMap((r) => r.lines) : bill.lines) || [];
  let bogoFreeValue = 0;
  const items = rawLines.flatMap((line) => {
    const isBogo = line.offer?.kind === 'BOGO' && line.price > 0 && (line.discount || 0) > 0;
    const freeQty = isBogo ? Math.min(line.qty, Math.floor(line.discount / line.price)) : 0;
    if (freeQty <= 0) {
      return [
        {
          name: `${line.name}${line.offer?.kind !== 'BOGO' && line.offer?.label ? ` (${line.offer.label})` : ''}`,
          qty: String(line.qty),
          price: money(line.price),
          amount: money(line.amount),
        },
      ];
    }
    const freeAmount = freeQty * line.price;
    bogoFreeValue += freeAmount;
    const paidQty = line.qty - freeQty;
    const rows = [];
    if (paidQty > 0) {
      rows.push({
        name: line.name,
        qty: String(paidQty),
        price: money(line.price),
        amount: money(line.amount - (line.discount - freeAmount)),
      });
    }
    rows.push({
      name: `${line.name} (${line.offer.label || 'BUY X GET Y'})`,
      qty: String(freeQty),
      price: '0.00',
      amount: '0.00',
    });
    return rows;
  });

  const displayQty = items.reduce((sum, l) => sum + Number(l.qty || 0), 0);
  const displaySubtotal = Math.max(0, (bill.subtotal ?? bill.total) - bogoFreeValue);
  const remainingOfferDiscount = Math.max(0, (bill.offerDiscount || 0) - bogoFreeValue);
  const halfGst = bill.gstRate > 0 ? bill.gstRate / 2 : 0;

  return JSON.stringify({
    width: Number(width) === 58 ? 58 : 80,
    shopName: headerName,
    address: bill.business?.address || '',
    phone: bill.business?.phone || '',
    gstin: bill.business?.gstin || '',
    customerName: s.customerName || '-',
    dateStr: fmtDate(date),
    timeStr: fmtTime(date),
    dateTimeStr: `${fmtDateFull(date)} | ${fmtTime12(date)}`,
    dineIn,
    cashier,
    billNo: bill.billNo || '-',
    roundNos,
    items,
    totalQty: String(displayQty),
    subTotal: money(displaySubtotal),
    offerDiscount: remainingOfferDiscount > 0 ? `-${money(remainingOfferDiscount)}` : '',
    discountLabel: bill.discountPercent > 0 ? `Discount ${bill.discountPercent}%` : '',
    discountVal: bill.discountPercent > 0 ? `(${money(bill.discountAmount)})` : '',
    cgstLabel: bill.gstRate > 0 ? `CGST ${halfGst}%` : '',
    cgstVal: bill.gstRate > 0 ? money(bill.cgst) : '',
    sgstLabel: bill.gstRate > 0 ? `SGST ${halfGst}%` : '',
    sgstVal: bill.gstRate > 0 ? money(bill.sgst) : '',
    vatLabel: bill.vatRate > 0 ? `VAT ${bill.vatRate}%` : '',
    vatVal: bill.vatRate > 0 ? money(bill.vat) : '',
    roundOff: `${(bill.roundOff || 0) >= 0 ? '+' : ''}${money(bill.roundOff || 0)}`,
    grandTotal: `₹ ${money(bill.total)}`,
    statusLine,
    thankYou: 'Thank you! Visit again.',
  });
}

export async function sendDirectWifiReceipt(ip, port, bill, width = 80, barName = '') {
  const host = String(ip).trim();
  const portNum = Number(port) || 9100;
  if (typeof WifiPrinter?.sendReceiptRaster === 'function') {
    return WifiPrinter.sendReceiptRaster(host, portNum, buildRasterReceiptPayload(bill, width, barName));
  }
  return sendDirectWifiPrint(host, portNum, buildEscPosReceipt(bill, width, barName));
}

export async function sendDirectWifiReceiptWithTimeout(ip, port, bill, width = 80, barName = '', timeoutMs = 6000) {
  let timer;
  try {
    return await Promise.race([
      sendDirectWifiReceipt(ip, port, bill, width, barName),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`Connection timed out (${ip}:${port}). Delivery uncertain — check printer before reprinting.`);
          err.isTimeout = true;
          err.uncertain = true;
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function printBillToSelectedPrinters({ printers, bill, barName = '', sessionId, staffApi }) {
  if (!printers.length) return [];
  if (canDirectWifiPrint()) {
    const settled = await Promise.allSettled(
      printers.map(async (printer) => {
        await sendDirectWifiReceiptWithTimeout(
          printer.ipAddress,
          printer.port,
          bill,
          Number(printer.paperWidth) === 58 ? 58 : 80,
          barName,
          6000
        );
        return printer;
      })
    );
    return settled.map((res, idx) => {
      const p = printers[idx];
      if (res.status === 'fulfilled') {
        return {
          printerId: p.id,
          name: p.name,
          ipAddress: p.ipAddress,
          port: p.port,
          paperWidth: p.paperWidth,
          ok: true,
          status: 'sent',
        };
      }
      const err = res.reason;
      const uncertain = !!(err?.isTimeout || err?.uncertain || /timeout|timed out/i.test(err?.message || ''));
      return {
        printerId: p.id,
        name: p.name,
        ipAddress: p.ipAddress,
        port: p.port,
        paperWidth: p.paperWidth,
        ok: false,
        status: uncertain ? 'uncertain' : 'failed',
        error: err?.message || 'Connection failed',
      };
    });
  }

  const res = await staffApi.post(`/staff/sessions/${sessionId}/print`, {
    printerIds: printers.map((p) => p.id),
  });
  return Array.isArray(res?.results) ? res.results : [];
}

export async function sendDirectWifiTestReceipt(ip, port, width = 80, barName = 'Bar Easy') {
  const sampleBill = {
    billNo: 'SAMPLE-001',
    cashier: 'Cashier',
    subtotal: 287600,
    discountPercent: 10,
    discountAmount: 28760,
    gstRate: 18,
    cgst: 11648,
    sgst: 11648,
    vatRate: 14.5,
    vat: 21290,
    roundOff: -26,
    total: 303400,
    business: { name: String(barName || 'Bar Easy').trim() || 'Bar Easy' },
    session: {
      customerName: 'Sample Guest',
      table: 'T1',
      paymentMethod: 'CASH',
      createdAt: Date.now(),
    },
    rounds: [{ n: 1 }],
    receiptLines: [
      { name: 'KF Draught 330ml - Serving', qty: 1, price: 29900, amount: 29900 },
      { name: 'KF Draught 3l - Serving', qty: 1, price: 199900, amount: 199900 },
      { name: 'Chicken 90 - Plate', qty: 1, price: 48900, amount: 48900 },
      { name: 'Soda - Serving', qty: 1, price: 8900, amount: 8900 },
    ],
  };
  return sendDirectWifiReceipt(ip, port, sampleBill, width, barName);
}

export async function getSavedPrinters() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveWifiPrinter(printer) {
  const ip = String(printer?.ip || '').trim();
  if (!ip) return getSavedPrinters();
  const port = Number(printer?.port) || 9100;
  const width = Number(printer?.width) === 58 ? 58 : 80;
  const name = String(printer?.name || `WiFi Printer (${ip})`).trim();
  const current = await getSavedPrinters();
  const next = [{ ip, port, width, name }, ...current.filter((p) => !(p.ip === ip && Number(p.port) === port))].slice(0, 6);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export async function removeWifiPrinter(ip, port) {
  const current = await getSavedPrinters();
  const next = current.filter((p) => !(p.ip === ip && Number(p.port) === Number(port)));
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
