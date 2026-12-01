import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';
import BookingTimer from '../../components/BookingTimer.jsx';
import CodeScanner from '../../components/CodeScanner.jsx';
import Select from '../../components/Select.jsx';

const Count = ({ n, label, cls }) => n > 0 && <span className={`chip ${cls}`}>{n} {label}</span>;

export default function Tables() {
  const nav = useNavigate();
  const [tables, setTables] = useState(null);
  const [scan, setScan] = useState(false);
  const [seating, setSeating] = useState(null); // first table of the party
  const [groups, setGroups] = useState([]); // [{ tableId, seats }]: the party may sit on several tables
  const [partySize, setPartySize] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const normalizedPhone = phone.trim().replace(/[\s-]/g, '');
  const validPhone = /^\+?\d{7,15}$/.test(normalizedPhone);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useLive('tables:update', () => staffApi.get('/staff/tables').then((r) => setTables(r.tables)).catch(() => {}));

  const verify = async (code) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await staffApi.post('/staff/rounds/ack', { code });
      setScan(false); setMsg(`✓ Verified — Table ${r.table}`); setTimeout(() => setMsg(''), 2500);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const openSeating = (t) => { setSeating(t); setGroups([{ tableId: t.id, seats: [] }]); setPartySize(''); setName(''); setPhone(''); };
  const tableOf = (id) => tables.find((x) => x.id === id);
  const freeSeatsOf = (t, mine = []) => Array.from({ length: t.seats }, (_, i) => i + 1).filter((n) => !takenSeats(t).includes(n) || mine.includes(n));
  const pickedCount = groups.reduce((n, g) => n + g.seats.length, 0);
  const toggleIn = (tableId, n) => setGroups((gs) => gs.map((g) => (g.tableId !== tableId ? g : { ...g, seats: g.seats.includes(n) ? g.seats.filter((x) => x !== n) : [...g.seats, n].sort((a, b) => a - b) })));
  const addTable = (id) => id && setGroups((gs) => [...gs, { tableId: id, seats: [] }]);
  const dropTable = (id) => setGroups((gs) => gs.filter((g) => g.tableId !== id));
  // Auto-pick `n` free seats: this table first, then the next tables in order.
  const autoPick = (n) => {
    if (!n) return;
    const order = [seating, ...tables.filter((t) => t.id !== seating.id)];
    let left = n; const next = [];
    for (const t of order) { if (left <= 0) break; const take = freeSeatsOf(t).slice(0, left); if (take.length) { next.push({ tableId: t.id, seats: take }); left -= take.length; } }
    setGroups(next.length ? next : [{ tableId: seating.id, seats: [] }]);
  };
  const takenSeats = (t) => t.bookings.flatMap((b) => b.seats);

  const seatGuests = async () => {
    if (busy || !pickedCount) return;
    if (!validPhone) { setErr('Enter a valid customer mobile number'); return; }
    setBusy(true);
    try {
      const used = groups.filter((g) => g.seats.length);
      const [first, ...rest] = used;
      const r = await staffApi.post(`/staff/tables/${first.tableId}/bookings`, {
        seats: first.seats,
        extraTables: rest.length ? rest : undefined,
        partySize: partySize ? Number(partySize) : undefined,
        customerName: name.trim() || undefined,
        customerPhone: normalizedPhone,
      });
      nav(`/staff/booking/${r.id}`);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <div>
      <PageHeader title="Tables" subtitle="Seat guests, take the order, show the QR.">
        <button className="btn-ghost !w-auto !min-h-[48px] !px-4 !text-base" onClick={() => setScan(true)}>📷 Verify</button>
      </PageHeader>

      {tables?.length === 0 && <div className="glass rounded-4xl p-10 text-center text-content/80">No tables yet. Ask the manager to add tables.</div>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {tables?.map((t) => {
          const taken = takenSeats(t);
          const free = t.seats - taken.length;
          return (
            <div key={t.id} className="glass rounded-4xl p-5 animate-rise">
              <div className="flex items-start justify-between">
                <div className="text-4xl font-black">{t.name}</div>
                <span className={`chip ${free ? 'border-mint/40 bg-mint/10 text-mint' : 'border-amber-glow/50 bg-amber-glow/10 text-amber-glow'}`}>{free ? `${free} free` : 'Full'}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => (
                  <span key={n} className={`grid h-10 w-10 place-items-center rounded-xl text-sm font-bold ${taken.includes(n) ? 'bg-violet-500/30 text-accent ring-1 ring-violet-400/60' : 'bg-tint/[0.07] text-content/75'}`}>{n}</span>
                ))}
              </div>

              <div className="mt-4 space-y-2">
                {[...t.bookings].sort((a, b) => (b.session?.status === 'BILLING') - (a.session?.status === 'BILLING')).map((b) => (
                  <Link key={b.id} to={`/staff/booking/${b.id}`} className={`block rounded-2xl p-3 transition active:scale-[.98] ${b.session?.status === 'BILLING' ? 'border border-amber-glow/70 bg-amber-glow/10 animate-pulseGlow' : 'bg-tint/[0.06]'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold">Seat {b.seats.join(', ')}{b.customerName ? ` · ${b.customerName}` : ''}{b.layout?.length > 1 && <span className="ml-2 chip border-violet-400/50 bg-violet-400/10 text-accent">👥 {b.partySize ? `Party of ${b.partySize} · ` : ''}{b.layout.map((g) => g.table).join(' + ')}</span>}</div>
                      <span className="chip border-line/15 text-content/80">{b.session ? (b.session.status === 'BILLING' ? '🧾 Bill requested' : '● Open') : 'Not scanned'}</span>
                    </div>
                    <div className="mt-2"><BookingTimer startedAt={b.createdAt} /></div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Count n={b.draft} label="draft" cls="border-line/20 text-content/90" />
                      <Count n={b.awaitingScan} label="QR waiting" cls="border-violet-400/50 bg-violet-400/10 text-accent" />
                      {b.session && <>
                        <Count n={b.session.counts.PENDING} label="pending" cls="border-amber-glow/50 bg-amber-glow/10 text-amber-glow" />
                        <Count n={b.session.counts.DISPUTED} label="disputed" cls="border-rose-glow/50 bg-rose-glow/10 text-rose-glow" />
                        <Count n={b.session.counts.VOID_REQUESTED} label="void?" cls="border-sky-glow/50 bg-sky-glow/10 text-sky-glow" />
                        <Count n={b.session.counts.CONFIRMED} label="confirmed" cls="border-mint/40 bg-mint/10 text-mint" />
                      </>}
                    </div>
                  </Link>
                ))}
              </div>
              <button className="btn-primary mt-4 !min-h-[52px]" disabled={!free} onClick={() => openSeating(t)}>＋ Seat guests</button>
            </div>
          );
        })}
      </div>

      <Sheet open={!!seating} onClose={() => setSeating(null)} title="Seat guests"
        footer={<button className="btn-primary !min-h-[48px] !py-2 !text-base" disabled={busy || !pickedCount || !validPhone} onClick={seatGuests}>
          {busy ? 'Seating…' : !pickedCount ? 'Pick seats to continue' : !validPhone ? 'Enter mobile number to continue' : pickedCount ? `Seat guests · ${pickedCount} seat${pickedCount > 1 ? 's' : ''}` : 'Pick seats to continue'}
        </button>}>
        {seating && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input className="input min-w-0 flex-1 !min-h-[44px] !px-3 !text-base" inputMode="numeric" aria-label="Party size" placeholder="Guests (optional)" value={partySize} onChange={(e) => setPartySize(e.target.value.replace(/\D/g, '').slice(0, 3))} />
              <button className="btn-ghost !w-auto shrink-0 !min-h-[44px] !px-3 !py-2 !text-sm" disabled={!partySize} onClick={() => autoPick(Number(partySize))}>Auto-pick</button>
            </div>

            <div className={`grid gap-2 ${groups.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {groups.map((g, idx) => {
                const t = tableOf(g.tableId);
                return (
                  <div key={g.tableId} className="seat-panel min-w-0 rounded-2xl bg-tint/[0.05] p-2">
                    <div className="mb-1 flex min-h-[36px] items-center justify-between gap-1">
                      <div className="flex min-w-0 items-center gap-2 break-words text-sm font-bold"><span className="seat-table-icon grid h-7 w-7 shrink-0 place-items-center rounded-lg text-accent" aria-hidden="true">▦</span>{t.name}</div>
                      {idx > 0 && <button className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xl font-bold text-rose-glow" aria-label={`Remove table ${t.name}`} title="Remove table" onClick={() => dropTable(g.tableId)}>×</button>}
                    </div>
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-1">
                      {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => {
                        const busySeat = takenSeats(t).includes(n);
                        const on = g.seats.includes(n);
                        return <button key={n} disabled={busySeat} aria-label={`${t.name}, seat ${n}`} aria-pressed={on} onClick={() => toggleIn(g.tableId, n)}
                          className={`seat-choice grid min-h-[44px] min-w-[44px] place-items-center rounded-xl text-base font-bold transition active:scale-95 ${busySeat ? 'bg-tint/[0.03] text-content/20 line-through' : on ? 'bg-gradient-to-br from-violet-500 to-cyan-400 text-content' : 'bg-tint/[0.08] text-content/80'}`}>{n}</button>;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {tables.some((t) => !groups.some((g) => g.tableId === t.id) && freeSeatsOf(t).length > 0) && (
              <Select value="" onChange={addTable} placeholder="＋ Another table" ariaLabel="Add another table" className="!min-h-[44px] !py-2 !text-sm"
                options={tables.filter((t) => !groups.some((g) => g.tableId === t.id) && freeSeatsOf(t).length > 0).map((t) => ({ value: t.id, label: t.name, hint: `${freeSeatsOf(t).length} free` }))} />
            )}

            <div className="space-y-2">
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-accent" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="3.5" /><path d="M5 21v-3a7 7 0 0 1 14 0v3" /></svg></span>
                <input className="input !min-h-[44px] !pl-10 !text-base" aria-label="Customer name (optional)" placeholder="Customer name (optional)" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-accent" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M10 5h4M11 18h2" /></svg></span>
                <input className="input !min-h-[44px] !pl-10 !text-base" aria-label="Mobile number (required)" placeholder="Mobile number (required)" type="tel" inputMode="tel" autoComplete="tel" required aria-describedby="booking-phone-help" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <p id="booking-phone-help" className="px-1 text-xs text-content/70">Mobile number is required. Include country code for international numbers.</p>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={scan} onClose={() => setScan(false)} title="Verify customer's confirmed order">
        <CodeScanner busy={busy} onCode={verify} />
      </Sheet>
      {msg && <div className="fixed inset-x-0 top-6 z-[80] mx-auto w-fit max-w-[92vw] rounded-full bg-mint px-5 py-3 font-bold text-[#04140d] shadow-xl animate-rise">{msg}</div>}
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
