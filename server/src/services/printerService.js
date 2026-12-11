import net from 'node:net';
import { HttpError } from '../errors.js';

const ESC = 0x1b;
const GS = 0x1d;
const INIT = Buffer.from([ESC, 0x40]);
const ALIGN_LEFT = Buffer.from([ESC, 0x61, 0x00]);
const ALIGN_CENTER = Buffer.from([ESC, 0x61, 0x01]);
const BOLD_ON = Buffer.from([ESC, 0x45, 0x01]);
const BOLD_OFF = Buffer.from([ESC, 0x45, 0x00]);
const DOUBLE_ON = Buffer.from([GS, 0x21, 0x11]);
const DOUBLE_OFF = Buffer.from([GS, 0x21, 0x00]);
const CUT = Buffer.from([GS, 0x56, 0x42, 0x03]); // partial cut with feed

const padLeft = (str, len) => String(str).slice(0, len).padStart(len, ' ');
const padRight = (str, len) => String(str).slice(0, len).padEnd(len, ' ');
const lr = (left, right, cols) => {
  const r = String(right);
  const maxL = Math.max(1, cols - r.length - 1);
  return `${padRight(left, maxL)} ${r}`;
};
const money = (paise) => (Number(paise || 0) / 100).toFixed(2);
const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: '2-digit' });
const fmtTime = (d) => new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });

function wrapWords(text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) { cur = w; continue; }
    if (cur.length + 1 + w.length <= maxWidth) cur += ` ${w}`;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function buildEscPosReceipt(bill, width = 80) {
  const cols = width === 58 ? 32 : 48;
  const rule = '-'.repeat(cols);
  const s = bill.session || {};
  const date = s.billingGeneratedAt || s.closedAt || s.createdAt || new Date();
  const paid = s.paymentMethod && s.paymentMethod !== 'ESCAPED';
  const rawLines = bill.receiptLines || (bill.rounds?.length ? bill.rounds.flatMap((r) => r.lines) : bill.lines) || [];

  let bogoFreeValue = 0;
  const displayLines = rawLines.flatMap((line) => {
    const isBogo = line.offer?.kind === 'BOGO' && line.price > 0 && (line.discount || 0) > 0;
    const freeQty = isBogo ? Math.min(line.qty, Math.floor(line.discount / line.price)) : 0;
    if (freeQty <= 0) {
      return [{
        label: `${line.name}${line.offer?.kind !== 'BOGO' && line.offer?.label ? ` (${line.offer.label})` : ''}`,
        qty: line.qty,
        price: line.price,
        amount: line.amount,
      }];
    }
    const freeAmount = freeQty * line.price;
    bogoFreeValue += freeAmount;
    const paidQty = line.qty - freeQty;
    const rows = [];
    if (paidQty > 0) rows.push({ label: line.name, qty: paidQty, price: line.price, amount: line.amount - (line.discount - freeAmount) });
    rows.push({ label: `${line.name} (${line.offer.label || 'BUY X GET Y'})`, qty: freeQty, price: 0, amount: 0 });
    return rows;
  });

  const displayQty = displayLines.reduce((sum, l) => sum + l.qty, 0);
  const displaySubtotal = Math.max(0, (bill.subtotal ?? bill.total) - bogoFreeValue);
  const remainingOfferDiscount = Math.max(0, (bill.offerDiscount || 0) - bogoFreeValue);

  const chunks = [INIT, ALIGN_CENTER, BOLD_ON, DOUBLE_ON];
  const pushText = (t) => chunks.push(Buffer.from(`${t}\n`, 'utf8'));

  pushText(bill.business?.name || 'BarTab');
  chunks.push(DOUBLE_OFF, BOLD_OFF);
  if (bill.business?.address) pushText(bill.business.address);
  if (bill.business?.phone) pushText(`Ph: ${bill.business.phone}`);
  if (bill.business?.gstin) pushText(`GSTIN: ${bill.business.gstin}`);

  chunks.push(ALIGN_LEFT);
  pushText(rule);
  pushText(`Name: ${s.customerName || '—'}`);
  pushText(rule);
  const tableLabel = s.layout?.map((t) => t.name || t.table).join(', ') || s.table || '—';
  pushText(lr(`Date: ${fmtDate(date)} ${fmtTime(date)}`, `Dine In: ${tableLabel}`, cols));
  const rounds = (bill.rounds || []).map((r) => r.n).filter(Boolean).join(', ') || '—';
  pushText(lr(`Bill: ${bill.billNo || '—'}`, `Round: ${rounds}`, cols));
  pushText(`Cashier: ${bill.cashier || bill.waiters?.join(', ') || '—'}`);
  pushText(rule);

  const qtyW = 4;
  const priceW = width === 58 ? 7 : 9;
  const amtW = width === 58 ? 8 : 10;
  const nameW = cols - qtyW - priceW - amtW - 3;

  chunks.push(BOLD_ON);
  pushText(`${padRight('Item', nameW)} ${padLeft('Qty', qtyW)} ${padLeft('Price', priceW)} ${padLeft('Amt', amtW)}`);
  chunks.push(BOLD_OFF);
  pushText(rule);

  for (const line of displayLines) {
    const wrapped = wrapWords(line.label, nameW);
    pushText(`${padRight(wrapped[0], nameW)} ${padLeft(line.qty, qtyW)} ${padLeft(money(line.price), priceW)} ${padLeft(money(line.amount), amtW)}`);
    for (let idx = 1; idx < wrapped.length; idx++) pushText(wrapped[idx]);
  }

  pushText(rule);
  pushText(lr(`Total Qty: ${displayQty}`, `Sub Total: ${money(displaySubtotal)}`, cols));
  if (remainingOfferDiscount > 0) pushText(lr('Offer Discount', `-${money(remainingOfferDiscount)}`, cols));
  if (bill.discountPercent > 0) pushText(lr(`Discount ${bill.discountPercent}%`, `-${money(bill.discountAmount)}`, cols));
  if (bill.gstRate > 0) {
    pushText(lr(`CGST ${bill.gstRate / 2}%`, money(bill.cgst), cols));
    pushText(lr(`SGST ${bill.gstRate / 2}%`, money(bill.sgst), cols));
  }
  if (bill.vatRate > 0) pushText(lr(`VAT ${bill.vatRate}%`, money(bill.vat), cols));
  pushText(rule);
  pushText(lr('Round off', `${(bill.roundOff || 0) >= 0 ? '+' : ''}${money(bill.roundOff)}`, cols));

  chunks.push(BOLD_ON);
  pushText(lr('Grand Total', `Rs. ${money(bill.total)}`, cols));
  chunks.push(BOLD_OFF);

  pushText(paid ? `Paid via ${s.paymentMethod.replaceAll('_', ' ')}` : s.paymentMethod === 'ESCAPED' ? 'UNPAID' : s.status === 'OPEN' ? 'PROVISIONAL' : 'TO PAY');
  pushText(rule);
  chunks.push(ALIGN_CENTER);
  pushText('Thank you! Visit again.');
  pushText('\n');
  chunks.push(CUT);

  return Buffer.concat(chunks);
}

export function buildEscPosTestPage(width = 80) {
  const cols = width === 58 ? 32 : 48;
  const rule = '='.repeat(cols);
  const chunks = [
    INIT,
    ALIGN_CENTER,
    BOLD_ON,
    DOUBLE_ON,
    Buffer.from('PRINTER CONNECTED\n', 'utf8'),
    DOUBLE_OFF,
    BOLD_OFF,
    Buffer.from(`${rule}\n`, 'utf8'),
    Buffer.from(`Paper width: ${width} mm (${cols} cols)\n`, 'utf8'),
    Buffer.from(`Time: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}\n`, 'utf8'),
    Buffer.from(`${rule}\n\n\n`, 'utf8'),
    CUT,
  ];
  return Buffer.concat(chunks);
}

export function sendToWifiPrinter({ ip, port = 9100, payload }) {
  const host = String(ip || '').trim();
  if (!host) throw new HttpError(400, 'WiFi printer IP is not configured in Manager Settings.');
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port: Number(port) || 9100 });
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve();
    };
    socket.setTimeout(4500);
    socket.on('connect', () => {
      socket.write(payload, (writeErr) => {
        if (writeErr) return finish(new HttpError(502, `Printer write failed: ${writeErr.message}`));
        socket.end(() => finish());
      });
    });
    socket.on('timeout', () => finish(new HttpError(504, `Timed out connecting to printer at ${host}:${port}. Ensure the printer is on the same network as the server.`)));
    socket.on('error', (err) => finish(new HttpError(502, `Cannot reach printer at ${host}:${port} (${err.code || err.message}).`)));
  });
}
