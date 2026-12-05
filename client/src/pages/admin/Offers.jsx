import { useRef, useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { PageHeader, Sheet } from '../../components/ui.jsx';
import Select from '../../components/Select.jsx';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const fresh = () => ({ name: '', kind: 'PERCENT', percent: 50, active: true, startDate: today(), endDate: today(), weekdays: [0, 1, 2, 3, 4, 5, 6], allDay: false, startTime: '16:00', endTime: '19:00', scope: 'CATEGORIES', menuItemIds: [], categories: [] });

export default function Offers() {
  const [offers, setOffers] = useState([]);
  const [catalog, setCatalog] = useState({ menu: [], categories: [] });
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [range, setRange] = useState(false);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const working = useRef(false);
  const load = async () => {
    const [data, menu] = await Promise.all([staffApi.get('/admin/offers'), staffApi.get('/admin/menu')]);
    setOffers(data.offers); setCatalog(menu); setLoading(false);
  };
  useLive('menu:update', () => load().catch(e => { setError(e.message); setLoading(false); }));
  const open = offer => {
    setEditing(offer || null);
    setForm(offer ? Object.fromEntries(Object.keys(fresh()).map(key => [key, offer[key]])) : fresh());
    setRange(!!offer && offer.startDate !== offer.endDate); setSearch(''); setError('');
  };
  const change = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const toggleValue = (key, value) => change(key, form[key].includes(value) ? form[key].filter(v => v !== value) : [...form[key], value]);
  const save = async event => {
    event.preventDefault();
    if (working.current) return;
    if (!form.weekdays.length || !(form.scope === 'ITEMS' ? form.menuItemIds.length : form.categories.length)) { setError('Select at least one day and one item or category.'); return; }
    working.current = true; setBusy(true); setError(''); setSuccess('');
    try {
      const data = { ...form, percent: form.kind === 'BOGO' ? 0 : Number(form.percent), endDate: range ? form.endDate : form.startDate, weekdays: range ? form.weekdays : [0,1,2,3,4,5,6] };
      if (editing) await staffApi.patch(`/admin/offers/${editing.id}`, { ...data, version: editing.version });
      else await staffApi.post('/admin/offers', data);
      setForm(null); setSuccess('Offer saved. Confirmed orders keep their original pricing.');
      await load();
    } catch (e) { setError(e.message); }
    finally { working.current = false; setBusy(false); }
  };
  const toggleActive = async offer => {
    if (working.current) return;
    working.current = true; setBusy(true); setError(''); setSuccess('');
    try { await staffApi.patch(`/admin/offers/${offer.id}`, { active: !offer.active, version: offer.version }); await load(); setSuccess(`Offer ${offer.active ? 'paused' : 'enabled'}.`); }
    catch (e) { setError(e.message); }
    finally { working.current = false; setBusy(false); }
  };
  const options = form?.scope === 'ITEMS'
    ? catalog.menu.map(item => ({ id: item.id, label: `${item.name} · ${item.size || 'Standard'} · ${item.category}` }))
    : catalog.categories.map(category => ({ id: category.name, label: `${category.name} · ${category.type}` }));
  const key = form?.scope === 'ITEMS' ? 'menuItemIds' : 'categories';
  return <div>
    <PageHeader title="Offers" subtitle="Schedule discounts. Waiters see and apply eligible offers automatically." />
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-content/70">All dates and times use India time (IST).</p>
      <button type="button" className="btn-primary !w-auto" onClick={() => open(null)}>＋ Create offer</button>
    </div>
    {error && !form && <p role="alert" className="mb-4 rounded-xl bg-rose-glow/10 p-3 text-rose-glow">{error}</p>}
    {success && <p role="status" className="mb-4 rounded-xl bg-mint/10 p-3 text-mint">{success}</p>}
    {loading ? <p role="status">Loading offers…</p> : !offers.length ? <div className="glass rounded-2xl p-6 text-center text-content/65">No offers yet. Create a date-specific or recurring happy-hour offer.</div> : <div className="grid gap-4 md:grid-cols-2">
      {offers.map(offer => <article key={offer.id} className="glass rounded-2xl p-4">
        <div className="flex items-start justify-between gap-3"><h2 className="text-lg font-bold">{offer.name}</h2><span className={`chip ${offer.active ? 'bg-mint/10 text-mint' : 'bg-tint/10 text-content/60'}`}>{offer.active ? 'Enabled' : 'Paused'}</span></div>
        <p className="mt-2 text-xl font-extrabold text-accent">{offer.kind === 'BOGO' ? 'Buy 1 Get 1' : `${offer.percent}% OFF`}</p>
        <p className="mt-2 text-sm">{offer.startDate}{offer.startDate !== offer.endDate && ` → ${offer.endDate}`}</p>
        <p className="mt-1 text-sm text-content/70">{offer.weekdays.map(day => DAYS[day]).join(', ')} · {offer.allDay ? 'All day' : `${offer.startTime}–${offer.endTime}${offer.endTime < offer.startTime ? ' (next day)' : ''}`} IST</p>
        <p className="mt-2 break-words text-sm text-content/70">{offer.scope === 'CATEGORIES' ? offer.categories.join(', ') : `${offer.menuItemIds.length} selected item sizes`}</p>
        <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" className="btn-ghost !min-h-[44px] !text-sm" disabled={busy} onClick={() => open(offer)}>Edit</button><button type="button" className={`${offer.active ? 'btn-danger' : 'btn-primary'} !min-h-[44px] !text-sm`} disabled={busy} onClick={() => toggleActive(offer)}>{offer.active ? 'Pause offer' : 'Enable offer'}</button></div>
      </article>)}
    </div>}
    <Sheet open={!!form} onClose={() => { if (!busy) setForm(null); }} title={editing ? 'Edit offer' : 'Create offer'} footer={<button type="submit" form="offer-form" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save offer'}</button>}>
      {form && <form id="offer-form" onSubmit={save} className="space-y-4">
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <label className="block text-sm font-semibold">Offer name<input required maxLength={80} className="input mt-1 !text-base" placeholder="Weekday happy hours" value={form.name} onChange={e => change('name', e.target.value)} /></label>
          <div><label className="mb-1 block text-sm font-semibold">Offer type</label><Select ariaLabel="Offer type" value={form.kind} onChange={kind => setForm(prev => ({ ...prev, kind, percent: kind === 'BOGO' ? 0 : 50 }))} options={[{ value: 'PERCENT', label: 'Percentage discount' }, { value: 'BOGO', label: 'Buy 1 Get 1 free' }]} /></div>
          {form.kind === 'PERCENT' ? <label className="block text-sm font-semibold">Discount %<input required type="number" min="1" max="100" step="1" className="input mt-1 !text-base" value={form.percent} onChange={e => change('percent', e.target.value)} /></label> : <p className="rounded-xl bg-accent/10 p-3 text-sm">Same item and size: 2 items → pay for 1. 3 items → pay for 2. Pairs apply within each sent batch.</p>}
          <div className="grid grid-cols-2 gap-2">{[[false, 'Specific date'], [true, 'Date range']].map(([value, label]) => <button key={label} type="button" aria-pressed={range === value} className={`${range === value ? 'btn-primary' : 'btn-ghost'} !min-h-[44px] !text-sm`} onClick={() => setRange(value)}>{label}</button>)}</div>
          <div className={`grid gap-3 ${range ? 'grid-cols-2' : ''}`}>
            <label className="min-w-0 text-sm font-semibold">{range ? 'From' : 'Date'}<input required type="date" className="input mt-1 !px-2 !text-sm" value={form.startDate} onChange={e => setForm(prev => ({ ...prev, startDate: e.target.value, endDate: prev.endDate < e.target.value ? e.target.value : prev.endDate }))} /></label>
            {range && <label className="min-w-0 text-sm font-semibold">Through<input required type="date" min={form.startDate} className="input mt-1 !px-2 !text-sm" value={form.endDate} onChange={e => change('endDate', e.target.value)} /></label>}
          </div>
          {range && <div><p className="mb-2 text-sm font-semibold">Run on these days</p><div className="mb-2 flex flex-wrap gap-2">{[['Every day', [0,1,2,3,4,5,6]], ['Weekdays', [1,2,3,4,5]], ['Weekend', [0,6]]].map(([label, days]) => <button type="button" key={label} className="min-h-[44px] rounded-lg bg-tint/10 px-3 text-xs font-semibold" onClick={() => change('weekdays', days)}>{label}</button>)}</div><div className="grid grid-cols-7 gap-1">{DAYS.map((label, day) => <button key={day} type="button" aria-pressed={form.weekdays.includes(day)} className={`${form.weekdays.includes(day) ? 'btn-primary' : 'btn-ghost'} !min-h-[44px] !rounded-lg !px-0 !text-[10px]`} onClick={() => toggleValue('weekdays', day)}>{label}</button>)}</div></div>}
          <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.allDay} onChange={e => change('allDay', e.target.checked)} className="h-5 w-5 accent-violet-600" />All day</label>
          {!form.allDay && <div className="grid grid-cols-2 gap-3"><label className="min-w-0 text-sm font-semibold">Start time<input required type="time" className="input mt-1 !px-2 !text-base" value={form.startTime} onChange={e => change('startTime', e.target.value)} /></label><label className="min-w-0 text-sm font-semibold">End time<input required type="time" className="input mt-1 !px-2 !text-base" value={form.endTime} onChange={e => change('endTime', e.target.value)} /></label></div>}
          {!form.allDay && form.endTime < form.startTime && <p className="text-xs text-accent">Ends the following morning. Dates and weekdays refer to the evening it starts.</p>}
          <div><label className="mb-1 block text-sm font-semibold">Apply to</label><Select ariaLabel="Apply offer to" value={form.scope} onChange={scope => setForm(prev => ({ ...prev, scope, categories: [], menuItemIds: [] }))} options={[{ value: 'CATEGORIES', label: 'Selected categories (e.g. Beer)' }, { value: 'ITEMS', label: 'Selected items and sizes' }]} /></div>
          <div className="rounded-xl border border-line/20 p-3"><input aria-label="Search eligible items or categories" className="input !min-h-[44px] !text-sm" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} /><p className="my-2 text-xs font-semibold text-accent">{form[key].length} selected</p><div className="max-h-48 overflow-y-auto">{options.filter(option => option.label.toLowerCase().includes(search.toLowerCase())).map(option => <label key={option.id} className="flex min-h-[44px] items-center gap-3 py-2 text-sm"><input type="checkbox" className="h-5 w-5 shrink-0 accent-violet-600" checked={form[key].includes(option.id)} onChange={() => toggleValue(key, option.id)} /><span>{option.label}</span></label>)}</div></div>
          <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5 accent-violet-600" checked={form.active} onChange={e => change('active', e.target.checked)} />Enable this offer</label>
          <p className="text-xs leading-relaxed text-content/65">Best eligible offer only. Pricing locks when the waiter sends the batch. Manual bill discounts exclude already-discounted items. The end time is exclusive.</p>
        </fieldset>
        {error && <p role="alert" className="rounded-xl bg-rose-glow/10 p-3 text-sm text-rose-glow">{error}</p>}
      </form>}
    </Sheet>
  </div>;
}
