import { usePanelMotion, revealCategory } from '../../lib/motion.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const [view, setView] = useState('bar'); // Bar | Food | Order on every screen size
  const [menuType, setMenuType] = useState('BAR');
  const [origin, setOrigin] = useState('');
  const quantityInFlight = useRef(new Set());
  const [pendingVariants, setPendingVariants] = useState({});
  const [qrToken, setQrToken] = useState(null);
  const [verifying, setVerifying] = useState(null); // the batch whose customer code is being scanned
  const [actionsOpen, setActionsOpen] = useState(false);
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

  const filteredMenu = useMemo(() => menu.filter((m) => m.type === menuType && (!origin || m.origin === origin)), [menu, menuType, origin]);
  const cats = useMemo(() => [...new Set(filteredMenu.map((m) => m.category))], [filteredMenu]);
  const activeCat = cats.includes(cat) ? cat : cats[0];
  const menuMotion = usePanelMotion(activeCat);
  const viewMotion = usePanelMotion(view);
  const products = useMemo(() => {
    const groups = new Map();
    for (const m of filteredMenu) {
      const key = JSON.stringify([m.category, m.name, m.origin]);
      if (!groups.has(key)) groups.set(key, { ...m, variants: [] });
      groups.get(key).variants.push(m);
    }
    return [...groups.values()].map((product) => ({ ...product, variants: product.variants.sort((a, b) => a.price - b.price || a.size.localeCompare(b.size)) }));
  }, [filteredMenu]);

  const tab = data?.tab;
  const billing = tab?.session.status === 'BILLING';
  const readyToVerify = (tab?.rounds || []).filter((round) => {
    const items = tab.items.filter((item) => item.roundId === round.id);
    return tab.session.status !== 'CLOSED' && !round.ackedAt && items.length > 0 && !items.some((item) => item.status === 'PENDING');
  });
  const needsVerification = !!data?.sent?.length || !!tab?.rounds.some((r) => !r.ackedAt);
  const canAdd = online && !billing;
  const draft = data?.draft;
  const quantities = (draft?.items || []).reduce((counts, item) => ({ ...counts, [item.menuItemId]: (counts[item.menuItemId] || 0) + item.qty }), {});
  const draftTotal = draft ? draft.items.reduce((n, i) => n + i.price * i.qty, 0) : 0;

  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };

  const changeQuantity = async (serving, delta) => {
    if (!canAdd || busy) return;
    const lockKey = !draft?.id ? '__creating_draft__' : serving.id;
    if (quantityInFlight.current.has(lockKey) || quantityInFlight.current.has('__creating_draft__')) return;
    quantityInFlight.current.add(lockKey);
    setPendingVariants((prev) => ({ ...prev, [serving.id]: true }));
    try {
      await staffApi.post(`/staff/bookings/${bookingId}/draft-quantity`, { menuItemId: serving.id, delta, draftRoundId: draft?.id || null });
      await load();
      navigator.vibrate?.(20);
    } catch (e) { setErr(e.message); await load(); }
    finally {
      quantityInFlight.current.delete(lockKey);
      setPendingVariants((prev) => {
        const next = { ...prev };
        delete next[serving.id];
        return next;
      });
    }
  };
  const send = () => run(async () => {
    const r = await staffApi.post(`/staff/bookings/${bookingId}/send`);
    await load();
    if (r.released) {
      setQrToken(null);
      setView('order');
      setFlash('✓ Sent for customer confirmation');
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

  const selectPanel = (next) => {
    setView(next);
    if (next !== 'order') {
      const type = next === 'food' ? 'FOOD' : 'BAR';
      if (menuType !== type) { setMenuType(type); setOrigin(''); setCat(null); setQ(''); }
    }
  };

  const MenuPane = (
    <div>
      <div className="category-rail -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden">
        {cats.map((c) => (
          <button key={c} aria-pressed={c === activeCat} onClick={(e) => { setCat(c); revealCategory(e.currentTarget); }} className={`chip min-h-[48px] shrink-0 px-5 text-base ${c === activeCat ? 'border-transparent bg-gradient-to-br from-violet-500 to-cyan-400 text-content' : 'border-line/10 bg-tint/5 text-content/90'}`}>
            {categoryIcon(c)} {c}
          </button>
        ))}
      </div>
      {menuType === 'BAR' && <div className="mb-3 flex flex-wrap gap-2">{[['', 'All'], ['LOCAL', 'Local'], ['IMPORTED', 'Imported']].map(([value, label]) => <button key={value} className={`chip min-h-[44px] px-4 ${origin === value ? 'border-accent bg-accent/10' : 'border-line/15'}`} aria-pressed={origin === value} onClick={() => { setOrigin(value); setCat(null); }}>{label}</button>)}</div>}
      <input className="input mb-3 !min-h-[48px] !text-base" placeholder="🔎 Search menu…" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="mb-3 text-xs text-content/65">+ / − updates your unsent order. Tap Confirm with Customer in the Order tab.</p>
      <div ref={menuMotion} className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        {products.filter((m) => (q.trim() ? `${m.name} ${m.category} ${m.variants.map((v) => v.size).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()) : m.category === activeCat)).map((m) => {
          const itemTotalQty = m.variants.reduce((sum, v) => sum + (quantities[v.id] || 0), 0);
          return (
            <section
              key={m.id}
              className={`glass group relative min-w-0 overflow-hidden rounded-3xl p-3.5 sm:p-4 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-xl ${
                itemTotalQty > 0 ? 'ring-2 ring-violet-500/50 shadow-lg shadow-violet-500/10' : ''
              }`}
            >
              <div className="mb-3 flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/20 to-cyan-400/20 text-2xl shadow-inner transition-transform duration-300 group-hover:scale-105" aria-hidden="true">
                    <span className={itemTotalQty > 0 && menuType === 'BAR' ? 'inline-block animate-beer-fizz' : 'inline-block'}>
                      {iconFor(m.name, m.category)}
                    </span>
                    {itemTotalQty > 0 && menuType === 'BAR' && (
                      <>
                        <span className="animate-bubble-1 pointer-events-none absolute -top-0.5 left-2.5 h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_4px_rgba(252,211,77,0.9)]" />
                        <span className="animate-bubble-2 pointer-events-none absolute top-0 right-2.5 h-1 w-1 rounded-full bg-white/90" />
                      </>
                    )}
                    {itemTotalQty > 0 && menuType === 'FOOD' && (
                      <>
                        <span className="animate-steam-1 pointer-events-none absolute -top-0.5 left-3 h-2.5 w-1 rounded-full bg-white/75 blur-[1px]" />
                        <span className="animate-steam-2 pointer-events-none absolute -top-0.5 right-3 h-2.5 w-1 rounded-full bg-white/75 blur-[1px]" />
                      </>
                    )}
                  </span>
                  <div className="min-w-0">
                    <h3 className="break-words text-base font-extrabold tracking-tight text-content leading-snug">{m.name}</h3>
                    {m.origin !== 'NOT_APPLICABLE' && (
                      <span className={`mt-0.5 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide ${m.origin === 'LOCAL' ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' : 'bg-sky-500/15 text-sky-600 dark:text-sky-300'}`}>
                        {m.origin === 'LOCAL' ? 'Local' : 'Imported'}
                      </span>
                    )}
                  </div>
                </div>
                {itemTotalQty > 0 && (
                  <span className="shrink-0 rounded-full bg-gradient-to-r from-violet-500 to-cyan-500 px-2.5 py-0.5 text-xs font-bold text-white shadow-sm transition-all duration-200">
                    {itemTotalQty} added
                  </span>
                )}
              </div>
              {m.description && <p className="mb-3 text-sm leading-relaxed text-content/75">{m.description}</p>}
              <div className={`grid gap-2.5 ${m.variants.length > 1 ? 'serving-grid' : 'grid-cols-1'}`}>
                {m.variants.map((v) => {
                  const qty = quantities[v.id] || 0;
                  const isPending = !!pendingVariants[v.id];
                  return (
                    <div
                      key={v.id}
                      className={`min-w-0 rounded-2xl border p-2.5 transition-all duration-200 ${
                        qty > 0
                          ? 'border-violet-400/50 bg-violet-500/10 shadow-sm'
                          : 'border-line/15 bg-tint/5 hover:border-line/30'
                      }`}
                    >
                      <div className="mb-2 flex items-baseline justify-between gap-2">
                        <p className="break-words text-sm font-bold text-content leading-tight">{v.size || 'Standard serving'}</p>
                        <p className="shrink-0 text-sm font-extrabold text-sky-glow">{rupees(v.price)}</p>
                      </div>
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          aria-label={`Decrease ${m.name} ${v.size}`}
                          disabled={busy || isPending || !canAdd || !qty}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-rose-500/30 bg-rose-500/15 text-xl font-bold text-rose-600 dark:text-rose-300 shadow-sm transition-all duration-150 hover:bg-rose-500/25 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:border-line/15 disabled:bg-tint/10 disabled:text-content/35 disabled:shadow-none"
                          onClick={() => changeQuantity(v, -1)}
                        >
                          −
                        </button>
                        <output
                          className={`min-w-[2rem] text-center text-lg font-extrabold tabular-nums transition-transform duration-150 ${
                            isPending ? 'scale-90 opacity-60' : qty > 0 ? 'scale-110 text-violet-600 dark:text-violet-300' : 'text-content/80'
                          }`}
                          aria-label={`${m.name} ${v.size} quantity`}
                        >
                          {qty}
                        </output>
                        <button
                          type="button"
                          aria-label={`Increase ${m.name} ${v.size}`}
                          disabled={busy || isPending || !canAdd || qty >= 50}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-violet-500/40 bg-gradient-to-br from-violet-500 to-indigo-500 text-xl font-bold text-white shadow-sm shadow-violet-500/25 transition-all duration-150 hover:brightness-110 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                          onClick={() => changeQuantity(v, 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        {filteredMenu.length === 0 && <div className="glass rounded-2xl p-6 text-center text-content/75 sm:col-span-2">No available items in this selection. Ask the manager to add items or update stock.</div>}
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
            <button className="btn-primary" disabled={busy || !online} onClick={send}>📲 Confirm with Customer</button>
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
                  : <span className="chip border-mint/40 bg-mint/10 text-mint">Ready to verify</span>}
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
        {tab && tab.session.status !== 'CLOSED' && <button type="button" onClick={() => setActionsOpen(true)} aria-label="More booking actions" aria-haspopup="dialog" aria-expanded={actionsOpen} className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl border border-line/15 bg-tint/10 text-content"><span className="text-2xl leading-5" aria-hidden="true">⋯</span><span className="text-[10px] font-semibold">More</span></button>}
      {billing && <span className="chip border-sky-glow/50 bg-sky-glow/10 text-sky-glow">BILLING</span>}
      </div>
      {billing && <div className="mb-4 rounded-2xl bg-sky-glow/10 p-3 text-center font-semibold text-sky-glow">Bill requested — adding items is locked.</div>}

      {readyToVerify.length > 0 && <section className="mb-4 rounded-3xl border border-[#C7D2FE] bg-[#F5F3FF] p-4 shadow-sm [[data-theme='dark']_&]:border-emerald-400/35 [[data-theme='dark']_&]:bg-[#0b0d1f]/70 [[data-theme='dark']_&]:backdrop-blur-2xl" aria-label="Customer orders ready to verify">
        <div className="flex flex-wrap items-center justify-between gap-2" role="status">
          <p className="flex items-center gap-2 font-bold text-content">
            <span className="h-2.5 w-2.5 rounded-full bg-[#4F46E5] [[data-theme='dark']_&]:bg-emerald-400 [[data-theme='dark']_&]:shadow-[0_0_8px_rgba(52,211,153,0.8)]" aria-hidden="true" />
            <span>Customer review complete</span>
          </p>
          <span className="rounded-full border border-[#A5B4FC] bg-[#E0E7FF] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#3730A3] [[data-theme='dark']_&]:border-emerald-400/35 [[data-theme='dark']_&]:bg-emerald-500/15 [[data-theme='dark']_&]:text-emerald-300">
            Verification needed
          </span>
        </div>
        <p className="mb-3.5 mt-1.5 text-sm text-content/75">Tap below, then scan the QR code on the customer’s phone.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {readyToVerify.map((round) => (
            <button
              key={round.id}
              className={`flex min-h-[64px] items-center justify-center gap-3.5 rounded-2xl bg-[linear-gradient(135deg,#4F46E5_0%,#7C3AED_100%)] px-5 py-3 text-left text-white shadow-[0_10px_20px_-5px_rgba(79,70,229,0.35)] transition-all duration-200 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 [[data-theme='dark']_&]:bg-[linear-gradient(135deg,#10b981_0%,#14b8a6_100%)] [[data-theme='dark']_&]:shadow-emerald-500/25 ${readyToVerify.length === 1 ? 'sm:col-span-2' : ''}`}
              disabled={busy || !online}
              onClick={() => setVerifying(round)}
            >
              <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/20">
                <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 8V6a2 2 0 0 1 2-2h2" />
                  <path d="M16 4h2a2 2 0 0 1 2 2v2" />
                  <path d="M20 16v2a2 2 0 0 1-2 2h-2" />
                  <path d="M8 20H6a2 2 0 0 1-2-2v-2" />
                  <path d="M7 12h10" className="animate-scan-sweep" />
                </svg>
              </span>
              <span>
                <span className="block text-base font-bold leading-tight text-white">Verify Customer</span>
                <span className="block text-xs font-medium text-[#E0E7FF] [[data-theme='dark']_&]:text-white/85">Round {round.n} · Scan customer QR</span>
              </span>
            </button>
          ))}
        </div>
      </section>}
      {tab && tab.session.status === 'OPEN' && (
        <button className="btn-primary mb-3 !min-h-[52px] disabled:border disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:bg-none disabled:text-[#94A3B8] disabled:opacity-100 disabled:shadow-none [[data-theme='dark']_&]:disabled:border-transparent [[data-theme='dark']_&]:disabled:bg-tint/10 [[data-theme='dark']_&]:disabled:text-content/40" disabled={busy || !online || needsVerification} onClick={() => { if (window.confirm('Generate the bill? No more items can be added after this.')) run(async () => { await staffApi.post(`/staff/sessions/${tab.session.id}/request-bill`); await load(); }); }}>🧾 Generate bill</button>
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

      <div className="mb-4 grid grid-cols-3 gap-2 rounded-2xl bg-tint/5 p-1" role="tablist" aria-label="Waiter menu and order">
        {[['bar', '🍸 Bar'], ['food', '🍲 Food'], ['order', `🧾 Order${draft ? ` (${draft.items.length})` : ''}`]].map(([v, label]) => (
          <button key={v} id={`waiter-tab-${v}`} role="tab" aria-selected={view === v} aria-controls={`waiter-panel-${v}`} tabIndex={view === v ? 0 : -1}
            onClick={() => selectPanel(v)} onKeyDown={(e) => {
              const keys = ['bar', 'food', 'order'];
              const next = e.key === 'ArrowRight' ? keys[(keys.indexOf(v) + 1) % 3] : e.key === 'ArrowLeft' ? keys[(keys.indexOf(v) + 2) % 3] : e.key === 'Home' ? 'bar' : e.key === 'End' ? 'order' : null;
              if (next) { e.preventDefault(); selectPanel(next); document.getElementById(`waiter-tab-${next}`)?.focus(); }
            }} className={`min-h-[48px] min-w-0 rounded-xl px-1 text-sm font-bold sm:text-base ${view === v ? 'theme-selected' : 'text-content/75'}`}>{label}</button>
        ))}
      </div>

      <div ref={viewMotion} id={`waiter-panel-${view}`} role="tabpanel" aria-labelledby={`waiter-tab-${view}`} className="min-w-0">
        {view === 'order' ? OrderPane : MenuPane}
      </div>

      <Sheet open={actionsOpen} onClose={() => setActionsOpen(false)} title="More booking actions">
        <div className="space-y-2">
      {tab && tab.session.status !== 'CLOSED' && (
        <button className="btn-danger mb-4 !min-h-[48px] !whitespace-normal !text-base !leading-tight" onClick={() => { setActionsOpen(false); setEscReason(''); setEscaping(true); }}>🚪 Customer left without paying</button>
      )}
      {tab && tab.session.status !== 'CLOSED' && <button className="btn-ghost mb-3" disabled={!online} onClick={() => { setActionsOpen(false); setRecoveryOpen(true); setRecovery(null); setRecoveryPhone(''); }}>Restore customer access</button>}
      {data?.joinToken && !billing && (
        <button className="btn-ghost mb-4 !min-h-[48px] !whitespace-normal !text-base !leading-tight" onClick={() => { setActionsOpen(false); setQrJoin(true); setQrToken(data.joinToken); }}>📲 Show QR again (customer lost it)</button>
      )}
        </div>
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
          <div className="mx-auto inline-block rounded-3xl bg-gradient-to-br from-indigo-500/25 via-purple-500/20 to-cyan-400/25 p-1.5 shadow-lg shadow-indigo-500/10">
            <div className="qr-frame !m-0 !rounded-[20px] !bg-white !p-3">
              <QRCodeSVG value={qrUrl} size={240} fgColor="#312E81" bgColor="#FFFFFF" level="M" marginSize={2} />
            </div>
          </div>
          {qrJoin
            ? <p className="mt-4 rounded-xl bg-tint/[0.06] p-3 text-sm text-content/85">Scanning on a new phone sends a join request. The <b>tab owner</b> must approve it. If the owner lost access, close this and use Restore customer access.</p>
            : <div className="mt-4 flex items-center justify-center gap-2 font-semibold text-accent"><span className="h-2.5 w-2.5 animate-ping rounded-full bg-violet-300" /> Waiting for scan…</div>}
          {localOnly && <p className="mt-3 rounded-xl bg-amber-glow/10 p-3 text-sm text-amber-glow">You opened this on “localhost”, so a phone can't reach this QR. Open the staff app using the PC's network address (e.g. http://192.168.x.x:5173).</p>}
          <p className="mt-3 break-all text-xs text-content/60">{qrUrl}</p>
        </div>
      </Sheet>

      <Sheet open={!!verifying} onClose={() => setVerifying(null)} title={verifying ? `Verify Customer · Round ${verifying.n}` : ''}>
        <p className="mb-3 text-sm text-content/85">Scan the QR on the customer's phone, or type the 6-digit code shown there. The customer’s page shows it once every item is confirmed or rejected.</p>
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
