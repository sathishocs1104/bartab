import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { staffApi } from '../lib/api.js';
import { layoutLabel, rupees } from '../lib/format.js';
import { Sheet } from './ui.jsx';
import Select from './Select.jsx';

const FORMATS = {
  '80': { label: '80 mm thermal receipt', page: '80mm auto', margin: '3mm', cls: 'receipt-80' },
  '58': { label: '58 mm thermal receipt', page: '58mm auto', margin: '2mm', cls: 'receipt-58' },
  a4: { label: 'A4 paper', page: 'A4', margin: '15mm', cls: 'receipt-a4' },
};
const fmtDate = (d) => new Date(d).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// The bill itself. Same markup on screen (preview) and on paper.
export function Receipt({ bill, format }) {
  const s = bill.session;
  const paid = s.paymentMethod && s.paymentMethod !== 'ESCAPED';
  return (
    <div className={`receipt ${FORMATS[format].cls}`}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '1.35em', fontWeight: 700 }}>{bill.business.name}</div>
        {bill.business.address && <div>{bill.business.address}</div>}
        {bill.business.phone && <div>Ph: {bill.business.phone}</div>}
        {bill.business.gstin && <div>GSTIN: {bill.business.gstin}</div>}
      </div>
      <div className="rule" />
      <div className="row"><span>Bill No</span><b>{bill.billNo}</b></div>
      <div className="row"><span>Date</span><span>{fmtDate(s.closedAt || new Date())}</span></div>
      <div className="row"><span>Table</span><span style={{ textAlign: 'right' }}>{s.layout?.length ? layoutLabel(s.layout) : s.table}</span></div>
      {bill.partySize && <div className="row"><span>Party</span><span>{bill.partySize} guests{bill.sponsorPays ? ' · sponsor pays' : ''}</span></div>}
      {s.customerName && <div className="row"><span>Customer</span><span>{s.customerName}</span></div>}
      {bill.waiters.length > 0 && <div className="row"><span>Served by</span><span>{bill.waiters.join(', ')}</span></div>}
      <div className="rule" />
      <div className="row" style={{ fontWeight: 700 }}><span>Item</span><span>Amount</span></div>
      <div className="rule" />
      {bill.lines.length === 0 && <div style={{ textAlign: 'center' }}>No confirmed items</div>}
      {(bill.rounds || []).map((round) => (
        <section key={round.id || 'other'} style={{ marginTop: 10 }}>
          <b>{round.name}</b>
          <div style={{ fontSize: '0.9em' }}>Confirmed: {round.confirmedAt ? fmtDate(round.confirmedAt) : '—'}</div>
          <div className="rule" />
          {round.lines.map((line) => <div key={`${line.name}-${line.price}`} style={{ marginBottom: 6, breakInside: 'avoid' }}>
            <div>{line.name}</div>
            <div>{line.qty} × {rupees(line.price)} = {rupees(line.amount)}</div>
          </div>)}
          <div className="row" style={{ fontWeight: 700 }}><span>Round total</span><span>{rupees(round.total)}</span></div>
          <div className="rule" />
        </section>
      ))}
      <div className="rule" />
      <div className="row" style={{ fontSize: '1.3em', fontWeight: 700 }}><span>TOTAL</span><span>{rupees(bill.total)}</span></div>
      <div style={{ fontSize: '0.9em' }}>{bill.itemCount} item(s)</div>
      {!bill.sponsorPays && bill.memberCount > 1 && bill.perMember != null && <div className="row" style={{ fontSize: '0.9em' }}><span>Split between {bill.memberCount}</span><span>{rupees(bill.perMember)} each</span></div>}
      <div className="rule" />
      <div style={{ textAlign: 'center', fontWeight: 700 }}>
        {paid ? `PAID · ${s.paymentMethod.replace('_', ' ')} · ${rupees(s.paidTotal ?? bill.total)}` : s.paymentMethod === 'ESCAPED' ? 'UNPAID' : s.status === 'OPEN' ? 'PROVISIONAL (confirmed items so far)' : 'TO PAY'}
      </div>
      <div className="rule" />
      <div style={{ textAlign: 'center' }}>Thank you! Visit again.</div>
    </div>
  );
}

/** Preview + format + print. The printer itself is chosen in the browser/OS print dialog. */
export default function PrintBill({ sessionId, open, onClose, title = 'Print bill', note }) {
  const [bill, setBill] = useState(null);
  const [err, setErr] = useState('');
  const [format, setFormat] = useState(() => localStorage.getItem('bt_print_fmt') || '80');

  useEffect(() => {
    if (!open || !sessionId) return;
    setBill(null); setErr('');
    staffApi.get(`/staff/sessions/${sessionId}/bill`).then(setBill).catch((e) => setErr(e.message));
  }, [open, sessionId]);

  const print = () => {
    localStorage.setItem('bt_print_fmt', format);
    const f = FORMATS[format];
    let tag = document.getElementById('print-page-style');
    if (!tag) { tag = document.createElement('style'); tag.id = 'print-page-style'; document.head.appendChild(tag); }
    tag.textContent = `@page { size: ${f.page}; margin: ${f.margin}; }`;
    setTimeout(() => window.print(), 50);
  };

  return (
    <>
      <Sheet open={open} onClose={onClose} title={title}>
        {note && <p className="mb-3 rounded-2xl bg-mint/15 px-3 py-2 font-semibold text-mint">{note}</p>}
        {err && <p className="mb-3 text-rose-glow">{err}</p>}
        <label className="mb-1 block text-sm font-semibold text-content/80">Paper / printer type</label>
        <Select className="mb-3" ariaLabel="Paper type" value={format} onChange={setFormat} options={Object.entries(FORMATS).map(([k, f]) => ({ value: k, label: f.label }))} />
        <div className="mb-3 max-h-[42vh] overflow-auto rounded-2xl bg-white p-3">
          {bill ? <div className="mx-auto w-fit"><Receipt bill={bill} format={format} /></div> : <div className="py-8 text-center text-gray-500">Loading…</div>}
        </div>
        <p className="mb-3 text-xs text-content/75">The next window lets you pick any connected printer (USB, network or Bluetooth) and, for a thermal printer, set margins to “None”.</p>
        <button className="btn-primary" disabled={!bill} onClick={print}>🖨 Print</button>
      </Sheet>
      {open && bill && createPortal(<div id="print-area"><Receipt bill={bill} format={format} /></div>, document.body)}
    </>
  );
}

// Small helper for the waiter's payment sheet: show the bar's UPI QR for the customer to scan.
export function UpiQr({ uri }) {
  return <div className="qr-frame"><QRCodeSVG value={uri} size={200} /></div>;
}
