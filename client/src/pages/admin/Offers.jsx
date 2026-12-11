import { useEffect, useRef, useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { PageHeader, Sheet } from '../../components/ui.jsx';
import OfferCard from '../../components/OfferCard.jsx';
import OfferMenuPicker from '../../components/OfferMenuPicker.jsx';
import OfferSchedule, { prettyTime } from '../../components/OfferSchedule.jsx';
import Select from '../../components/Select.jsx';
import { offerStatus } from '../../lib/offerDisplay.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STATUS_OPTIONS = [
  { value: '', label: 'Any status' },
  { value: 'live', label: 'Running' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'paused', label: 'Paused' },
  { value: 'ended', label: 'Ended' },
];
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const fresh = () => ({ name: '', kind: 'PERCENT', percent: 20, buyQty: 1, freeQty: 1, active: true, startDate: today(), endDate: today(), weekdays: [0, 1, 2, 3, 4, 5, 6], allDay: false, startTime: '16:00', endTime: '19:00', scope: 'CATEGORIES', menuItemIds: [], categories: [] });

export default function Offers() {
  const [offers, setOffers] = useState([]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  const [catalog, setCatalog] = useState({ menu: [], categories: [] });
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [range, setRange] = useState(false);
  const [step, setStep] = useState(0);
  const stepTitle = useRef(null);
  const [busy, setBusy] = useState(false);
  const [fStatus, setFStatus] = useState('live');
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
    setEditing(offer || null); setStep(0);
    setForm(offer ? Object.fromEntries(Object.keys(fresh()).map(key => [key, offer[key] ?? fresh()[key]])) : fresh());
    setRange(!!offer && offer.startDate !== offer.endDate); setError('');
  };
  const change = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const selectedNames = form ? (form.scope === 'CATEGORIES' ? form.categories : form.menuItemIds.map(id => {
    const item = catalog.menu.find(item => item.id === id);
    return item ? `${item.name} (${item.size || 'Standard'})` : 'Unavailable menu item';
  })) : [];
  const discountLabel = form?.kind === 'BOGO' ? `Buy ${form.buyQty} Get ${form.freeQty} free` : `${form?.percent}% off`;
  const suggestedName = `${discountLabel} · ${selectedNames[0] || 'Happy hours'}${selectedNames.length > 1 ? ` + ${selectedNames.length - 1} more` : ''}`.slice(0, 80);
  const goTo = next => {
    setError(''); setStep(next);
    requestAnimationFrame(() => { stepTitle.current?.focus(); stepTitle.current?.scrollIntoView({ block: 'start' }); });
  };
  const validateStep = current => {
    if (current === 0 && form.kind === 'PERCENT' && (!Number.isInteger(Number(form.percent)) || Number(form.percent) < 1 || Number(form.percent) > 100)) return 'Enter a discount from 1% to 100%.';
    if (current === 0 && form.kind === 'BOGO' && (![form.buyQty, form.freeQty].every(v => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 49) || Number(form.buyQty) + Number(form.freeQty) > 50)) return 'Enter whole quantities of at least 1, with a combined total of 50 or fewer.';
    if (current === 1 && !selectedNames.length) return 'Choose at least one category or item for this offer.';
    if (current === 2) {
      if (!form.startDate || (range && (!form.endDate || form.endDate < form.startDate))) return 'Choose a start date and an end date on or after it.';
      if (range && !form.weekdays.length) return 'Choose at least one day for this offer.';
      if (!form.allDay && form.startTime === form.endTime) return 'Choose a different end time, or select All day.';
    }
    return '';
  };
  const save = async event => {
    event.preventDefault();
    if (working.current) return;
    if (step < 3) {
      const message = validateStep(step);
      if (message) { setError(message); return; }
      goTo(step + 1); return;
    }
    for (let current = 0; current < 3; current++) {
      const message = validateStep(current);
      if (message) { goTo(current); setError(message); return; }
    }
    working.current = true; setBusy(true); setError(''); setSuccess('');
    try {
      const data = { ...form, buyQty: Number(form.buyQty), freeQty: Number(form.freeQty), name: form.name.trim() || suggestedName, menuItemIds: form.scope === 'ITEMS' ? form.menuItemIds : [], categories: form.scope === 'CATEGORIES' ? form.categories : [], percent: form.kind === 'BOGO' ? 0 : Number(form.percent), endDate: range ? form.endDate : form.startDate, weekdays: range ? form.weekdays : [0,1,2,3,4,5,6] };
      if (editing) await staffApi.patch(`/admin/offers/${editing.id}`, { ...data, version: editing.version });
      else await staffApi.post('/admin/offers', data);
      setForm(null); setSuccess(data.active ? 'Offer saved. It will apply automatically during the hours you chose.' : 'Offer saved as paused. Enable it when you’re ready.');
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
  const filteredOffers = fStatus
    ? offers.filter(offer => offerStatus(offer, now).tone === fStatus)
    : offers;
  const activeStatusLabel = STATUS_OPTIONS.find(o => o.value === fStatus)?.label;
  return <div>
    <PageHeader title="Offers" subtitle="Choose an offer, choose the menu, and set the hours. We’ll apply it automatically." />
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-content/70">All dates and times use India time (IST).</p>
      <div className="flex flex-wrap items-center gap-2">
        <Select ariaLabel="Status" value={fStatus} onChange={setFStatus} className="!w-auto min-w-[160px]" options={STATUS_OPTIONS} />
        <button type="button" className="btn-primary !w-auto" onClick={() => open(null)}>＋ Create offer</button>
      </div>
    </div>
    {error && !form && <p role="alert" className="mb-4 rounded-xl bg-rose-glow/10 p-3 text-rose-glow">{error}</p>}
    {success && <p role="status" className="mb-4 rounded-xl bg-mint/10 p-3 text-mint">{success}</p>}
    {loading ? <p role="status">Loading offers…</p> : !offers.length ? <div className="glass rounded-2xl p-6 text-center text-content/65">No offers yet. Start with a discount or a Buy X Get Y free offer.</div> : !filteredOffers.length ? <div className="glass rounded-2xl p-6 text-center text-content/65">No {activeStatusLabel?.toLowerCase() || 'matching'} offers. <button type="button" className="font-semibold text-accent underline" onClick={() => setFStatus('')}>Show all offers</button></div> : <div className="grid gap-4 md:grid-cols-2">
      {filteredOffers.map(offer => <OfferCard key={offer.id} offer={offer} catalog={catalog} now={now} busy={busy} onEdit={open} onToggle={toggleActive} />)}
    </div>}
    <Sheet open={!!form} onClose={() => { if (!busy) setForm(null); }} title={editing ? 'Edit offer' : 'Create offer'} footer={<div className="flex gap-2">{step > 0 && <button type="button" className="btn-ghost !w-auto px-5" disabled={busy} onClick={() => goTo(step - 1)}>Back</button>}<button type="submit" form="offer-form" className="btn-primary flex-1" disabled={busy}>{busy ? 'Saving…' : step < 3 ? ['Next: Choose menu', 'Next: Set date & time', 'Review offer'][step] : editing ? 'Save changes' : form?.active ? 'Create offer' : 'Save paused offer'}</button></div>}>
      {form && <form id="offer-form" onSubmit={save} className="space-y-4">
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div>
            <p className="text-xs font-semibold text-accent">Step {step + 1} of 4 · {['Offer', 'Menu', 'Date & time', 'Review'][step]}</p>
            <div className="my-3 flex gap-1.5" aria-hidden="true">{[0, 1, 2, 3].map(value => <span key={value} className={`h-1.5 flex-1 rounded-full ${value <= step ? 'bg-accent' : 'bg-tint/10'}`} />)}</div>
            <h2 ref={stepTitle} tabIndex={-1} className="text-xl font-bold outline-none">{['What’s the offer?', 'Which menu items?', 'When should it run?', 'Does everything look right?'][step]}</h2>
          </div>
          {step === 0 && <>
            <p className="text-sm text-content/65">Choose what your customers get.</p>
            <div className="grid gap-3">{[['PERCENT', 'Discount on the price', 'For example, 20% off selected drinks'], ['BOGO', 'Buy X Get Y free', 'Choose how many items to buy and how many are free']].map(([kind, title, hint]) => <button key={kind} type="button" aria-pressed={form.kind === kind} onClick={() => setForm(prev => ({ ...prev, kind, percent: Number(prev.percent) > 0 ? prev.percent : 20 }))} className={`rounded-2xl border p-4 text-left ${form.kind === kind ? 'border-accent bg-accent/10' : 'border-line/20 bg-tint/5'}`}><span className="block font-bold">{form.kind === kind ? '✓ ' : ''}{title}</span><span className="mt-1 block text-sm text-content/65">{hint}</span></button>)}</div>
            {form.kind === 'PERCENT' ? <div className="space-y-3">
              <p className="text-sm font-semibold">How much discount?</p>
              <div className="grid grid-cols-4 gap-2">{[10, 20, 25, 50].map(percent => <button key={percent} type="button" aria-pressed={Number(form.percent) === percent} onClick={() => change('percent', percent)} className={`min-h-[52px] rounded-xl border text-lg font-bold ${Number(form.percent) === percent ? 'border-accent bg-accent/10 text-accent' : 'border-line/20'}`}>{percent}%</button>)}</div>
              <label className="block text-sm font-semibold">Or enter another percentage<input required type="number" inputMode="numeric" min="1" max="100" step="1" className="input mt-1 !text-base" value={form.percent} onChange={e => change('percent', e.target.value)} /></label>
              {Number(form.percent) > 0 && Number(form.percent) <= 100 && <p className="rounded-xl bg-accent/10 p-3 text-sm">A ₹100 item becomes <strong>₹{Number((100 - Number(form.percent)).toFixed(2))}</strong> before taxes.</p>}
            </div> : <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">{[['buyQty', 'Buy (X)'], ['freeQty', 'Get free (Y)']].map(([key, label]) => <label key={key} className="space-y-1.5 text-sm font-bold"><span>{label}</span><input className="input !min-h-[48px] !text-base" type="number" min="1" max="49" step="1" value={form[key]} onChange={e => change(key, e.target.value)} /></label>)}</div>
              {!validateStep(0) && <div className="space-y-2 rounded-xl bg-accent/10 p-3 text-sm leading-relaxed">
                <p>• Add {Number(form.buyQty) + Number(form.freeQty)} items to the same order round.</p>
                <p>• Pay for {form.buyQty} items; {form.freeQty} items are free.</p>
                <p>• All items must be the same menu item and size.</p>
                <p>• Each complete group of {Number(form.buyQty) + Number(form.freeQty)} gets this offer. Extra items are charged at the regular price.</p>
                <p>• Example: {Number(form.buyQty) + Number(form.freeQty) + 1} items → {form.freeQty} free, pay for {Number(form.buyQty) + 1}.</p>
              </div>}
            </div>}
          </>}
          {step === 1 && <OfferMenuPicker catalog={catalog} scope={form.scope} selected={form[form.scope === 'ITEMS' ? 'menuItemIds' : 'categories']}
            onScopeChange={scope => change('scope', scope)}
            onChange={values => change(form.scope === 'ITEMS' ? 'menuItemIds' : 'categories', values)} />}
          {step === 2 && <OfferSchedule form={form} setForm={setForm} range={range} setRange={setRange} />}
          {step === 3 && <>
            <div className="overflow-hidden rounded-2xl border border-line/20">
              <div className="flex items-center justify-between gap-3 bg-accent/10 p-4"><p className="text-xl font-bold text-accent">{discountLabel}</p><button type="button" className="min-h-[44px] px-2 text-sm font-semibold text-accent" onClick={() => goTo(0)}>Change<span className="sr-only"> offer</span></button></div>
              <div className="border-t border-line/10 p-4"><div className="flex items-center justify-between"><h3 className="font-semibold">On this menu</h3><button type="button" className="min-h-[44px] px-2 text-sm font-semibold text-accent" onClick={() => goTo(1)}>Change<span className="sr-only"> menu</span></button></div><ul className="max-h-48 overflow-y-auto space-y-1 text-sm text-content/75">{selectedNames.map((name, index) => <li key={index}>{name}</li>)}</ul>{form.scope === 'CATEGORIES' && <p className="mt-2 text-xs text-content/65">Includes all items and sizes in these categories.</p>}</div>
              <div className="border-t border-line/10 p-4"><div className="flex items-center justify-between"><h3 className="font-semibold">During these hours</h3><button type="button" className="min-h-[44px] px-2 text-sm font-semibold text-accent" onClick={() => goTo(2)}>Change<span className="sr-only"> date and time</span></button></div><p className="text-sm">{new Date(`${form.startDate}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}{range && ` – ${new Date(`${form.endDate}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`}</p>{range && <p className="mt-1 text-sm">{form.weekdays.length === 7 ? 'Every day' : DAYS.filter((_, day) => form.weekdays.includes(day)).join(', ')}</p>}<p className="mt-1 text-sm">{form.allDay ? 'All day' : `${prettyTime(form.startTime)} – ${prettyTime(form.endTime)}${form.endTime < form.startTime ? ' (next day)' : ''}`} · IST</p></div>
            </div>
            <label className="block text-sm font-semibold">Offer name <span className="font-normal text-content/65">(optional)</span><input maxLength={80} className="input mt-1 !text-base" placeholder={suggestedName} value={form.name} onChange={e => change('name', e.target.value)} /><span className="mt-1 block text-xs font-normal text-content/65">Leave blank to use “{suggestedName}”.</span></label>
            <label className="flex min-h-[64px] items-center gap-3 rounded-xl border border-line/20 p-3"><input type="checkbox" className="h-5 w-5 shrink-0 accent-violet-600" checked={form.active} onChange={e => change('active', e.target.checked)} /><span><span className="block text-sm font-semibold">Run automatically at the chosen time</span><span className="block text-xs text-content/65">{form.active ? 'You can pause this offer anytime.' : 'Saved as paused. Enable it from the offers list later.'}</span></span></label>
            <p className="text-xs leading-relaxed text-content/65">If offers overlap, customers get the best eligible offer. Orders already confirmed keep their original prices.</p>
          </>}
        </fieldset>
        {error && <p role="alert" className="rounded-xl bg-rose-glow/10 p-3 text-sm text-rose-glow">{error}</p>}
      </form>}
    </Sheet>
  </div>;
}
