import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';
import BookingTimer from '../../components/BookingTimer.jsx';
import Select from '../../components/Select.jsx';
import { occupiedSeats, freeSeats, pickGuestSeats, normalizeGuestPhone } from '../../lib/seating.js';

const Count = ({ n, label, cls }) => n > 0 && <span className={`chip ${cls}`}>{n} {label}</span>;

export default function Tables() {
  const nav = useNavigate();
  const [tables, setTables] = useState(null);
  const [seating, setSeating] = useState(null); // first table of the party
  const [groups, setGroups] = useState([]); // [{ tableId, seats }]: the party may sit on several tables
  const [partySize, setPartySize] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const normalizedPhone = normalizeGuestPhone(phone);
  const validPhone = /^\d{10}$/.test(phone);
  const [busy, setBusy] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneInput = useRef(null);
  const inFlight = useRef(false);
  const [err, setErr] = useState('');
  useLive('tables:update', () => staffApi.get('/staff/tables').then((r) => setTables(r.tables)).catch(() => {}));

  const openSeating = (t) => {
    setSeating(t); setGroups([{ tableId: t.id, seats: [] }]); setPartySize('');
    setName(''); setPhone(''); setErr(''); setPhoneTouched(false);
  };
  const tableOf = (id) => tables?.find((x) => x.id === id);
  const freeSeatsOf = freeSeats;
  const takenSeats = occupiedSeats;
  const pickedCount = groups.reduce((n, g) => n + g.seats.length, 0);
  const unavailable = groups.some(group => {
    const table = tableOf(group.tableId);
    return !table || group.seats.some(seat => occupiedSeats(table).includes(seat) || seat > table.seats);
  });
  const targetCount = partySize ? Number(partySize) : pickedCount;
  const countValid = Number.isInteger(targetCount) && targetCount >= 1 && targetCount <= 200;
  const seatsReady = countValid && pickedCount === targetCount && !unavailable;
  const remaining = targetCount - pickedCount;
  const seatMessage = unavailable ? 'A selected seat is no longer available. Choose another seat.'
    : !countValid ? (pickedCount || partySize ? 'Choose between 1 and 200 guests.' : '')
    : remaining > 0 ? `Choose ${remaining} more seat${remaining === 1 ? '' : 's'} for this group.`
    : remaining < 0 ? `Remove ${-remaining} extra seat${remaining === -1 ? '' : 's'} or increase the guest count.` : '';
  const setManualGroups = (next) => { setGroups(next); setErr(''); };
  const toggleIn = (tableId, n) => setManualGroups(groups.map(group => group.tableId !== tableId ? group : { ...group, seats: group.seats.includes(n) ? group.seats.filter(seat => seat !== n) : [...group.seats, n].sort((a, b) => a - b) }));
  const addTable = (id) => id && groups.length < 11 && !groups.some(group => group.tableId === id) && setManualGroups([...groups, { tableId: id, seats: [] }]);
  const dropTable = (id) => setManualGroups(groups.filter(group => group.tableId !== id));
  const assignSeats = (n) => {
    const next = pickGuestSeats(tables, seating.id, n);
    setGroups(next.length ? next : [{ tableId: seating.id, seats: [] }]);
    setErr('');
  };
  const seatGuests = async () => {
    if (inFlight.current) return;
    if (!validPhone) { setPhoneTouched(true); phoneInput.current?.focus(); return; }
    if (!seatsReady) { setErr(unavailable ? 'A selected seat is now occupied. Choose available seats.' : 'Choose one available seat for each guest.'); return; }
    inFlight.current = true; setBusy(true); setErr('');
    try {
      const used = groups.filter((g) => g.seats.length);
      const [first, ...rest] = used;
      const r = await staffApi.post(`/staff/tables/${first.tableId}/bookings`, {
        seats: first.seats,
        extraTables: rest.length ? rest : undefined,
        partySize: pickedCount,
        customerName: name.trim() || undefined,
        customerPhone: normalizedPhone,
      });
      nav(`/staff/booking/${r.id}`);
    } catch (e) { setErr(e.message); }
    inFlight.current = false; setBusy(false);
  };

  return (
    <div>
      <PageHeader title="Tables" subtitle="Seat guests and take their order." />

      {tables?.length === 0 && <div className="glass rounded-4xl p-10 text-center text-content/80">No tables yet. Ask the manager to add tables.</div>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {tables?.map((t) => {
          const taken = takenSeats(t);
          const free = t.seats - taken.length;
          return (
            <div key={t.id} className="glass rounded-4xl p-5 animate-rise">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 break-words text-3xl font-black sm:text-4xl">{t.name}</div>
                <span className={`chip ${free ? 'border-mint/40 bg-mint/10 text-mint' : 'border-amber-glow/50 bg-amber-glow/10 text-amber-glow'}`}>{free ? `${free} free` : 'Full'}</span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-content/60">
                <span className="mr-1 font-semibold uppercase tracking-wider text-[10px]">Seats</span>
                {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => {
                  const isTaken = taken.includes(n);
                  return (
                    <span
                      key={n}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isTaken
                          ? 'bg-accent/15 text-accent'
                          : 'bg-tint/[0.06] text-content/65'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${isTaken ? 'bg-accent' : 'bg-mint'}`} aria-hidden="true" />
                      {n}
                    </span>
                  );
                })}
              </div>

              <div className="mt-4 space-y-2">
                {[...t.bookings].sort((a, b) => (b.session?.status === 'BILLING') - (a.session?.status === 'BILLING')).map((b) => (
                  <Link key={b.id} to={`/staff/booking/${b.id}`} className={`block rounded-2xl p-3 transition active:scale-[.98] ${b.session?.status === 'BILLING' ? 'border border-amber-glow/70 bg-amber-glow/10 animate-pulseGlow' : 'bg-tint/[0.06]'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 break-words font-bold">Seat {b.seats.join(', ')}{b.customerName ? ` · ${b.customerName}` : ''}{b.layout?.length > 1 && <span className="ml-2 chip border-violet-400/50 bg-violet-400/10 text-accent">👥 {b.partySize ? `Party of ${b.partySize} · ` : ''}{b.layout.map((g) => g.table).join(' + ')}</span>}</div>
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
                        <Count n={b.session.counts.CONFIRMED} label="delivered" cls="border-mint/40 bg-mint/10 text-mint" />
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

      <Sheet open={!!seating} onClose={() => { if (!inFlight.current) setSeating(null); }} title={`Seat guests · ${seating?.name || ''}`}
        footer={<button type="submit" form="seat-guests-form" className="btn-primary !min-h-[48px] !py-2 !text-base" disabled={busy}>
          {busy ? 'Starting order…' : `Start order${pickedCount ? ` · ${pickedCount} guest${pickedCount === 1 ? '' : 's'}` : ''}`}
        </button>}>
        {seating && (
          <form id="seat-guests-form" noValidate onSubmit={(event) => { event.preventDefault(); seatGuests(); }} className="seating-form space-y-3">
            <fieldset disabled={busy} className="min-w-0 space-y-3">
              <div className="guest-contact-fields space-y-3 rounded-2xl border border-accent/25 bg-accent/[0.04] p-3">
                <div>
                  <label htmlFor="guest-name" className="mb-1.5 block text-sm font-bold text-content">Customer name <span className="font-normal text-content/50">· optional</span></label>
                  <input id="guest-name" name="guestName" className="input !min-h-[48px] !rounded-xl !text-base !font-medium" placeholder="Enter customer name" autoComplete="off" autoCapitalize="words" enterKeyHint="next" maxLength={40} value={name} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); phoneInput.current?.focus(); } }} />
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="guest-phone" className="text-sm font-bold text-content">Mobile number <span className="font-normal text-content/50">· required</span></label>
                    {validPhone && <span className="text-xs font-semibold text-mint">✓ 10 digits</span>}
                  </div>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center border-r border-line/20 pr-3 text-sm font-semibold text-content/60">+91</span>
                    <input ref={phoneInput} id="guest-phone" name="guestPhone" className={`input !min-h-[48px] !rounded-xl !pl-[4.5rem] !text-base !font-semibold tracking-wider ${phoneTouched && !validPhone ? '!border-rose-glow' : validPhone ? '!border-mint/50' : ''}`} placeholder="10-digit number" type="tel" inputMode="numeric" maxLength={18} autoComplete="off" enterKeyHint="done" required aria-invalid={phoneTouched && !validPhone} aria-describedby="booking-phone-help" value={phone} onBlur={() => setPhoneTouched(true)} onChange={event => { setPhone(normalizeGuestPhone(event.target.value)); setErr(''); }} />
                  </div>
                  <p id="booking-phone-help" aria-live="polite" className={`mt-1.5 text-xs ${phoneTouched && !validPhone ? 'text-rose-glow' : 'text-content/55'}`}>{phoneTouched && !validPhone ? 'Enter a 10-digit mobile number to start.' : 'One contact number for this group.'}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input id="guest-count" aria-label="Number of guests (optional)" placeholder="No. of guests (optional)" className="input min-w-0 flex-1 !min-h-[44px] !rounded-xl !px-3 !text-base" inputMode="numeric" maxLength={3} value={partySize} onChange={event => { setPartySize(event.target.value.replace(/\D/g, '')); setErr(''); }} />
                <button type="button" className="btn-ghost !min-h-[44px] !w-auto shrink-0 !rounded-xl !px-3 !text-sm" disabled={!partySize || !countValid} onClick={() => assignSeats(Number(partySize))}>Auto-pick</button>
              </div>
              <div className="space-y-2" aria-label="Choose seats">
                {(groups.length ? groups : [{ tableId: seating.id, seats: [] }]).map((g, idx) => {
                  const t = tableOf(g.tableId);
                  if (!t) return null;
                  return <div key={g.tableId} className="seat-panel rounded-2xl p-2">
                    <div className="mb-1 flex min-h-[36px] items-center justify-between gap-1">
                      <div className="min-w-0 text-sm"><span className="font-bold">{t.name}</span><span className="ml-2 break-words text-xs font-medium text-accent" aria-label={`${t.name} selected seats`}>{g.seats.length ? `Seats ${g.seats.join(', ')}` : 'Tap seats below'}</span></div>
                      {idx > 0 && <button type="button" className="min-h-[44px] rounded-lg px-3 text-xs font-semibold text-rose-glow" aria-label={`Remove table ${t.name}`} onClick={() => dropTable(g.tableId)}>Remove</button>}
                    </div>
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-1.5">
                      {Array.from({ length: t.seats }, (_, i) => i + 1).map(n => {
                        const busySeat = takenSeats(t).includes(n);
                        const on = g.seats.includes(n);
                        return <button key={n} type="button" disabled={busySeat} aria-label={`${t.name}, seat ${n}`} aria-pressed={on} onClick={() => toggleIn(g.tableId, n)} className={`seat-choice grid min-h-[44px] min-w-[44px] place-items-center rounded-xl text-base font-bold transition active:scale-95 ${busySeat ? 'bg-tint/[0.03] text-content/20 line-through' : on ? 'bg-accent text-white' : 'bg-tint/[0.08] text-content/80'}`}>{n}</button>;
                      })}
                    </div>
                  </div>;
                })}
                {groups.length < 11 && tables.some(t => !groups.some(g => g.tableId === t.id) && freeSeatsOf(t).length > 0) && <Select value="" onChange={addTable} placeholder="＋ Add another table" ariaLabel="Add another table" className="!min-h-[44px] !py-2 !text-sm" options={tables.filter(t => !groups.some(g => g.tableId === t.id) && freeSeatsOf(t).length > 0).map(t => ({ value: t.id, label: t.name, hint: `${freeSeatsOf(t).length} free` }))} />}
              </div>
              {seatMessage && <p role="status" className="text-xs text-rose-glow">{seatMessage}</p>}


            </fieldset>
            {err && <p role="alert" className="rounded-xl bg-rose-glow/10 p-3 text-sm text-rose-glow">{err}</p>}
          </form>
        )}
      </Sheet>

      <ErrorToast message={seating ? '' : err} onDone={() => setErr('')} />
    </div>
  );
}
