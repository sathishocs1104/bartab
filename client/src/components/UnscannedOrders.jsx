import { useEffect, useRef, useState } from 'react';
import { staffApi } from '../lib/api.js';
import { layoutLabel, rupees, timeOf } from '../lib/format.js';
import { useLive } from './StaffContext.jsx';
import { Sheet } from './ui.jsx';

export default function UnscannedOrders({ tableId, waiterId, status, from, to }) {
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [detail, setDetail] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const load = async (next = null) => {
    const id = ++request.current;
    if (status === 'ESCAPED' || status === 'PAID') { setRows([]); setCursor(null); setError(''); return; }
    try {
      const qs = new URLSearchParams(Object.entries({ tableId, waiterId, status, from, to, cursor: typeof next === 'string' ? next : '' }).filter(([, v]) => v));
      const data = await staffApi.get(`/admin/bookings?${qs}`);
      if (id !== request.current) return;
      setRows(old => typeof next === 'string' ? [...old, ...data.bookings] : data.bookings);
      setCursor(data.nextCursor);
      setDetail(old => old ? data.bookings.find(b => b.id === old.id) || null : null);
      setError('');
    } catch (e) { if (id === request.current) setError(e.message); }
  };
  useEffect(() => { load(); }, [tableId, waiterId, status, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('tables:update', load);
  const close = async () => {
    setBusy(true);
    try { await staffApi.post(`/admin/bookings/${detail.id}/close`, { reason: reason.trim() }); setDetail(null); setReason(''); await load(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  return <>
    {error && <p role="alert" className="mb-3 text-rose-600">{error}</p>}
    {rows.length > 0 && <section className="mb-6 space-y-3">
      <h2 className="text-lg font-bold">Orders before customer scan</h2>
      <p className="text-sm text-content/70">Placed orders appear here immediately. Customer confirmation is still pending.</p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{rows.map(b => <article key={b.id} className="glass min-w-0 rounded-3xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-2xl font-black">{b.table}</h3><span className="chip">{b.status === 'ACTIVE' ? 'Awaiting customer scan' : 'Closed · no payment recorded'}</span></div>
        <p className="mt-2 text-sm">{layoutLabel(b.layout)} · {b.customerName || 'Guest'}</p>
        <p className="text-sm text-content/70">{b.waiter} · {timeOf(b.createdAt)}</p>
        <p className="my-3 text-sm">{b.rounds.filter(r => r.sentAt).length} placed round(s)</p>
        <button className="btn-ghost w-full" onClick={() => { setDetail(b); setReason(''); }}>View rounds & status</button>
      </article>)}</div>
      {cursor && <button className="btn-ghost" onClick={() => load(cursor)}>Load more orders</button>}
    </section>}
    <Sheet open={!!detail} onClose={() => { if (!busy) setDetail(null); }} title={detail && `${detail.table} · Order details`}>
      {detail && <div className="space-y-4">
        <p className="text-sm">{detail.waiter} · {detail.customerName || 'Guest'} · {layoutLabel(detail.layout)}</p>
        {detail.rounds.map(r => <section key={r.id} className="rounded-2xl border border-line/15 p-3">
          <h3 className="font-bold">Round {r.n} · {r.status === 'DRAFT' ? 'Draft · not placed' : detail.status === 'ACTIVE' ? 'Placed · awaiting customer scan' : 'Closed · not confirmed'}</h3>
          {r.sentAt && <p className="text-xs text-content/70">Placed {timeOf(r.sentAt)}</p>}
          {r.items.map(i => <div key={i.id} className="mt-3 flex items-start justify-between gap-3 text-sm"><div className="min-w-0 break-words"><b>{i.qty} × {i.name}</b><p className="text-xs text-content/70">{i.status === 'PENDING' ? 'Not confirmed' : i.status}{i.note ? ` · ${i.note}` : ''}</p></div><span className="shrink-0 tabular-nums">{rupees(i.amount)}</span></div>)}
        </section>)}
        {detail.closure && <p className="text-sm">Closed by {detail.closure.manager}: {detail.closure.reason}</p>}
        {detail.status === 'ACTIVE' && <div className="space-y-3 border-t border-line/15 pt-4">
          <p className="text-sm">Close only when the party has left or the order should stop. Seats will be freed and the QR will stop working. Orders stay in history; no payment is recorded.</p>
          <label className="block text-sm font-bold" htmlFor="booking-close-reason">Reason for closing</label>
          <textarea id="booking-close-reason" className="input w-full !text-base" maxLength={300} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Customer left before receiving the order" />
          <button className="btn-danger w-full" disabled={busy || !reason.trim()} onClick={close}>{busy ? 'Closing…' : 'Close without payment'}</button>
        </div>}
        {error && <p role="alert" className="text-rose-600">{error}</p>}
      </div>}
    </Sheet>
  </>;
}
