import { usePanelMotion, revealCategory } from '../../lib/motion.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { staffApi } from '../../lib/api.js';
import { categoryIcon, iconFor, layoutLabel, rupees, timeOf } from '../../lib/format.js';
import { useLive, useStaff } from '../../components/StaffContext.jsx';
import { ErrorToast, Sheet, StatusBadge } from '../../components/ui.jsx';
import BookingTimer from '../../components/BookingTimer.jsx';
import CodeScanner from '../../components/CodeScanner.jsx';
import PrintBill, { UpiQr } from '../../components/PrintBill.jsx';

export default function AddItems() {
  const { bookingId } = useParams();
  const nav = useNavigate();
  const { online } = useStaff();
  const [menu, setMenu] = useState([]);
  const [data, setData] = useState(null); // { table, draft, sent, tab }
  const [cat, setCat] = useState(null);
  const [q, setQ] = useState('');
  const [view, setView] = useState('menu'); // phone/tablet: menu | order
  const [pick, setPick] = useState(null);
  const [qty, setQty] = useState(1);
  const [qrToken, setQrToken] = useState(null);
  const [verifying, setVerifying] = useState(null); // the batch whose customer code is being scanned
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [recovery, setRecovery] = useState(null);
  const [qrJoin, setQrJoin] = useState(false); // true = re-showing the tab's join QR (customer lost it)
  const [voiding, setVoiding] = useState(null);
  const [noting, setNoting] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [flash, setFlash] = useState('');

  const loadMenu = useCallback(() => staffApi.get('/menu').then((r) => setMenu(r.menu)).catch((e) => setErr(e.message)), []);
  useLive('menu:update', loadMenu);
  const load = useCallback(() => staffApi.get(`/staff/bookings/${bookingId}`).then(setData).catch((e) => setErr(e.message)), [bookingId]);
  useLive('tables:update', load); // fires on every change: customer scan, confirm, dispute, void...

  // Close the QR sheet the moment the customer has scanned it (round leaves the "sent" list).
  useEffect(() => {
    if (qrToken && !qrJoin && data && !data.sent.some((r) => r.token === qrToken)) {
      setQrToken(null);
      setFlash('✓ Customer received the order');
      navigator.vibrate?.(60);
      setTimeout(() => setFlash(''), 2200);
    }
  }, [data, qrToken, qrJoin]);

  const cats = useMemo(() => [...new Set(menu.map((m) => m.category))], [menu]);
  const activeCat = cats.includes(cat) ? cat : cats[0];
  const menuMotion = usePanelMotion(activeCat);
  const viewMotion = usePanelMotion(view);
  const products = useMemo(() => {
    const groups = new Map();
    for (const m of menu) {
      const key = JSON.stringify([m.category, m.name]);
      if (!groups.has(key)) groups.set(key, { ...m, variants: [] });
      groups.get(key).variants.push(m);
    }
    return [...groups.values()];
  }, [menu]);
  const servings = pick ? menu.filter((m) => m.name === pick.name && m.category === pick.category) : [];
  const selected = pick ? menu.find((m) => m.id === pick.id) : null;
  const selectedLabel = selected ? [selected.name, selected.size].filter(Boolean).join(' · ') : '';

  const tab = data?.tab;
  const billing = tab?.session.status === 'BILLING';
  const needsVerification = !!data?.sent?.length || !!tab?.rounds.some((r) => !r.ackedAt);
  const canAdd = online && !billing;
  const draft = data?.draft;
  const draftTotal = draft ? draft.items.reduce((n, i) => n + i.price * i.qty, 0) : 0;

  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };

  // Only menuItemId + qty are ever sent. Prices are decided by the server.
  const add = () => run(async () => {
    if (!selected) throw new Error('This serving is now out of stock. Choose another size.');
    if (qty >= 10 && !window.confirm(`Add ${qty} × ${selectedLabel}? That is a big quantity.`)) return;
    await staffApi.post(`/staff/bookings/${bookingId}/items`, { menuItemId: selected.id, qty });
    navigator.vibrate?.(40);
    setFlash(`Added ${qty} × ${selectedLabel}`); setTimeout(() => setFlash(''), 1500);
    setPick(null); setQty(1); await load();
  });
  const send = () => run(async () => {
    const r = await staffApi.post(`/staff/bookings/${bookingId}/send`);
    await load();
    if (r.released) {
      setQrToken(null);
      setView('order');
      setFlash('✓ Sent to customer');
      setTimeout(() => setFlash(''), 2200);
    } else { setQrJoin(false); setQrToken(r.token); } // First order opens the customer interface.

  });
  const [paying, setPaying] = useState(false);
  const [payBill, setPayBill] = useState(null); // printable bill, loaded when the payment sheet opens (amount + UPI QR)
  const [showQr, setShowQr] = useState(false);
  const [printId, setPrintId] = useState(null); // session whose bill is being printed
  const [paidNote, setPaidNote] = useState(false); // true right after payment was recorded -> offer the receipt
  useEffect(() => { if (paying && tab) { setShowQr(false); staffApi.get(`/staff/sessions/${tab.session.id}/bill`).then(setPayBill).catch(() => {}); } }, [paying]); // eslint-disable-line react-hooks/exhaustive-deps
  const [escaping, setEscaping] = useState(false);
  const [escReason, setEscReason] = useState('');
  // Verify = the customer's own code, scanned (camera) or typed. Bound to this batch: another batch's code is refused.
  const verifyWithCode = (code) => { if (!busy) run(async () => { await staffApi.post('/staff/rounds/ack', { code, roundId: verifying.id }); setVerifying(null); setFlash('✓ Batch verified'); setTimeout(() => setFlash(''), 1800); await load(); }); };
  const markEscaped = () => run(async () => { await staffApi.post(`/staff/sessions/${tab.session.id}/escaped`, { reason: escReason.trim() }); nav('/staff'); });
  const closeTab = (method) => run(async () => {
    const id = tab.session.id;
    await staffApi.post(`/staff/sessions/${id}/close`, { method });
    setPaying(false); setPaidNote(true); setPrintId(id); // offer the receipt before leaving the screen
  });
  const cancelBooking = () => { if (window.confirm('Cancel this booking?')) run(async () => { await staffApi.post(`/staff/bookings/${bookingId}/cancel`); nav('/staff'); }); };
  const submitVoid = () => run(async () => { await staffApi.post(`/staff/items/${voiding.id}/request-void`, { reason: text }); setVoiding(null); setText(''); });
  const submitNote = () => run(async () => { await staffApi.post(`/staff/items/${noting.id}/note`, { note: text }); setNoting(null); setText(''); await load(); });

  const MenuPane = (
    <div>
      <input className="input mb-3 !min-h-[48px] !text-base" placeholder="🔎 Search menu…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="category-rail -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden">
        {cats.map((c) => (
          <button key={c} aria-pressed={c === activeCat} onClick={(e) => { setCat(c); revealCategory(e.currentTarget); }} className={`chip min-h-[48px] shrink-0 px-5 text-base ${c === activeCat ? 'border-transparent bg-gradient-to-br from-violet-500 to-cyan-400 text-content' : 'border-line/10 bg-tint/5 text-content/90'}`}>
            {categoryIcon(c)} {c}
          </button>
        ))}
      </div>
      <div ref={menuMotion} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4">
        {products.filter((m) => (q.trim() ? `${m.name} ${m.category} ${m.variants.map((v) => v.size).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()) : m.category === activeCat)).map((m) => (
          <button key={m.id} disabled={!canAdd} onClick={() => { setPick({ ...m, id: m.variants.length === 1 ? m.variants[0].id : null }); setQty(1); }} className="glass flex min-h-[88px] w-full items-center gap-3 rounded-2xl p-4 text-left transition active:scale-[.98] disabled:opacity-40">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/10 text-3xl">{iconFor(m.name, m.category)}</span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 block break-words text-base font-semibold leading-tight">{m.name}</span>
              <span className="block font-bold text-sky-glow">{m.variants.length > 1 ? `From ${rupees(Math.min(...m.variants.map((v) => v.price)))} · ${m.variants.length} sizes` : `${m.size || 'Standard'} · ${rupees(m.price)}`}</span>
            </span>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 text-2xl font-bold">+</span>
          </button>
        ))}
        {menu.length === 0 && <div className="glass rounded-2xl p-6 text-center text-content/75 sm:col-span-2">No items are in stock. Ask the manager to update availability.</div>}
      </div>
    </div>
  );

  const OrderPane = (
    <div className="space-y-5">
      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-widest text-content/70">New order (not sent)</h2>
        {!draft && <div className="glass rounded-3xl p-6 text-center text-content/75">Pick items from the menu</div>}
        {draft && (
          <div className="glass space-y-2 rounded-3xl border border-violet-400/30 p-4">
            {draft.items.map((i) => (
              <div key={i.id} className="flex items-center gap-3">
                <div className="text-2xl">{iconFor(i.name)}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold leading-tight">{i.qty} × {i.name}</div>
                  {i.waiterNote && <div className="text-sm text-content/80">📝 {i.waiterNote}</div>}
                </div>
                <div className="font-bold">{rupees(i.price * i.qty)}</div>
                <button className="grid h-12 w-12 place-items-center rounded-xl bg-tint/10" onClick={() => { setNoting(i); setText(i.waiterNote || ''); }} aria-label="Note">📝</button>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-line/10 pt-3 text-lg font-extrabold"><span>Total</span><span>{rupees(draftTotal)}</span></div>
            <button className="btn-primary" disabled={busy || !online} onClick={send}>{tab ? '📲 Send to customer' : '📲 Send & show QR'}</button>
          </div>
        )}
      </section>

      {data?.sent.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-widest text-content/70">Waiting for customer to scan</h2>
          {data.sent.map((r) => (
            <button key={r.id} onClick={() => { setQrJoin(false); setQrToken(r.token); }} className="glass flex w-full items-center gap-3 rounded-3xl border border-violet-400/40 p-4 text-left">
              <span className="text-3xl">📲</span>
              <span className="flex-1 font-bold">{r.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</span>
              <span className="chip border-violet-400/40 text-accent">Show QR</span>
            </button>
          ))}
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-widest text-content/70">Live tab {tab && `· ${rupees(tab.totals.confirmedTotal)} confirmed`}</h2>
        {!tab && <div className="glass rounded-3xl p-6 text-center text-content/75">No tab yet — it opens when the customer scans the first QR.</div>}
        {tab && [...tab.rounds].reverse().map((r) => {
          const list = tab.items.filter((i) => i.roundId === r.id);
          const pendingN = list.filter((i) => i.status === 'PENDING').length;
          return (
            <div key={r.id} className="mb-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="text-sm font-semibold uppercase tracking-widest text-content/75">Batch {r.n} · {timeOf(r.claimedAt)}</div>
                {r.ackedAt ? <span className="chip border-mint/40 bg-mint/10 text-mint">✓ Verified</span>
                  : pendingN > 0 ? <span className="chip border-amber-glow/50 bg-amber-glow/10 text-amber-glow">{pendingN} not confirmed yet</span>
                  : <button className="btn-green !w-auto !min-h-[44px] !px-4 !text-base" disabled={busy} onClick={() => setVerifying(r)}>📷 Verify</button>}
              </div>
              {list.map((i) => (
                <div key={i.id} className="glass mb-3 rounded-3xl p-4 animate-rise">
                  <div className="flex items-start gap-3">
                    <div className="text-3xl">{iconFor(i.name)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold leading-tight">{i.qty} × {i.name}</div>
                      <div className="text-sm text-content/70">{rupees(i.price * i.qty)} · {timeOf(i.createdAt)} · {i.waiter}</div>
                    </div>
                    <StatusBadge status={i.status} />
                  </div>
                  {i.waiterNote && <div className="mt-2 rounded-xl bg-tint/5 px-3 py-2 text-sm text-content/90">📝 {i.waiterNote}</div>}
                  {i.voidReason && <div className="mt-2 text-sm text-sky-glow">Void asked: “{i.voidReason}”</div>}
                  <div className="mt-3 flex gap-2">
                    {(i.status === 'PENDING' || i.status === 'CONFIRMED') && <button className="btn-ghost !min-h-[48px] !text-base" onClick={() => { setVoiding(i); setText(''); }}>Request void</button>}
                    {i.status !== 'VOIDED' && <button className="btn-ghost !min-h-[48px] !text-base" onClick={() => { setNoting(i); setText(i.waiterNote || ''); }}>📝 Note</button>}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </section>
    </div>
  );

  const qrUrl = qrToken ? `${window.location.origin}/r/${qrToken}` : '';
  const localOnly = /localhost|127\.0\.0\.1/.test(window.location.hostname);

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <Link to="/staff" aria-label="Back to tables" className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-tint/10 text-xl">←</Link>
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-2xl font-bold sm:text-3xl">{data ? layoutLabel(data.booking.layout) : 'Loading…'}</h1>
          <div className="text-sm text-content/70">
            {data?.booking.partySize && `👥 ${data.booking.partySize}${data.booking.sponsorPays ? ' (sponsor pays all)' : ''} `}{data?.booking.customerName && `👤 ${data.booking.customerName} `}{data?.booking.customerPhone && <a className="underline" href={`tel:${data.booking.customerPhone}`}>📞 {data.booking.customerPhone}</a>}
            {(data?.booking.customerName || data?.booking.customerPhone) && ' · '}
            {tab ? `${tab.totals.pendingCount} pending · ${rupees(tab.totals.confirmedTotal)} confirmed` : 'Waiting for first scan'}
          </div>
          {data?.booking.status === 'ACTIVE' && <div className="mt-2"><BookingTimer startedAt={data.booking.createdAt} /></div>}
        </div>
      {billing && <span className="chip border-sky-glow/50 bg-sky-glow/10 text-sky-glow">BILLING</span>}
      </div>
      {billing && <div className="mb-4 rounded-2xl bg-sky-glow/10 p-3 text-center font-semibold text-sky-glow">Bill requested — adding items is locked.</div>}

      {tab && tab.session.status !== 'CLOSED' && (
        <button className="btn-danger mb-4 !min-h-[48px] !whitespace-normal !text-base !leading-tight" onClick={() => { setEscReason(''); setEscaping(true); }}>🚪 Customer left without paying</button>
      )}
      {tab && tab.session.status !== 'CLOSED' && <button className="btn-ghost mb-3" disabled={!online} onClick={() => { setRecoveryOpen(true); setRecovery(null); setRecoveryPhone(''); }}>Restore customer access</button>}
      {data?.joinToken && !billing && (
        <button className="btn-ghost mb-4 !min-h-[48px] !whitespace-normal !text-base !leading-tight" onClick={() => { setQrJoin(true); setQrToken(data.joinToken); }}>📲 Show QR again (customer lost it)</button>
      )}
      {tab && tab.session.status === 'OPEN' && (
        <button className="btn-primary mb-3 !min-h-[52px]" disabled={busy || !online || needsVerification} onClick={() => { if (window.confirm('Generate the bill? No more items can be added after this.')) run(async () => { await staffApi.post(`/staff/sessions/${tab.session.id}/request-bill`); await load(); }); }}>🧾 Generate bill</button>
      )}
      {tab && tab.session.status !== 'CLOSED' && (
        <button className="btn-ghost mb-4 !min-h-[48px] !text-base" onClick={() => { setPaidNote(false); setPrintId(tab.session.id); }}>🖨 Print bill</button>
      )}
      {billing && (
        <div className="mb-4 grid gap-2">
          <button className="btn-green !min-h-[52px]" disabled={busy || needsVerification || tab.items.some((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED')} onClick={() => setPaying(true)}>✓ Collect payment & close</button>
          {tab.items.some((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED') && <p className="text-center text-sm text-content/70">Resolve disputed / void-pending items first.</p>}
        </div>
      )}
      {data && !tab && !data.sent.length && (
        <button className="btn-ghost mb-4 !min-h-[48px] !text-base" onClick={cancelBooking}>Cancel booking</button>
      )}

      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-tint/5 p-1 lg:hidden">
        {[['menu', '🥘 Menu'], ['order', `🧾 Order${draft ? ` (${draft.items.length})` : ''}`]].map(([v, label]) => (
          <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-[48px] rounded-xl font-bold ${view === v ? 'bg-tint/15' : 'text-content/75'}`}>{label}</button>
        ))}
      </div>

      <div ref={viewMotion} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className={`min-w-0 ${view === 'menu' ? '' : 'hidden lg:block'}`}>{MenuPane}</div>
        <div className={`min-w-0 ${view === 'order' ? '' : 'hidden lg:block'}`}>{OrderPane}</div>
      </div>

      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick && `${iconFor(pick.name, pick.category)} ${pick.name}`}>
        {pick && (
          <div className="space-y-5">
            <div>
              <p className="mb-2 font-semibold">Choose serving size</p>
              <div className="grid grid-cols-2 gap-2">{servings.map((m) => <button key={m.id} disabled={busy} onClick={() => setPick(m)} aria-pressed={selected?.id === m.id} className={`min-h-[64px] rounded-2xl border p-3 text-left ${selected?.id === m.id ? 'border-mint bg-mint/15' : 'border-line/15 bg-tint/5'}`}><span className="block font-bold">{m.size || 'Standard serving'}</span><span>{rupees(m.price)}</span></button>)}</div>
              {!servings.length && <p className="text-rose-glow">This item is now out of stock.</p>}
              {!selected && servings.length > 0 && <p className="mt-2 text-sm text-content/70">Select an available size to continue.</p>}
            </div>
            <div className="flex items-center justify-between gap-4">
              <button className="btn-ghost !w-20 !text-3xl" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
              <div className="text-6xl font-black">{qty}</div>
              <button className="btn-ghost !w-20 !text-3xl" onClick={() => setQty((q) => Math.min(50, q + 1))}>+</button>
            </div>
            <div className="text-center text-content/75">{selected ? `${rupees(selected.price)} each · ${rupees(selected.price * qty)} total` : 'Choose a size above'}</div>
            <button className="btn-primary" disabled={busy || !canAdd || !selected} onClick={add}>{canAdd ? `Add ${qty} to order` : 'Offline'}</button>
          </div>
        )}
      </Sheet>

      <Sheet open={recoveryOpen} onClose={() => setRecoveryOpen(false)} title="Restore customer access">
        <div className="space-y-4">
          <p className="text-sm text-content/80">Verify the customer at this table and enter their booking mobile number. Their existing orders and bill will continue.</p>
          {!recovery ? <>
            <input className="input" type="tel" autoComplete="off" aria-label="Booking mobile number" placeholder="Booking mobile number" value={recoveryPhone} onChange={(e) => setRecoveryPhone(e.target.value)} />
            <button className="btn-primary" disabled={busy || !online || !recoveryPhone.trim()} onClick={() => run(async () => setRecovery(await staffApi.post(`/staff/bookings/${bookingId}/recovery`, { customerPhone: recoveryPhone })))}>Verified customer · Show recovery QR</button>
          </> : <>
            <div className="qr-frame"><QRCodeSVG value={`${location.origin}/recover/${recovery.token}`} size={240} /></div>
            <p className="text-sm text-center">Customer scans on their phone. One use only; expires at {timeOf(recovery.expiresAt)}. Previous owner access will be removed.</p>
            <button className="btn-ghost" onClick={() => setRecovery(null)}>Generate a new QR</button>
          </>}
        </div>
      </Sheet>
      <Sheet open={!!qrToken} onClose={() => setQrToken(null)} title={qrJoin ? 'Re-join this tab' : 'Customer scans this'}>
        <div className="text-center">
          <div className="qr-frame"><QRCodeSVG value={qrUrl} size={240} /></div>
          {qrJoin
            ? <p className="mt-4 rounded-xl bg-tint/[0.06] p-3 text-sm text-content/85">Scanning on a new phone sends a join request. The <b>tab owner</b> must approve it. If the owner lost access, close this and use Restore customer access.</p>
            : <div className="mt-4 flex items-center justify-center gap-2 font-semibold text-accent"><span className="h-2.5 w-2.5 animate-ping rounded-full bg-violet-300" /> Waiting for scan…</div>}
          {localOnly && <p className="mt-3 rounded-xl bg-amber-glow/10 p-3 text-sm text-amber-glow">You opened this on “localhost”, so a phone can't reach this QR. Open the staff app using the PC's network address (e.g. http://192.168.x.x:5173).</p>}
          <p className="mt-3 break-all text-xs text-content/60">{qrUrl}</p>
        </div>
      </Sheet>

      <Sheet open={!!verifying} onClose={() => setVerifying(null)} title={verifying ? `Verify · Batch ${verifying.n}` : ''}>
        <p className="mb-3 text-sm text-content/85">Scan the QR on the customer's phone, or type the 6-digit code shown there. The customer's page shows it once every item is confirmed.</p>
        {verifying && <CodeScanner busy={busy} onCode={verifyWithCode} />}
      </Sheet>

      <Sheet open={escaping} onClose={() => setEscaping(false)} title="Customer left without paying">
        <p className="mb-3 text-content/85">This closes the tab and frees the seats. Confirmed items <b className="text-content">{tab && rupees(tab.totals.confirmedTotal)}</b> are recorded as <b className="text-rose-glow">unpaid</b> and the manager is notified in the log.</p>
        <div className="mb-3 flex flex-wrap gap-2">
          {['Left without paying', 'Ran away', 'Refused to pay'].map((r) => (
            <button key={r} className={`chip min-h-[44px] px-4 text-sm ${escReason === r ? 'border-transparent bg-rose-glow/30 text-content' : 'border-line/20 bg-tint/5 text-content/90'}`} onClick={() => setEscReason(r)}>{r}</button>
          ))}
        </div>
        <input className="input mb-4" placeholder="Reason (required)" value={escReason} onChange={(e) => setEscReason(e.target.value)} />
        <button className="btn-danger" disabled={busy || escReason.trim().length < 3} onClick={markEscaped}>Close as unpaid</button>
      </Sheet>

      <Sheet open={paying} onClose={() => setPaying(false)} title="Collect payment">
        <p className="mb-3 text-content/80">Amount due <b className="text-xl text-content">{payBill ? rupees(payBill.total) : tab && rupees(tab.totals.confirmedTotal)}</b> <span className="text-sm">(confirmed items only)</span></p>
        {payBill?.upiUri && (
          <div className="mb-3">
            <button className="btn-ghost !min-h-[48px] !text-base" onClick={() => setShowQr((v) => !v)}>{showQr ? 'Hide UPI QR' : '📱 Show UPI QR for the customer'}</button>
            {showQr && <div className="mt-3 text-center"><UpiQr uri={payBill.upiUri} /><p className="mt-2 text-xs text-content/75">Customer scans this with their UPI app. Confirm in your bank app, then record it below.</p></div>}
          </div>
        )}
        <p className="mb-2 text-sm font-semibold text-content/80">How did the customer pay?</p>
        <div className="grid gap-3">
          {[['CASH', '💵 Cash'], ['UPI', '📱 UPI'], ['CARD', '💳 Card']].map(([m, label]) => (
            <button key={m} className="btn-ghost" disabled={busy} onClick={() => closeTab(m)}>{label}</button>
          ))}
        </div>
      </Sheet>

      <PrintBill
        sessionId={printId || tab?.session.id}
        open={!!printId}
        title={paidNote ? 'Payment recorded' : 'Print bill'}
        note={paidNote ? '✓ Payment recorded and the table is free. Print the receipt for the customer.' : undefined}
        onClose={() => { setPrintId(null); if (paidNote) { setPaidNote(false); nav('/staff'); } }}
      />

      <Sheet open={!!voiding} onClose={() => setVoiding(null)} title="Request void">
        <p className="mb-3 text-sm text-content/80">The customer must approve. A reason is required.</p>
        <input className="input mb-4" placeholder="Reason" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        <button className="btn-primary" disabled={busy || !text.trim()} onClick={submitVoid}>Send request</button>
      </Sheet>

      <Sheet open={!!noting} onClose={() => setNoting(null)} title="Waiter note">
        <input className="input mb-4" placeholder="e.g. no ice, extra spicy" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        <button className="btn-primary" disabled={busy || !text.trim()} onClick={submitNote}>Save note</button>
      </Sheet>

      {flash && <div className="fixed inset-x-0 top-6 z-[90] mx-auto w-fit max-w-[92vw] rounded-full bg-mint px-5 py-3 font-bold text-[#04140d] shadow-xl animate-rise">{flash}</div>}
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
