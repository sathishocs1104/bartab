import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';
import CodeScanner from '../../components/CodeScanner.jsx';

const Count = ({ n, label, cls }) => n > 0 && <span className={`chip ${cls}`}>{n} {label}</span>;

export default function Tables() {
  const nav = useNavigate();
  const [tables, setTables] = useState(null);
  const [scan, setScan] = useState(false);
  const [seating, setSeating] = useState(null); // table being seated
  const [picked, setPicked] = useState([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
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

  const openSeating = (t) => { setSeating(t); setPicked([]); setName(''); setPhone(''); };
  const takenSeats = (t) => t.bookings.flatMap((b) => b.seats);
  const toggleSeat = (n) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n].sort((a, b) => a - b)));

  const seatGuests = async () => {
    setBusy(true);
    try {
      const r = await staffApi.post(`/staff/tables/${seating.id}/bookings`, { seats: picked, customerName: name.trim() || undefined, customerPhone: phone.trim() || undefined });
      nav(`/staff/booking/${r.id}`);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <div>
      <PageHeader title="Tables" subtitle="Seat guests, take the order, show the QR.">
        <button className="btn-ghost !w-auto !min-h-[48px] !px-4 !text-base" onClick={() => setScan(true)}>📷 Verify</button>
      </PageHeader>

      {tables?.length === 0 && <div className="glass rounded-4xl p-10 text-center text-white/80">No tables yet. Ask the manager to add tables.</div>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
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
                  <span key={n} className={`grid h-10 w-10 place-items-center rounded-xl text-sm font-bold ${taken.includes(n) ? 'bg-violet-500/30 text-violet-100 ring-1 ring-violet-400/60' : 'bg-white/[0.07] text-white/75'}`}>{n}</span>
                ))}
              </div>

              <div className="mt-4 space-y-2">
                {t.bookings.map((b) => (
                  <Link key={b.id} to={`/staff/booking/${b.id}`} className="block rounded-2xl bg-white/[0.06] p-3 transition active:scale-[.98]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold">Seat {b.seats.join(', ')}{b.customerName ? ` · ${b.customerName}` : ''}</div>
                      <span className="chip border-white/15 text-white/80">{b.session ? (b.session.status === 'BILLING' ? '🧾 Billing' : '● Open') : 'Not scanned'}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Count n={b.draft} label="draft" cls="border-white/20 text-white/90" />
                      <Count n={b.awaitingScan} label="QR waiting" cls="border-violet-400/50 bg-violet-400/10 text-violet-200" />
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

      <Sheet open={!!seating} onClose={() => setSeating(null)} title={seating && `Seat guests · ${seating.name}`}>
        {seating && (
          <div className="space-y-4">
            <div>
              <div className="mb-2 text-sm font-semibold text-white/80">Pick their seat(s)</div>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: seating.seats }, (_, i) => i + 1).map((n) => {
                  const busySeat = takenSeats(seating).includes(n);
                  const on = picked.includes(n);
                  return (
                    <button key={n} disabled={busySeat} onClick={() => toggleSeat(n)} className={`grid h-14 w-14 place-items-center rounded-2xl text-lg font-bold transition active:scale-95 ${busySeat ? 'bg-white/[0.03] text-white/45 line-through' : on ? 'bg-gradient-to-br from-violet-500 to-cyan-400 text-white' : 'bg-white/[0.08] text-white/80'}`}>{n}</button>
                  );
                })}
              </div>
            </div>
            <input className="input" placeholder="Customer name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="input" placeholder="Mobile number (optional)" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <button className="btn-primary" disabled={busy || !picked.length} onClick={seatGuests}>{picked.length ? `Seat on ${picked.length > 1 ? 'seats' : 'seat'} ${picked.join(', ')}` : 'Pick a seat'}</button>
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
