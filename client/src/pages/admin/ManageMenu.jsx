import { useMemo, useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { CATEGORY_ICON, iconFor, rupees } from '../../lib/format.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';

export default function ManageMenu() {
  const [menu, setMenu] = useState(null);
  const [editing, setEditing] = useState(null); // null | 'new' | item
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');

  const load = () => staffApi.get('/admin/menu').then((r) => setMenu(r.menu)).catch(() => {});
  useLive('menu:none', load);

  const cats = useMemo(() => [...new Set((menu || []).map((m) => m.category))], [menu]);
  const grouped = useMemo(() => {
    const f = (menu || []).filter((m) => m.name.toLowerCase().includes(q.toLowerCase()));
    return cats.map((c) => [c, f.filter((m) => m.category === c)]).filter(([, l]) => l.length);
  }, [menu, cats, q]);

  const open = (item) => {
    setEditing(item);
    setName(item === 'new' ? '' : item.name);
    setPrice(item === 'new' ? '' : String(item.price / 100));
    setCategory(item === 'new' ? cats[0] || '' : item.category);
  };

  const paise = Math.round(parseFloat(price) * 100);
  const valid = name.trim() && category.trim() && Number.isInteger(paise) && paise > 0;

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); setEditing(null); await load(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const save = () => run(() => editing === 'new'
    ? staffApi.post('/admin/menu', { name: name.trim(), price: paise, category: category.trim() })
    : staffApi.patch(`/admin/menu/${editing.id}`, { name: name.trim(), price: paise, category: category.trim() }));
  const toggle = (m) => run(() => staffApi.patch(`/admin/menu/${m.id}`, { active: !m.active }));

  return (
    <div>
      <PageHeader title="Menu & prices" subtitle="Price changes apply to new orders only.">
        <button className="btn-primary !w-auto !min-h-[48px] !px-4 !text-base" onClick={() => open('new')}>＋ Item</button>
      </PageHeader>

      <input className="input mb-5" placeholder="Search menu…" value={q} onChange={(e) => setQ(e.target.value)} />

      {menu?.length === 0 && <div className="glass rounded-4xl p-10 text-center text-white/75">No items yet. Add your first menu item.</div>}

      <div className="space-y-6">
        {grouped.map(([c, list]) => (
          <section key={c}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-widest text-white/70">{CATEGORY_ICON[c] || '🍽️'} {c}</h2>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {list.map((m) => (
                <div key={m.id} className={`glass flex items-center gap-3 rounded-2xl p-3 ${m.active ? '' : 'opacity-55'}`}>
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/[0.08] text-2xl">{iconFor(m.name)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 break-words font-semibold leading-tight">{m.name}</div>
                    <div className="font-bold text-cyan-200">{rupees(m.price)}{!m.active && <span className="ml-2 text-xs font-semibold text-white/70">disabled</span>}</div>
                  </div>
                  <button className="grid h-12 min-w-[56px] place-items-center rounded-xl bg-white/10 px-3 text-sm font-semibold" onClick={() => open(m)}>Edit</button>
                  <button className="grid h-12 min-w-[56px] place-items-center rounded-xl bg-white/[0.06] px-3 text-sm font-semibold text-white/80" onClick={() => toggle(m)}>{m.active ? 'Hide' : 'Show'}</button>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add menu item' : 'Edit menu item'}>
        <div className="space-y-3">
          <input className="input" placeholder="Item name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-white/70">₹</span>
            <input className="input !pl-9" placeholder="Price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))} />
          </div>
          <input className="input" placeholder="Category (e.g. Beer)" list="cats" value={category} onChange={(e) => setCategory(e.target.value)} />
          <datalist id="cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
          <button className="btn-primary" disabled={busy || !valid} onClick={save}>{editing === 'new' ? 'Add to menu' : 'Save changes'}</button>
        </div>
      </Sheet>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
