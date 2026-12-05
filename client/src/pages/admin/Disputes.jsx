import { useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { iconFor, rupees, timeOf } from '../../lib/format.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';

export default function Disputes() {
  const [rows, setRows] = useState(null);
  const [target, setTarget] = useState(null); // { item, toStatus }
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useLive('disputes:update', () => staffApi.get('/admin/disputes').then((r) => setRows(r.disputes)).catch(() => {}));

  const submit = async () => {
    setBusy(true);
    try {
      await staffApi.post(`/admin/items/${target.item.id}/resolve`, { toStatus: target.toStatus, reason });
      setTarget(null); setReason('');
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <div>
      <PageHeader title="Disputes" subtitle="Only a manager can settle these. A reason is logged." />
      {rows?.length === 0 && <div className="glass rounded-4xl p-12 text-center text-content/75"><div className="text-5xl">✨</div><p className="mt-3">No open disputes</p></div>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {rows?.map((d) => (
          <div key={d.id} className="glass rounded-4xl border border-rose-glow/40 p-5 animate-rise">
            <div className="flex items-start gap-3">
              <div className="text-4xl">{iconFor(d.name, d.type)}</div>
              <div className="flex-1">
                <div className="text-xl font-bold">{d.qty} × {d.name}</div>
                <div className="text-sm text-content/75">Table {d.table} · {timeOf(d.createdAt)}{d.offer?.label ? ` · ${d.offer.label}` : ''}</div>
              </div>
              <div className="text-xl font-extrabold">{rupees(d.amount ?? d.price * d.qty)}</div>
            </div>
            {d.waiterNote && <div className="mt-3 rounded-xl bg-tint/5 px-3 py-2 text-sm text-content/90">📝 Waiter: {d.waiterNote}</div>}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button className="btn-green" onClick={() => { setTarget({ item: d, toStatus: 'CONFIRMED' }); setReason(''); }}>Charge it</button>
              <button className="btn-danger" onClick={() => { setTarget({ item: d, toStatus: 'VOIDED' }); setReason(''); }}>Void it</button>
            </div>
          </div>
        ))}
      </div>

      <Sheet open={!!target} onClose={() => setTarget(null)} title={target && `${target.toStatus === 'CONFIRMED' ? 'Charge' : 'Void'}: ${target.item.name}`}>
        <input className="input mb-4" placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        <button className="btn-primary" disabled={busy || !reason.trim()} onClick={submit}>Resolve</button>
      </Sheet>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
