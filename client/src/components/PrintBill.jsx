import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { staffApi } from '../lib/api.js';
import { Sheet } from './ui.jsx';
import Select from './Select.jsx';

const FORMATS = {
  '80': { label: '80 mm thermal receipt', page: '80mm auto', margin: '3mm', cls: 'receipt-80' },
  '58': { label: '58 mm thermal receipt', page: '58mm auto', margin: '2mm', cls: 'receipt-58' },
  a4: { label: 'A4 paper', page: 'A4', margin: '15mm', cls: 'receipt-a4' },
};
const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: '2-digit' });
const fmtTime = (d) => new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });

// The bill itself. Same markup on screen (preview) and on paper.
export function Receipt({ bill, format }) {
  const s = bill.session;
  const date = s.billingGeneratedAt || s.closedAt || s.createdAt;
  const paid = s.paymentMethod && s.paymentMethod !== 'ESCAPED';
  const rawLines = bill.receiptLines || (bill.rounds?.length ? bill.rounds.flatMap(r => r.lines) : bill.lines) || [];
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
  return (
    <div className={`receipt ${FORMATS[format].cls}`}>
      <div style={{ textAlign: 'center' }}>
        <div className="receipt-shop-name">{bill.business.name}</div>
        {bill.business.address && <div className="receipt-shop-meta">{bill.business.address}</div>}
        {bill.business.phone && <div className="receipt-shop-meta">Ph: {bill.business.phone}</div>}
        {bill.business.gstin && <div className="receipt-shop-meta">GSTIN: {bill.business.gstin}</div>}
      </div>
      <div className="rule" />
      <div className="row receipt-customer"><span>Name: {s.customerName || '—'}</span></div>
      <div className="rule" />
      <div className="row">
        <span className="receipt-meta">Date: {fmtDate(date)} {fmtTime(date)}</span>
        <span className="receipt-dine-in">Dine In: {s.layout?.map(t => t.name || t.table).join(', ') || s.table}</span>
      </div>
      <div className="row">
        <span className="receipt-meta">Bill: {bill.billNo}</span>
        <span className="receipt-round">Round: {(bill.rounds || []).map(r => r.n).filter(Boolean).join(', ') || '—'}</span>
      </div>
      <div className="receipt-meta">Cashier: {bill.cashier || bill.waiters.join(', ') || '—'}</div>
      <div className="rule" />
      <table className="receipt-items"><thead><tr><th>Item</th><th>Qty.</th><th>Price</th><th>Amount</th></tr></thead>
        <tbody>{displayLines.map((line, i) => <tr key={i}><td>{line.label}</td><td>{line.qty}</td><td>{(line.price/100).toFixed(2)}</td><td>{(line.amount/100).toFixed(2)}</td></tr>)}</tbody>
      </table>
      <div className="rule" />
      <div className="row receipt-summary"><span>Total Qty: {displayQty}</span><span>Sub Total {(displaySubtotal/100).toFixed(2)}</span></div>
      {remainingOfferDiscount > 0 && <div className="row receipt-summary"><span>Offer Discount</span><span>-{(remainingOfferDiscount/100).toFixed(2)}</span></div>}
      {bill.discountPercent > 0 && <div className="row receipt-summary"><span>Discount {bill.discountPercent}%</span><span>({(bill.discountAmount/100).toFixed(2)})</span></div>}
      {bill.gstRate > 0 && <><div className="row receipt-summary"><span>CGST {bill.gstRate/2}%</span><span>{(bill.cgst/100).toFixed(2)}</span></div><div className="row receipt-summary"><span>SGST {bill.gstRate/2}%</span><span>{(bill.sgst/100).toFixed(2)}</span></div></>}
      {bill.vatRate > 0 && <div className="row receipt-summary"><span>VAT {bill.vatRate}%</span><span>{(bill.vat/100).toFixed(2)}</span></div>}
      <div className="rule" />
      <div className="row receipt-round-off"><span>Round off</span><span>{bill.roundOff >= 0 ? '+' : ''}{((bill.roundOff || 0)/100).toFixed(2)}</span></div>
      <div className="row receipt-grand-total"><span>Grand Total</span><span>₹ {(bill.total/100).toFixed(2)}</span></div>
      <div className="receipt-payment">{paid ? `Paid via ${s.paymentMethod.replaceAll('_', ' ')}` : s.paymentMethod === 'ESCAPED' ? 'UNPAID' : s.status === 'OPEN' ? 'PROVISIONAL' : 'TO PAY'}</div>
      <div className="rule" />
      <div className="receipt-thankyou">Thank you! Visit again.</div>
    </div>
  );
}

/** Preview + format + print. The printer itself is chosen in the browser/OS print dialog. */
export default function PrintBill({ sessionId, open, onClose, title = 'Print bill', note }) {
  const [bill, setBill] = useState(null);
  const [err, setErr] = useState('');
  const [wifiMsg, setWifiMsg] = useState('');
  const [wifiBusy, setWifiBusy] = useState(false);
  const [format, setFormat] = useState(() => FORMATS[localStorage.getItem('bt_print_fmt')] ? localStorage.getItem('bt_print_fmt') : '80');

  useEffect(() => {
    if (!open || !sessionId) return;
    setBill(null); setErr(''); setWifiMsg('');
    staffApi.get(`/staff/sessions/${sessionId}/bill`).then(setBill).catch((e) => setErr(e.message));
  }, [open, sessionId]);

  const printWifi = async () => {
    setWifiBusy(true); setErr(''); setWifiMsg('');
    try {
      await staffApi.post(`/staff/sessions/${sessionId}/print`, { width: format === '58' ? 58 : 80 });
      setWifiMsg('✓ Sent to WiFi printer');
    } catch (e) { setErr(e.message); } finally { setWifiBusy(false); }
  };

  const print = () => {
    localStorage.setItem('bt_print_fmt', format);
    const f = FORMATS[format];
    let tag = document.getElementById('print-page-style');
    if (!tag) { tag = document.createElement('style'); tag.id = 'print-page-style'; document.head.appendChild(tag); }
    const height = document.querySelector('.sheet-content .receipt')?.getBoundingClientRect().height || 800;
    const page = format === 'a4' ? 'A4' : `${format}mm ${Math.ceil(height * 25.4 / 96 + parseFloat(f.margin) * 2 + 4)}mm`;
    tag.textContent = `@page { size: ${page}; margin: ${f.margin}; }`;
    (document.fonts?.ready || Promise.resolve()).then(() => {
      setTimeout(() => window.print(), 50);
    });
  };

  return (
    <>
      <Sheet open={open} onClose={onClose} title={title}>
        {note && <p className="mb-3 rounded-2xl bg-mint/15 px-3 py-2 font-semibold text-mint">{note}</p>}
        {err && <p className="mb-3 text-sm font-semibold text-rose-glow">{err}</p>}
        {wifiMsg && <p className="mb-3 rounded-2xl bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">{wifiMsg}</p>}
        <label className="mb-1 block text-sm font-semibold text-content/80">Paper / printer type</label>
        <Select className="mb-3" ariaLabel="Paper type" value={format} onChange={setFormat} options={Object.entries(FORMATS).map(([k, f]) => ({ value: k, label: f.label }))} />
        <div className="mb-3 max-h-[42vh] overflow-auto rounded-2xl bg-white p-3">
          {bill ? <div className="mx-auto w-fit"><Receipt bill={bill} format={format} /></div> : <div className="py-8 text-center text-gray-500">Loading…</div>}
        </div>
        <p className="mb-3 text-xs text-content/75">The next window lets you pick any connected printer (USB, network or Bluetooth) and, for a thermal printer, set margins to “None”.</p>
        <div className={`grid gap-2.5 ${bill?.printerConfigured ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {bill?.printerConfigured && (
            <button type="button" className="btn-green !min-h-[48px]" disabled={!bill || wifiBusy} onClick={printWifi}>
              {wifiBusy ? 'Sending…' : '📶 WiFi Print'}
            </button>
          )}
          <button type="button" className="btn-primary !min-h-[48px]" disabled={!bill} onClick={print}>🖨 Print</button>
        </div>
      </Sheet>
      {open && bill && createPortal(<div id="print-area"><Receipt bill={bill} format={format} /></div>, document.body)}
    </>
  );
}

// Small helper for the waiter's payment sheet: show the bar's UPI QR for the customer to scan.
export function UpiQr({ uri }) {
  return <div className="qr-frame"><QRCodeSVG value={uri} size={200} /></div>;
}
