import { useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';

export default function ManageCategories() {
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [type, setType] = useState('BAR');
  const [sortOrder, setSortOrder] = useState('0');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = () => staffApi.get('/admin/categories').then((r) => setRows(r.categories)).catch((e) => setErr(e.message));
  useLive('menu:update', load);
  const run = async (fn) => {
    setBusy(true);
    try { await fn(); setEditing(null); await load(); } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return <div>
    <PageHeader title="Categories" subtitle="Turn a category off to stop new orders. Existing orders and bills stay unchanged.">
      <Link to="/admin/menu" className="btn-ghost !w-auto !px-3 !text-sm">← Menu</Link>
      <button className="btn-primary !w-auto !px-3 !text-sm" onClick={() => { setEditing('new'); setName(''); setType('BAR'); setSortOrder('0'); }}>＋ Category</button>
    </PageHeader>
    <div className="space-y-3">
      {!rows.length && <p className="glass rounded-2xl p-6">Add categories such as Whiskey, Brandy, Rum, Cocktails, Mocktails and Beers.</p>}
      {rows.map((c) => <div key={c.id} className="glass flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <div className="min-w-0 flex-1"><div className="break-words font-bold">{c.name} · {{ BAR: 'Bar', FOOD: 'Food', BEVERAGES: 'Soft Drinks', TOBACCO: 'Tobacco' }[c.type]} · Position {c.sortOrder ?? 0}</div><div className="text-sm text-content/70">{c.active ? 'Available' : 'Unavailable — new orders blocked'}</div></div>
        <button className="btn-ghost !w-auto !px-3 !text-sm" disabled={busy} onClick={() => { setEditing(c); setName(c.name); setType(c.type); setSortOrder(String(c.sortOrder ?? 0)); }}>Edit</button>
        <button className={`${c.active ? 'btn-danger' : 'btn-green'} !w-auto`} disabled={busy} onClick={() => run(() => staffApi.patch(`/admin/categories/${c.id}`, { active: !c.active }))}>{c.active ? 'Turn off' : 'Turn on'}</button>
      </div>)}
    </div>
    <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add category' : 'Edit category'}>
      <label className="mb-3 block">Type<select className="input mt-2" value={type} onChange={(e) => setType(e.target.value)}><option value="BAR">Bar</option><option value="FOOD">Food</option><option value="BEVERAGES">Soft Drinks</option><option value="TOBACCO">Tobacco</option></select></label>
      <label className="mb-3 block">Display order<input className="input mt-2" type="number" min="0" max="100000" step="1" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} /><span className="text-xs text-content/65">Smaller numbers appear first; equal numbers use alphabetical order.</span></label>
      <label className="block">Category name<input className="input mt-2" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="e.g. Whiskey" /></label>
      <button className="btn-primary mt-4" disabled={busy || !name.trim() || sortOrder === '' || !Number.isInteger(Number(sortOrder)) || Number(sortOrder) < 0 || Number(sortOrder) > 100000} onClick={() => run(() => editing === 'new' ? staffApi.post('/admin/categories', { name: name.trim(), type, sortOrder: Number(sortOrder) }) : staffApi.patch(`/admin/categories/${editing.id}`, { name: name.trim(), type, sortOrder: Number(sortOrder) }))}>Save category</button>
    </Sheet>
    <ErrorToast message={err} onDone={() => setErr('')} />
  </div>;
}
