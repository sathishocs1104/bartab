import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, Sheet } from '../../components/ui.jsx';
import { TableIllustration } from '../../components/TableArt.jsx';
import BookingTimer from '../../components/BookingTimer.jsx';
import Select from '../../components/Select.jsx';
import { occupiedSeats, freeSeats, pickGuestSeats, normalizeGuestPhone } from '../../lib/seating.js';

const Count = ({ n, label, cls }) => n > 0 && <span className={`chip ${cls}`}>{n} {label}</span>;

function SessionPages({ table, children }) {
  const rail = useRef(null);
  const multiple = table.bookings.length > 1;
  const move = (direction) => {
    const el = rail.current;
    const card = el?.firstElementChild;
    if (card) el.scrollBy({ left: direction * (card.getBoundingClientRect().width + 10), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  return <section className="table-session-pages" aria-label={`${table.name} sessions`}>
    <div className="table-session-heading">
      <span>{table.bookings.length} {multiple ? 'sessions · Swipe to view' : 'session'}</span>
      {multiple && <div className="flex gap-1">
        <button type="button" onClick={() => move(-1)} aria-label={`Previous session at ${table.name}`}>‹</button>
        <button type="button" onClick={() => move(1)} aria-label={`Next session at ${table.name}`}>›</button>
      </div>}
    </div>
    <div ref={rail} className={`table-session-rail ${multiple ? 'has-multiple' : ''}`}>{children}</div>
  </section>;
}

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
  useLive('tables:update', () => staffApi.get('/staff/tables').then((r) => setTables(r.tables)).catch(e => setErr(e.message)));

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
    <div className="tables-dashboard">
      <header className="tables-hero"><div><h1>Tables</h1><p>Seat guests and take their order.</p></div><div className="tables-legend" aria-label="Seat status"><span><i />Free</span><span><i className="is-taken" />Occupied</span></div></header>
      {!tables && <p role="status" className="p-5 text-content/65">Loading tables…</p>}

      {tables?.length === 0 && <div className="glass rounded-4xl p-10 text-center text-content/80">No tables yet. Ask the manager to add tables.</div>}

      <div className="tables-grid">
        {tables?.map((t) => {
          const taken = takenSeats(t);
          const free = t.seats - taken.length;
          const availPct = t.seats > 0 ? (free / t.seats) * 100 : 0;
          const ring = availPct >= 70 ? 'mint' : availPct > 30 ? 'amber' : 'coral';
          const pillCls = availPct <= 30
            ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-300'
            : availPct < 70
              ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300';
          const dotCls = availPct <= 30 ? 'bg-rose-500' : availPct < 70 ? 'bg-amber-500' : 'bg-emerald-600';
          return (
            <div key={t.id} className="restaurant-table-card rounded-[24px] border border-white/80 bg-white/95 p-3 shadow-[0_8px_24px_rgba(20,20,50,0.06)] dark:border-line/15 dark:bg-tint/[0.07] sm:p-3.5 animate-rise">
              <div className="restaurant-table-overview flex items-center gap-3">
                <div className={`restaurant-table-art ring-${ring}`} aria-hidden="true">
                  <TableIllustration number={t.name} seats={t.seats} round={t.seats <= 4} ring={ring} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="restaurant-table-title flex flex-wrap items-center justify-between gap-2">
                    <div className="table-name min-w-0 break-words text-xl font-black tracking-tight sm:text-2xl">{t.name}</div>
                    <span className={`table-availability inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold ${pillCls}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${dotCls}`} aria-hidden="true" />
                      {free ? `${free} free` : 'Full'}
                    </span>
                  </div>
                  <div className="restaurant-table-seats mt-1">
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-content/50">Seats</div>
                    <div className="table-seat-list flex flex-wrap gap-1.5" style={{ '--seat-columns': Math.max(1, Math.min(8, t.seats)) }}>
                      {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => {
                        const isTaken = taken.includes(n);
                        return (
                          <div key={n} aria-label={`Seat ${n}: ${isTaken ? 'occupied' : 'free'}`} className="table-seat flex flex-col items-center gap-0.5">
                            <span className={`grid ${t.seats > 5 ? 'h-3.5 w-5' : 'h-4 w-6'} place-items-center rounded-full border bg-gradient-to-b from-white to-slate-100/90 shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:from-ink/90 dark:to-ink/70 ${isTaken ? 'border-violet-300/80' : 'border-emerald-200/80'}`}>
                              <span className={`h-2 w-2 rounded-full ${isTaken ? 'bg-violet-600' : 'bg-emerald-700'}`} aria-hidden="true" />
                            </span>
                            <span className="text-[10px] font-bold leading-none text-slate-600 dark:text-content/75">{n}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <button
                    className="btn-primary table-seat-action mt-2 !min-h-[44px] !rounded-full !bg-gradient-to-r !from-violet-600 !to-indigo-600 !py-1.5 !text-xs !font-bold !shadow-md !shadow-violet-500/25 sm:!text-sm"
                    disabled={!free}
                    onClick={() => openSeating(t)}
                    aria-label={`Seat guests at ${t.name}`}
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                    <span>{free ? '＋ Seat guests' : 'Table full'}</span>
                  </button>
                </div>
              </div>

              {t.bookings.length === 0 && <div className="table-session-empty">No active sessions · Ready for guests</div>}
              {t.bookings.length > 0 && (
                <SessionPages table={t}>
                  {[...t.bookings].sort((a, b) => (b.session?.status === 'BILLING') - (a.session?.status === 'BILLING')).map((b) => (
                    <Link
                      key={b.id}
                      to={`/staff/booking/${b.id}`}
                      className={`table-session-page block rounded-2xl border-[1.5px] p-3 transition-all active:scale-[.98] ${
                        b.session?.status === 'BILLING'
                          ? 'border-amber-400/85 bg-amber-50 shadow-[0_3px_12px_rgba(217,119,6,0.14)] animate-pulseGlow dark:border-amber-400/50 dark:bg-amber-500/15'
                          : b.session
                            ? 'border-[#93C5FD] bg-[#EFF6FF] shadow-[0_3px_12px_rgba(37,99,235,0.10)] hover:border-[#60A5FA] hover:bg-[#E0EDFF] dark:border-sky-400/35 dark:bg-sky-500/12 dark:hover:bg-sky-500/20'
                            : 'border-[#FDE047] bg-[#FEFCE8] shadow-[0_3px_12px_rgba(202,138,4,0.08)] hover:border-[#FACC15] hover:bg-[#FEF9C3] dark:border-amber-400/35 dark:bg-amber-500/10 dark:hover:bg-amber-500/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-bold">
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ring-[3px] ${
                              b.session?.status === 'BILLING'
                                ? 'bg-amber-500 ring-amber-200/80'
                                : b.session
                                  ? 'bg-[#2563EB] ring-blue-200/80 dark:ring-sky-500/30'
                                  : 'bg-[#CA8A04] ring-yellow-200/80 dark:ring-amber-500/30'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="shrink-0 text-content">Seat {b.seats.join(', ')}</span>
                          {b.customerName && <span className="truncate font-semibold text-content/80">· {b.customerName}</span>}
                        </div>
                        <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold shadow-sm ${
                          b.session?.status === 'BILLING'
                            ? 'bg-amber-500 text-white'
                            : b.session
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#CA8A04] text-white'
                        }`}>
                          <span>{b.session?.status === 'BILLING' ? 'Bill' : 'Order'}</span>
                          <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="m9 18 6-6-6-6" />
                          </svg>
                        </span>
                      </div>
                      {b.layout?.length > 1 && (
                        <div className="mt-1.5">
                          <span className="chip border-violet-400/50 bg-white/80 text-accent">👥 {b.partySize ? `Party of ${b.partySize} · ` : ''}{b.layout.map((g) => g.table).join(' + ')}</span>
                        </div>
                      )}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className={`chip font-bold ${
                          b.session?.status === 'BILLING'
                            ? 'border-amber-400/60 bg-white text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                            : b.session
                              ? 'border-emerald-500/35 bg-white text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'border-amber-400/60 bg-white text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                        }`}>
                          {b.session ? (b.session.status === 'BILLING' ? '🧾 Bill requested' : '● Open') : '● Seated'}
                        </span>
                        <div className="table-session-time"><BookingTimer startedAt={b.createdAt} /></div>
                        <Count n={b.draft} label="draft" cls="border-line/20 bg-white/80 text-content/90" />
                        <Count n={b.awaitingScan} label="QR waiting" cls="border-violet-400/50 bg-white/80 text-accent" />
                        {b.session && <>
                          <Count n={b.session.counts.PENDING} label="pending" cls="border-amber-glow/50 bg-white/80 text-amber-glow" />
                          <Count n={b.session.counts.DISPUTED} label="disputed" cls="border-rose-glow/50 bg-white/80 text-rose-glow" />
                          <Count n={b.session.counts.VOID_REQUESTED} label="void?" cls="border-sky-glow/50 bg-white/80 text-sky-glow" />
                          <Count n={b.session.counts.CONFIRMED} label="delivered" cls="border-mint/40 bg-white/80 text-mint" />
                        </>}
                      </div>
                    </Link>
                  ))}
                </SessionPages>
              )}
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
