import { useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';

export default function ManageWaiters() {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = () => staffApi.get('/admin/waiters').then((r) => setRows(r.waiters)).catch((e) => setErr(e.message));
  useLive('waiters:update', load);
  const open = (row = 'new') => { setEditing(row); setName(row.name || ''); setPin(''); };
  const run = async (fn) => {
    setBusy(true);
    try { await fn(); setEditing(null); setPin(''); await load(); } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  const validPin = /^\d{4}$/.test(pin) && !['0000', '1111', '1234', '9999', '123456', '000000'].includes(pin);
  return <div>
    <PageHeader title="Waiters" subtitle="Create a login for each waiter. Disable access without deleting their order history.">
      <button className="btn-primary !w-auto !text-base" onClick={() => open()}>＋ Add waiter</button>
    </PageHeader>
    <input className="input mb-4" aria-label="Search waiters" placeholder="Search waiter…" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="space-y-3">
      {!rows.length && <p className="glass rounded-2xl p-6">Add your first waiter with a name and a 4-digit PIN.</p>}
      {rows.filter((r) => r.name.toLowerCase().includes(q.toLowerCase())).map((r) => <div key={r.id} className="glass flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <div className="min-w-0 flex-1"><div className="break-words text-lg font-bold">{r.name}</div><div className={`text-sm ${r.active ? 'text-mint' : 'text-content/60'}`}>{r.active ? 'Active · can sign in' : 'Disabled · access blocked'}</div></div>
        <button className="btn-ghost !w-auto !px-3 !text-sm" disabled={busy} onClick={() => open(r)}>Edit / reset PIN</button>
        <button className={`${r.active ? 'btn-danger' : 'btn-green'} !w-auto !px-3 !text-sm`} disabled={busy} onClick={() => run(() => staffApi.patch(`/admin/waiters/${r.id}`, { active: !r.active }))}>{r.active ? 'Disable' : 'Enable'}</button>
      </div>)}
    </div>
    <Sheet open={!!editing} onClose={() => { setEditing(null); setPin(''); }} title={editing === 'new' ? 'Add waiter' : 'Edit waiter'}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!name.trim() || (editing === 'new' || pin) && !validPin) return; run(() => editing === 'new' ? staffApi.post('/admin/waiters', { name: name.trim(), pin }) : staffApi.patch(`/admin/waiters/${editing.id}`, { name: name.trim(), ...(pin && { pin }) })); }}>
        <label className="block">Login name<input className="input mt-1" value={name} maxLength={40} autoComplete="off" onChange={(e) => setName(e.target.value)} placeholder="e.g. Ravi" /></label>
        <label className="block">{editing === 'new' ? 'PIN' : 'New PIN (optional)'}<input className="input mt-1" type="password" inputMode="numeric" autoComplete="new-password" value={pin} maxLength={4} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder={editing === 'new' ? '4 digits' : 'Leave blank to keep current PIN'} /></label>
        <p className="text-sm text-content/70">Use a unique login name and a PIN other than 1234, 9999 or repeated zeroes. Share these with the waiter directly.{editing !== 'new' && ' Saving changes signs this waiter out.'}</p>
        <button className="btn-primary" disabled={busy || !name.trim() || ((editing === 'new' || !!pin) && !validPin)}>{busy ? 'Saving…' : editing === 'new' ? 'Create waiter login' : 'Save changes'}</button>
      </form>
    </Sheet>
    <ErrorToast message={err} onDone={() => setErr('')} />
  </div>;
}
