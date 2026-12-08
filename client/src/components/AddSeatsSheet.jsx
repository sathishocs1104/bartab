import { useEffect, useRef, useState } from 'react';
import { staffApi } from '../lib/api.js';
import { Sheet } from './ui.jsx';

export default function AddSeatsSheet({ open, onClose, bookingId, online, onSaved }) {
  const [tables, setTables] = useState(null);
  const [selected, setSelected] = useState({});
  const [guests, setGuests] = useState('1');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setTables(null); setSelected({}); setGuests('1'); setError('');
    staffApi.get('/staff/tables').then(r => { if (active) setTables(r.tables); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [open, bookingId]);
  const groups = Object.entries(selected).filter(([, seats]) => seats.length).map(([tableId, seats]) => ({ tableId, seats }));
  const count = groups.reduce((n, g) => n + g.seats.length, 0);
  const valid = Number.isInteger(Number(guests)) && Number(guests) > 0 && Number(guests) <= Math.min(count, 200);
  const toggle = (id, seat) => setSelected(prev => ({ ...prev, [id]: (prev[id] || []).includes(seat) ? prev[id].filter(n => n !== seat) : [...(prev[id] || []), seat] }));
  const save = async () => {
    if (saving.current || !valid || !online) return;
    saving.current = true; setBusy(true); setError('');
    try {
      await staffApi.post(`/staff/bookings/${bookingId}/seats`, { groups, additionalGuests: Number(guests) });
      onSaved(); onClose();
    } catch (e) {
      setError(e.message);
      try { const r = await staffApi.get('/staff/tables'); setTables(r.tables); setSelected({}); } catch {}
    } finally { saving.current = false; setBusy(false); }
  };
  const available = tables?.filter(t => new Set(t.bookings.flatMap(b => b.seats)).size < t.seats);
  return <Sheet open={open} wide onClose={() => { if (!saving.current) onClose(); }} title="Add table / seats"
    footer={<div className="space-y-2">
      <p aria-live="polite" className="text-center text-xs font-medium text-content/60">{count ? `${count} seat${count === 1 ? '' : 's'} selected across ${groups.length} table${groups.length === 1 ? '' : 's'}` : 'Select free seats to continue'}</p>
      <button type="button" className="btn-primary !min-h-[48px] !py-2 !text-base" disabled={busy || !online || !valid} onClick={save}>{busy ? 'Adding seats…' : !online ? 'Waiting for connection…' : 'Add to this booking'}</button>
    </div>}>
    <div className="seating-form space-y-3">
      <p className="text-sm leading-relaxed text-content/60">More guests joining? Add their seats to the same order and bill.</p>
      <div className="rounded-2xl border border-accent/25 bg-accent/[0.04] p-3">
        <label className="mb-2 block text-sm font-bold text-content" htmlFor="additional-guests">Additional guests</label>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Fewer guests" className="btn-ghost !h-12 !min-h-[48px] !w-12 shrink-0 !rounded-xl !p-0 !text-xl" disabled={busy || Number(guests) <= 1} onClick={() => setGuests(String(Math.max(1, Number(guests) - 1)))}>−</button>
          <input id="additional-guests" inputMode="numeric" maxLength={3} value={guests} disabled={busy} onChange={e => setGuests(e.target.value.replace(/\D/g, ''))} className="input min-w-0 flex-1 !min-h-[48px] !rounded-xl !text-center !text-base !font-bold" />
          <button type="button" aria-label="More guests" className="btn-ghost !h-12 !min-h-[48px] !w-12 shrink-0 !rounded-xl !p-0 !text-xl" disabled={busy || Number(guests) >= 200} onClick={() => setGuests(String(Math.min(200, Number(guests) + 1)))}>＋</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <h4 className="text-sm font-bold">Choose seats</h4>
        <div className="flex gap-3 text-xs text-content/60"><span>○ Free</span><span className="text-accent">● Selected</span><span className="text-content/35">× Taken</span></div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-glow/10 p-3 text-sm text-rose-glow">{error}</p>}
      {!tables && !error && <p role="status" className="py-6 text-center text-sm text-content/60">Loading available seats…</p>}
      {available?.length === 0 && <p className="rounded-2xl bg-tint/5 p-6 text-center text-sm text-content/60">No free seats available right now.</p>}
      <div className="grid items-start gap-3 md:grid-cols-2">
        {available?.map(t => {
          const taken = new Set(t.bookings.flatMap(b => b.seats));
          const picked = selected[t.id] || [];
          return <div key={t.id} className="seat-panel min-w-0 rounded-2xl border border-line/10 bg-tint/[0.03] p-3">
            <div className="mb-3 flex items-center justify-between gap-2"><span className="text-sm font-bold">{t.name}</span><span className={`text-xs font-medium ${picked.length ? 'text-accent' : 'text-content/55'}`}>{picked.length ? `${picked.length} selected` : `${t.seats - taken.size} free`}</span></div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-1.5">{Array.from({ length: t.seats }, (_, i) => i + 1).map(n => <button key={n} type="button" aria-label={`${t.name} seat ${n}${taken.has(n) ? ', taken' : ''}`} aria-pressed={picked.includes(n)} disabled={busy || taken.has(n)} onClick={() => toggle(t.id, n)} className={`seat-choice grid min-h-[44px] min-w-[44px] place-items-center rounded-xl text-base font-bold transition active:scale-95 ${taken.has(n) ? 'bg-tint/[0.03] text-content/20 line-through' : picked.includes(n) ? 'bg-accent text-white' : 'bg-tint/[0.08] text-content/80'}`}>{n}</button>)}</div>
          </div>;
        })}
      </div>
      {count > 0 && !valid && <p className="text-xs text-rose-glow">Enter 1–200 guests and choose at least one free seat per guest.</p>}
    </div>
  </Sheet>;
}
