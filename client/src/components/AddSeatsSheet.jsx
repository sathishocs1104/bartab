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
  return <Sheet open={open} onClose={() => { if (!saving.current) onClose(); }} title="Add table / seats">
    <p className="mb-4 text-sm text-content/65">Seat additional guests with this party. Orders continue on the same bill.</p>
    {error && <p role="alert" className="mb-3 text-sm text-red-500">{error}</p>}
    {!tables && !error && <p role="status">Loading available seats…</p>}
    {available?.length === 0 && <p className="py-5 text-content/65">No free seats available.</p>}
    <div className="space-y-3">
      {available?.map(t => {
        const taken = new Set(t.bookings.flatMap(b => b.seats));
        return <div key={t.id} className="rounded-2xl border border-line/15 bg-tint/5 p-4">
          <div className="mb-3 flex items-center justify-between"><span className="font-bold">{t.name}</span><span className="text-xs text-content/60">{t.seats - taken.size} free seats</span></div>
          <div className="flex flex-wrap gap-2">{Array.from({ length: t.seats }, (_, i) => i + 1).map(n => <button key={n} type="button" aria-label={`${t.name} seat ${n}`} aria-pressed={selected[t.id]?.includes(n) || false} disabled={busy || taken.has(n)} onClick={() => toggle(t.id, n)} className={`min-h-[44px] min-w-[44px] rounded-xl border text-sm font-bold disabled:opacity-25 ${selected[t.id]?.includes(n) ? 'border-mint bg-mint/20 text-content' : 'border-line/20 bg-tint/5'}`}>{n}</button>)}</div>
        </div>;
      })}
    </div>
    <label className="mt-5 block text-sm font-semibold" htmlFor="additional-guests">Additional guests</label>
    <input id="additional-guests" type="number" min="1" max={Math.min(count || 200, 200)} value={guests} disabled={busy} onChange={e => setGuests(e.target.value)} className="input mt-2 w-full" />
    <p className="my-3 text-sm text-content/60">{count} seats selected · Choose at least one seat per additional guest.</p>
    <button type="button" className="btn-primary w-full" disabled={busy || !online || !valid} onClick={save}>{busy ? 'Adding…' : 'Add to this booking'}</button>
  </Sheet>;
}
