import MenuWorkbook from '../../components/MenuWorkbook.jsx';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { rupees } from '../../lib/format.js';
import { useLive } from '../../components/StaffContext.jsx';
import Select from '../../components/Select.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';

const PAGE_SIZE = 30;
const SIZES = ['30 ml', '60 ml', '90 ml', '180 ml', '330 ml', '500 ml', '650 ml', '750 ml bottle', 'Glass', 'Pitcher', 'Bottle', 'Can', 'Plate', 'Half', 'Full'];
export default function ManageMenu() {
  const [menu, setMenu] = useState([]);
  const [categories, setCategories] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', price: '', category: '', size: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [stock, setStock] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [originFilter, setOriginFilter] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  useEffect(() => { setLimit(PAGE_SIZE); }, [q, filter, stock, typeFilter, originFilter]);
  const refreshMenu = () => staffApi.get('/admin/menu').then((r) => { setMenu(r.menu); setCategories(r.categories); });
  const load = () => refreshMenu().catch((e) => setErr(e.message));
  useLive('menu:update', load);
  const availableCategory = (name) => categories.find((c) => c.name === name)?.active !== false;
  const groups = useMemo(() => {
    const found = new Map();
    for (const m of menu) {
      const key = JSON.stringify([m.category, m.name, m.origin]);
      if (!found.has(key)) found.set(key, { name: m.name, category: m.category, type: m.type, origin: m.origin, variants: [] });
      found.get(key).variants.push(m);
    }
    return [...found.values()].map((product) => ({ ...product, variants: product.variants.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.price - b.price || a.size.localeCompare(b.size)) })).filter((g) => (!filter || g.category === filter) && (!typeFilter || g.type === typeFilter) && (!originFilter || g.origin === originFilter)
      && `${g.name} ${g.category} ${g.variants.map((m) => m.size).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())
      && (!stock || g.variants.some((m) => String(m.active && categories.find((c) => c.name === g.category)?.active !== false) === stock)));
  }, [menu, categories, q, filter, stock, typeFilter, originFilter]);
  const open = (item, another = false) => {
    setEditing(!item || another ? 'new' : item);
    const selectedType = item?.type || categories.find((c) => c.name === filter)?.type || typeFilter || 'BAR';
    setForm({ sortOrder: String(item?.sortOrder ?? item?.variants?.[0]?.sortOrder ?? 0), description: item?.description || item?.variants?.[0]?.description || '', type: selectedType, origin: item?.origin || 'NOT_APPLICABLE', name: item?.name || '', category: item?.category || filter || categories.find((c) => c.type === selectedType)?.name || '', size: another ? '' : item?.size || '', price: !item || another ? '' : String(item.price / 100) });
  };
  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const run = async (fn) => {
    setBusy(true);
    try { await fn(); setEditing(null); await load(); } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  const price = Math.round(Number(form.price) * 100);
  const valid = form.sortOrder !== '' && Number.isInteger(Number(form.sortOrder)) && Number(form.sortOrder) >= 0 && Number(form.sortOrder) <= 100000 && form.name.trim() && form.category && Number.isFinite(price) && price > 0 && price <= 10000000;
  const save = () => {
    const body = { sortOrder: Number(form.sortOrder), description: (form.description || '').trim(), type: form.type, origin: form.type === 'FOOD' ? 'NOT_APPLICABLE' : form.origin, name: form.name.trim(), category: form.category, size: form.size.trim(), price };
    return run(() => editing === 'new' ? staffApi.post('/admin/menu', body) : staffApi.patch(`/admin/menu/${editing.id}`, body));
  };
  return <div>
    <PageHeader title="Menu & stock" subtitle="Out of stock stops new orders only. Existing orders keep their original size and price.">
      <Link className="btn-ghost !w-auto !px-3 !text-sm hover:!border-accent/40 hover:!bg-accent/10 hover:!text-accent" to="/admin/categories">Categories</Link>
      <button className="btn-primary !w-auto !px-3 !text-sm" disabled={!categories.length} onClick={() => open()}>＋ Item / size</button>
    </PageHeader>
    <MenuWorkbook onImported={refreshMenu} />
    {!categories.length && <p className="mb-4 rounded-2xl bg-tint/10 p-4">Start by adding a <Link to="/admin/categories" className="underline">category</Link>.</p>}
    <div className="mb-3 grid grid-cols-2 gap-3">
      <Select ariaLabel="Menu type" value={typeFilter} onChange={(v) => { setTypeFilter(v); setFilter(''); setOriginFilter(''); }} options={[{ value: '', label: 'All Types' }, { value: 'BAR', label: 'Bar' }, { value: 'FOOD', label: 'Food' }, { value: 'BEVERAGES', label: 'Soft Drinks' }, { value: 'TOBACCO', label: 'Tobacco' }]} />
      <Select ariaLabel="Origin filter" value={originFilter} onChange={setOriginFilter} options={[{ value: '', label: 'All origins' }, { value: 'LOCAL', label: 'Domestic' }, { value: 'IMPORTED', label: 'Imported' }, { value: 'NOT_APPLICABLE', label: 'Not applicable' }]} />
    </div>
    <div className="mb-5 grid gap-3 md:grid-cols-3">
      <input className="input" aria-label="Search menu" placeholder="Search item, category or size…" value={q} onChange={(e) => setQ(e.target.value)} />
      <Select ariaLabel="Filter category" value={filter} onChange={setFilter} options={[{ value: '', label: 'All categories' }, ...categories.filter((c) => !typeFilter || c.type === typeFilter).map((c) => ({ value: c.name, label: c.name }))]} />
      <Select ariaLabel="Filter availability" value={stock} onChange={setStock} options={[{ value: '', label: 'All stock' }, { value: 'true', label: 'In stock' }, { value: 'false', label: 'Unavailable' }]} />
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      {!groups.length && <p className="glass rounded-2xl p-6">No matching items.</p>}
      {groups.slice(0, limit).map((g) => <section key={JSON.stringify([g.category, g.name, g.origin])} className="glass rounded-3xl p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1"><h2 className="break-words text-lg font-bold">{g.name}</h2><p className="text-sm text-content/70">{{ BAR: 'Bar', FOOD: 'Food', BEVERAGES: 'Soft Drinks', TOBACCO: 'Tobacco' }[g.type]} · {g.category}{g.origin !== 'NOT_APPLICABLE' && ` · ${g.origin === 'LOCAL' ? 'Domestic' : 'Imported'}`}{!availableCategory(g.category) && ' · Category off'}</p></div>
          <button className="btn-ghost !w-auto !text-sm" disabled={busy} onClick={() => open(g, true)}>＋ Size</button>
          {g.variants.length > 1 && <button className="btn-ghost !w-auto !text-sm" disabled={busy} onClick={() => run(() => staffApi.post('/admin/menu/availability', { ids: g.variants.map((m) => m.id), active: !g.variants.some((m) => m.active) }))}>{g.variants.some((m) => m.active) ? 'All sizes off' : 'All sizes on'}</button>}
        </div>
        <div className="space-y-2">{g.variants.map((m) => <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-tint/5 p-3">
          <div className="min-w-0 flex-1"><div className="font-semibold">{m.size || 'Standard serving'} · {rupees(m.price)} · Position {m.sortOrder ?? 0}</div>{m.priceNote && <p className="mt-1 text-xs text-amber-glow">{m.priceNote}</p>}<div className={`text-xs ${m.active && availableCategory(m.category) ? 'text-mint' : 'text-content/60'}`}>{!m.active ? 'Out of stock' : !availableCategory(m.category) ? 'Unavailable — category off' : 'In stock'}</div></div>
          <button className="min-h-[44px] rounded-xl bg-tint/10 px-3 font-medium transition hover:bg-accent/15 hover:text-accent" disabled={busy} onClick={() => open(m)}>Edit</button>
          <button className={`min-h-[44px] rounded-xl px-3 text-sm font-bold transition ${m.active ? 'bg-rose-glow/15 text-rose-glow hover:bg-rose-600 hover:text-white' : 'bg-mint/15 text-mint hover:bg-emerald-600 hover:text-white'}`} disabled={busy} onClick={() => run(() => staffApi.patch(`/admin/menu/${m.id}`, { active: !m.active }))}>{m.active ? 'Stock off' : 'Stock on'}</button>
        </div>)}</div>
      </section>)}
    </div>
    {groups.length > limit && (
      <div className="mt-5 flex flex-col items-center gap-2">
        <p className="text-xs font-medium text-content/65">Showing {Math.min(limit, groups.length)} of {groups.length} items</p>
        <button type="button" className="btn-ghost !w-auto !px-5 !text-sm" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
          Load more ({Math.min(PAGE_SIZE, groups.length - limit)} more)
        </button>
      </div>
    )}
    <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add item / serving size' : 'Edit serving'}>
      <div className="space-y-4">
        <div><span className="mb-1 block">Type</span><Select ariaLabel="Item type" value={form.type} onChange={(v) => setForm((f) => ({ ...f, type: v, category: categories.find((c) => c.type === v)?.name || '', origin: 'NOT_APPLICABLE' }))} options={[{ value: 'BAR', label: 'Bar' }, { value: 'FOOD', label: 'Food' }, { value: 'BEVERAGES', label: 'Soft Drinks' }, { value: 'TOBACCO', label: 'Tobacco' }]} /></div>
        {form.type === 'BAR' && <div><span className="mb-1 block">Origin</span><Select ariaLabel="Item origin" value={form.origin} onChange={(v) => change('origin', v)} options={[{ value: 'LOCAL', label: 'Domestic' }, { value: 'IMPORTED', label: 'Imported' }, { value: 'NOT_APPLICABLE', label: 'Not applicable (mixed drinks / mixers)' }]} /></div>}
        <label className="block">Item / brand (required)<input className="input mt-1" placeholder="e.g. Blenders Pride" maxLength={60} value={form.name} onChange={(e) => change('name', e.target.value)} /></label>
        <div><span className="mb-1 block">Category</span><Select ariaLabel="Category" value={form.category} onChange={(v) => change('category', v)} options={categories.filter((c) => c.type === form.type).map((c) => ({ value: c.name, label: c.name + (c.active ? '' : ' (off)') }))} /></div>
        <label className="block">Description (optional)<textarea className="input mt-1 min-h-[96px] py-3" maxLength={1000} placeholder="Ingredients, flavour or serving details" value={form.description || ''} onChange={(e) => change('description', e.target.value)} /></label>
        <label className="block">Serving size<input className="input mt-1" list="serving-sizes" placeholder="e.g. 60 ml, Glass or Plate" maxLength={30} value={form.size} onChange={(e) => change('size', e.target.value)} /><datalist id="serving-sizes">{SIZES.map((s) => <option key={s} value={s} />)}</datalist><span className="text-xs text-content/65">Choose a suggestion or enter your own. Blank means standard serving.</span></label>
        <label className="block">Display order<input className="input mt-1" type="number" min="0" max="100000" step="1" value={form.sortOrder ?? '0'} onChange={(e) => change('sortOrder', e.target.value)} /><span className="text-xs text-content/65">Smaller numbers appear first. A product uses its lowest serving position; sizes also follow this order. Set category order under Categories.</span></label>
        <label className="block">Price (₹, required)<input className="input mt-1" inputMode="decimal" placeholder="0.00" value={form.price} onChange={(e) => change('price', e.target.value)} /></label>
        <button className="btn-primary" disabled={busy || !valid} onClick={save}>{busy ? 'Saving…' : 'Save serving'}</button>
      </div>
    </Sheet>
    <ErrorToast message={err} onDone={() => setErr('')} />
  </div>;
}
