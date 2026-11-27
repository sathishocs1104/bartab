import { useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { rupees, timeOf } from '../../lib/format.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';

const TONE = { OPEN: 'border-mint/40 bg-mint/10 text-mint', BILLING: 'border-sky-glow/50 bg-sky-glow/10 text-sky-glow', CLOSED: 'border-white/10 text-white/70' };

export default function Sessions() {
  const [rows, setRows] = useState(null);
  const [reset, setReset] = useState(null);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    staffApi.get('/admin/sessions').then((r) => setRows(r.sessions)).catch(() => {});
  };
  useLive('tables:update', load);

  const [paying, setPaying] = useState(null);
  const close = (method) => staffApi.post(`/admin/sessions/${paying.id}/close`, { method }).then(() => { setPaying(null); load(); }).catch((e) => setErr(e.message));
  const doReset = async () => {
    setBusy(true);
    try { await staffApi.post(`/admin/sessions/${reset.id}/reset`, { reason }); setReset(null); setReason(''); load(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <div className="space-y-8">
      <section>
        <PageHeader title="Sessions" subtitle="Mark paid to close. Reset force-closes a stuck tab (items kept, reason logged)." />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows?.map((s) => (
            <div key={s.id} className="glass rounded-4xl p-5 animate-rise">
              <div className="flex items-center justify-between">
                <div className="text-3xl font-black">{s.table}</div>
                <span className={`chip ${TONE[s.status]}`}>{s.status}</span>
              </div>
              <div className="mt-1 text-sm text-white/70">Seats {s.seats.join(', ') || '—'} · Started {timeOf(s.createdAt)} · 👥 {s.members}</div>
              {(s.customerName || s.customerPhone) && <div className="text-sm text-white/80">👤 {s.customerName || 'Guest'}{s.customerPhone ? ` · 📞 ${s.customerPhone}` : ''}</div>}
              <div className="mt-3 text-3xl font-extrabold gradient-text">{rupees(s.totals.confirmedTotal)}</div>
              {s.status === 'CLOSED' && s.paymentMethod && <div className="text-sm font-semibold text-mint">Paid {rupees(s.paidTotal)} · {s.paymentMethod.replace('_', ' ').toLowerCase()}</div>}
              <div className="text-sm text-white/70">{s.totals.pendingCount} pending{s.unresolved ? ` · ${s.unresolved} unresolved` : ''}</div>
              <div className="mt-4 grid gap-2">
                {s.status === 'BILLING' && <button className="btn-green !min-h-[52px]" disabled={s.unresolved > 0} onClick={() => setPaying(s)}>{s.unresolved ? 'Resolve disputes first' : '✓ Record payment & close'}</button>}
                {s.status !== 'CLOSED' && <button className="btn-ghost !min-h-[52px]" onClick={() => { setReset(s); setReason(''); }}>Reset session</button>}
                <Link className="text-center text-sm text-white/70 underline" to={`/admin/audit?sessionId=${s.id}`}>Audit trail</Link>
              </div>
            </div>
          ))}
          {rows?.length === 0 && <div className="text-white/75">No sessions yet.</div>}
        </div>
      </section>

      <Sheet open={!!paying} onClose={() => setPaying(null)} title={paying && `Record payment · ${paying.table}`}>
        <p className="mb-4 text-white/80">Amount due <b className="text-white">{paying && rupees(paying.totals.confirmedTotal)}</b>. How did they pay?</p>
        <div className="grid gap-3">
          {[['CASH', '💵 Cash'], ['UPI', '📱 UPI'], ['CARD', '💳 Card']].map(([m, label]) => <button key={m} className="btn-ghost" onClick={() => close(m)}>{label}</button>)}
        </div>
      </Sheet>

      <Sheet open={!!reset} onClose={() => setReset(null)} title={reset && `Reset ${reset.table}`}>
        <p className="mb-3 text-sm text-white/80">The tab closes and the table becomes free. A reason is required.</p>
        <input className="input mb-4" placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        <button className="btn-danger" disabled={busy || !reason.trim()} onClick={doReset}>Reset session</button>
      </Sheet>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
