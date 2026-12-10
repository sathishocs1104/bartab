import UnscannedOrders from '../../components/UnscannedOrders.jsx';
import BillCharges from '../../components/BillCharges.jsx';
import RoundBill from '../../components/RoundBill.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { dateOf, layoutLabel, rupees, timeOf } from '../../lib/format.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, LiveBadge, PageHeader, Sheet } from '../../components/ui.jsx';
import PrintBill from '../../components/PrintBill.jsx';
import Select from '../../components/Select.jsx';

const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

const TONE = {
  OPEN: 'border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300',
  BILLING: 'border-sky-200 bg-sky-100 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-300',
  PAID: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300',
  CLOSED: 'border-slate-200 bg-slate-200/80 text-slate-700 dark:border-slate-600/40 dark:bg-slate-700/40 dark:text-slate-300',
  ESCAPED: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-300',
};

const CARD_TONE = {
  OPEN: '!border-amber-200 !bg-amber-50/80 dark:!border-amber-500/30 dark:!bg-amber-950/25',
  BILLING: '!border-sky-200 !bg-sky-50/85 dark:!border-sky-500/30 dark:!bg-sky-950/30',
  PAID: '!border-emerald-200 !bg-emerald-50/75 dark:!border-emerald-500/30 dark:!bg-emerald-950/30',
  CLOSED: '!border-slate-200 !bg-slate-50/95 dark:!border-slate-600/30 dark:!bg-slate-900/40',
  ESCAPED: '!border-rose-200 !bg-rose-50/80 dark:!border-rose-500/30 dark:!bg-rose-950/30',
};

const sessionKey = (s) => (s.paymentMethod === 'ESCAPED' ? 'ESCAPED' : s.status === 'CLOSED' ? (s.paymentMethod ? 'PAID' : 'CLOSED') : s.status);

const FLAG_TEXT = { REPEAT_OWNER_DEVICE: 'Same phone started 3+ tabs recently', FAST_CONFIRM: 'Round confirmed within seconds' };

export default function Sessions() {
  const [initial] = useState(() => new URLSearchParams(window.location.search));
  const sessionId = initial.get('sessionId') || '';
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [rows, setRows] = useState(null);
  const [tables, setTables] = useState([]);
  const [waiters, setWaiters] = useState([]);
  const [fWaiter, setFWaiter] = useState(() => initial.get('waiterId') || '');
  const requestId = useRef(0);
  const [fTable, setFTable] = useState('');
  const [fStatus, setFStatus] = useState(() => sessionId ? '' : 'ACTIVE');
  const [fFrom, setFFrom] = useState(() => sessionId ? '' : (initial.get('from') ?? today()));
  const [fTo, setFTo] = useState(() => sessionId ? '' : (initial.get('to') ?? today()));
  const [detail, setDetail] = useState(null);
  const [esc, setEsc] = useState(null);
  const [printId, setPrintId] = useState(null);
  const [escReason, setEscReason] = useState('');
  const [reset, setReset] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = (cursor = null) => {
    if (typeof cursor !== 'string') cursor = null;
    setLoadingMore(true);
    const id = ++requestId.current;
    const qs = new URLSearchParams(Object.entries({ cursor, sessionId, waiterId: fWaiter, tableId: fTable, status: fStatus === 'ESCAPED' ? '' : fStatus, payment: fStatus === 'ESCAPED' ? 'ESCAPED' : '', from: fFrom, to: fTo }).filter(([, v]) => v)).toString();
    staffApi.get(`/admin/sessions${qs ? `?${qs}` : ''}`).then((r) => { if (id === requestId.current) { setRows((current) => cursor ? [...(current || []), ...r.sessions.filter((s) => !(current || []).some((old) => old.id === s.id))] : r.sessions); setNextCursor(r.nextCursor); } }).catch((e) => { if (id === requestId.current) setErr(e.message); }).finally(() => { if (id === requestId.current) setLoadingMore(false); });
  };
  useEffect(() => { staffApi.get('/admin/tables').then((r) => setTables(r.tables)).catch(() => {}); }, []);
  useLive('waiters:update', () => staffApi.get('/admin/waiters').then((r) => setWaiters(r.waiters)).catch((e) => setErr(e.message)));
  useLive('tables:update', load);
  useEffect(() => { load(); }, [fWaiter, fTable, fStatus, fFrom, fTo]); // eslint-disable-line react-hooks/exhaustive-deps
  const overrideVerify = (b) => { const reason = window.prompt('Reason (e.g. customer phone lost). The waiter normally verifies by scanning the customer code.'); if (reason && reason.trim().length >= 3) staffApi.post(`/admin/rounds/${b.id}/verify`, { reason: reason.trim() }).then(() => openBill(detail.session)).catch((e) => setErr(e.message)); };
  const openBill = (s) => staffApi.get(`/admin/sessions/${s.id}/bill`).then(setDetail).catch((e) => setErr(e.message));

  useEffect(() => {
    if (sessionId) staffApi.get(`/admin/sessions/${sessionId}/bill`).then(setDetail).catch((e) => setErr(e.message));
  }, [sessionId]);

  const [paying, setPaying] = useState(null);
  const markEscaped = () => staffApi.post(`/admin/sessions/${esc.id}/escaped`, { reason: escReason.trim() }).then(() => { setEsc(null); load(); }).catch((e) => setErr(e.message));
  const close = (method) => staffApi.post(`/admin/sessions/${paying.id}/close`, { method }).then(() => { setPaying(null); load(); }).catch((e) => setErr(e.message));
  const doReset = async () => {
    setBusy(true);
    try { await staffApi.post(`/admin/sessions/${reset.id}/reset`, { reason }); setReset(null); setReason(''); load(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <div className="space-y-8">
      <section>
        <PageHeader
          title={(
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>Sales</span>
              <LiveBadge />
            </span>
          )}
          subtitle="Mark paid to close. Reset force-closes a stuck tab (items kept, reason logged)."
        />
        {sessionId && <Link to="/admin/dashboard" className="mb-4 inline-block text-sky-glow underline">← Dashboard</Link>}
        <div className="mb-5 grid grid-cols-2 gap-2 lg:grid-cols-5">
          <Select ariaLabel="Waiter" value={fWaiter} onChange={setFWaiter} options={[{ value: '', label: 'All waiters' }, ...waiters.map((w) => ({ value: w.id, label: w.name + (w.active ? '' : ' (disabled)') }))]} />
          <Select ariaLabel="Table" value={fTable} onChange={setFTable} placeholder="All tables" options={[{ value: '', label: 'All tables' }, ...tables.map((t) => ({ value: t.id, label: t.name }))]} />
          <Select ariaLabel="Status" value={fStatus} onChange={setFStatus} options={[{ value: '', label: 'Any status' }, { value: 'ACTIVE', label: 'Active' }, { value: 'PAID', label: 'Paid' }, { value: 'ESCAPED', label: 'Abscond' }]} />
          <input className="input cursor-pointer !text-base" type="date" aria-label="From" value={fFrom} onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch {} }} onChange={(e) => setFFrom(e.target.value)} />
          <input className="input cursor-pointer !text-base" type="date" aria-label="To" value={fTo} onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch {} }} onChange={(e) => setFTo(e.target.value)} />
        </div>
        {!sessionId && <UnscannedOrders tableId={fTable} waiterId={fWaiter} status={fStatus} from={fFrom} to={fTo} />}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows?.map((s) => {
            const key = sessionKey(s);
            const label = key === 'ESCAPED' ? 'Abscond' : key === 'PAID' ? 'Paid' : key === 'CLOSED' ? 'Closed' : key === 'BILLING' ? 'Billing' : 'Active';
            return (
            <div key={s.id} className={`glass flex flex-col rounded-4xl p-5 animate-rise ${CARD_TONE[key] || ''}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="text-3xl font-black">{s.table}</div>
                <div className="flex items-center gap-2">
                  <span className={`chip ${TONE[key]}`}>{label}</span>
                  {key !== 'PAID' && (
                    <button
                      type="button"
                      aria-label={`Delete ${s.table} session`}
                      title="Delete test session"
                      onClick={() => setDeleting(s)}
                      className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 bg-white/80 text-sm font-bold text-content/55 transition hover:border-rose-300 hover:bg-rose-100 hover:text-rose-600 dark:border-line/20 dark:bg-tint/10 dark:text-content/60 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
              {(s.flags?.length > 0 || s.reports > 0) && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {s.flags.map((f) => <span key={f} className="chip border-amber-300/80 bg-amber-100/90 text-amber-800 dark:border-amber-glow/50 dark:bg-amber-glow/15 dark:text-amber-glow">⚠ {FLAG_TEXT[f]}</span>)}
                  {s.reports > 0 && <span className="chip border-rose-300/80 bg-rose-100/90 text-rose-700 dark:border-rose-glow/50 dark:bg-rose-glow/15 dark:text-rose-glow">🚩 {s.reports} customer report{s.reports > 1 ? 's' : ''}</span>}
                </div>
              )}
              <div className="mt-3 flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0 flex-1 text-content/75">
                  <div className="font-medium">{s.layout?.length ? layoutLabel(s.layout) : `${s.table} · Seats ${s.seats.join(', ') || '—'}`}</div>
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs tabular-nums text-content/70"><svg aria-label="Date" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>{dateOf(s.createdAt)}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs tabular-nums text-content/65"><svg aria-label="Time" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>{timeOf(s.createdAt)} – {s.closedAt ? timeOf(s.closedAt) : 'Ongoing'}</div>
                </div>
                {(s.customerName || s.customerPhone) && <div className="min-w-0 max-w-[48%] space-y-1 text-right text-content/85"><div className="break-words font-medium">👤 {s.customerName || 'Guest'}</div>{s.customerPhone && <a className="block break-words text-xs tabular-nums text-content/70" href={`tel:${s.customerPhone}`}>📞 {s.customerPhone}</a>}</div>}
              </div>
              <div className="mt-3.5 flex items-end justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-content/55">Item subtotal</div>
                  <div className="text-xl font-bold tracking-tight text-content/85">{rupees(s.totals.confirmedTotal)}</div>
                </div>
                {s.status === 'CLOSED' && s.paymentMethod === 'ESCAPED' && (
                  <div className="text-right">
                    <div className="text-xs font-bold text-rose-700 dark:text-rose-glow">🚪 Abscond · unpaid</div>
                    <div className="text-2xl font-black tracking-tight text-rose-700 dark:text-rose-glow">{rupees(s.unpaidTotal || 0)}</div>
                  </div>
                )}
                {s.status === 'CLOSED' && s.paymentMethod && s.paymentMethod !== 'ESCAPED' && (
                  <div className="text-right">
                    <div className="text-xs font-semibold text-emerald-700 dark:text-mint">Paid · {s.paymentMethod.replace('_', ' ')}</div>
                    <div className="text-2xl font-black tracking-tight text-emerald-700 dark:text-mint">{rupees(s.paidTotal)}</div>
                  </div>
                )}
              </div>
              {(s.totals.pendingCount > 0 || s.unresolved > 0) && (
                <div className="mt-1.5 text-xs font-medium text-amber-700 dark:text-amber-glow">
                  {[s.totals.pendingCount > 0 && `${s.totals.pendingCount} pending`, s.unresolved > 0 && `${s.unresolved} unresolved`].filter(Boolean).join(' · ')}
                </div>
              )}
              <div className="mt-auto grid gap-2 pt-4">
                {s.status === 'BILLING' && <button className="btn-green !min-h-[52px]" disabled={s.unresolved > 0} onClick={() => setPaying(s)}>{s.unresolved ? 'Resolve disputes first' : '✓ Record payment & close'}</button>}
                {s.status !== 'CLOSED' && <button className="btn-danger !min-h-[52px]" onClick={() => { setEsc(s); setEscReason(''); }}>🚪 Customer abscond</button>}
                {s.status !== 'CLOSED' && <button className="btn-ghost !min-h-[52px]" onClick={() => { setReset(s); setReason(''); }}>Reset session</button>}
                <button className="btn !min-h-[46px] !rounded-xl border border-slate-200 bg-white/95 !text-sm text-content transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 dark:border-line/20 dark:bg-tint/10 dark:hover:border-accent/40 dark:hover:bg-accent/15 dark:hover:text-accent" onClick={() => openBill(s)}>🧾 View bill</button>
                <Link className="text-center text-xs font-semibold text-content/70 underline hover:text-content" to={`/admin/audit?sessionId=${s.id}`}>Audit trail</Link>
              </div>
            </div>
            );
          })}
          {rows?.length === 0 && <div className="text-content/75">No sales match these filters.</div>}
        </div>
        {nextCursor && <button className="btn-ghost mt-4" disabled={loadingMore} onClick={() => load(nextCursor)}>{loadingMore ? 'Loading…' : 'Load older sales'}</button>}
      </section>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail && `Bill · ${detail.session.layout?.length ? layoutLabel(detail.session.layout) : detail.session.table}`}>
        {detail && (
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
            <button className="btn-primary !min-h-[52px]" onClick={() => setPrintId(detail.session.id)}>🖨 Print bill</button>
            {(detail.flags?.length > 0 || detail.reports > 0) && (
              <div className="rounded-2xl border border-amber-glow/50 bg-amber-glow/10 p-3 text-sm">
                <div className="mb-1 font-bold text-amber-glow">Needs a look</div>
                {detail.flags.map((f) => <div key={f}>⚠ {FLAG_TEXT[f]}</div>)}
                {detail.reports > 0 && <div>🚩 {detail.reports} report(s) from customers at this table — see the audit trail for notes.</div>}
              </div>
            )}
            <div className="text-sm text-content/80">
              {detail.session.customerName && <>👤 {detail.session.customerName} </>}{detail.session.customerPhone && <>📞 {detail.session.customerPhone} </>}
              <div>Opened {new Date(detail.session.createdAt).toLocaleString()}{detail.session.closedAt && <> · Closed {new Date(detail.session.closedAt).toLocaleString()}</>}</div>
              <div>Status {detail.session.paymentMethod === 'ESCAPED' ? 'Abscond' : detail.session.status === 'CLOSED' ? (detail.session.paymentMethod ? 'Paid' : 'Closed') : detail.session.status === 'BILLING' ? 'Billing' : 'Active'}{detail.session.paymentMethod && detail.session.paymentMethod !== 'ESCAPED' && ` · paid by ${detail.session.paymentMethod.replace('_', ' ').toLowerCase()}`} · 👥 {detail.session.members.join(', ')}</div>
            </div>
            <div className="rounded-2xl bg-tint/[0.06] p-3">
              {detail.bill.lines.length === 0 && <div className="py-2 text-content/75">No confirmed items.</div>}
              <RoundBill rounds={detail.bill.rounds} />
              <BillCharges bill={detail.bill} />
              <div className="mt-2 flex justify-between border-t border-line/20 pt-2 text-lg font-extrabold"><span>{detail.session.paymentMethod === 'ESCAPED' ? 'Unpaid (abscond)' : 'Bill total'}</span><span className={detail.session.paymentMethod === 'ESCAPED' ? 'text-rose-glow' : ''}>{rupees(detail.session.paymentMethod === 'ESCAPED' ? detail.session.unpaidTotal : (detail.session.paidTotal ?? detail.bill.total))}</span></div>
            </div>
            {detail.notBilled.length > 0 && (
              <div>
                <div className="mb-1 text-sm font-semibold text-amber-glow">Not on the bill</div>
                {detail.notBilled.map((i, k) => <div key={k} className="flex justify-between text-sm text-content/85"><span>{i.qty} × {i.name}</span><span>{i.status.replace('_', ' ').toLowerCase()}</span></div>)}
              </div>
            )}
            <div>
              <div className="mb-1 text-sm font-semibold uppercase tracking-widest text-content/75">Rounds</div>
              {detail.batches.map((b) => (
                <div key={b.n} className="mb-2 rounded-2xl bg-tint/[0.05] p-3 text-sm">
                  <div className="mb-1 flex items-center justify-between gap-2 font-semibold"><span>Round {b.n} · {timeOf(b.claimedAt)}{b.verifiedAt ? ' · ✓ verified' : ''}</span>{!b.verifiedAt && ['OPEN', 'BILLING'].includes(detail.session.status) && <button className="chip min-h-[36px] border-line/25 bg-tint/10 px-3 text-xs text-content" onClick={() => overrideVerify(b)}>Override verify</button>}</div>
                  {b.items.map((i, k) => <div key={k} className="flex justify-between text-content/85"><span>{i.qty} × {i.name}{i.note ? ` (${i.note})` : ''} <span className="text-content/60">· {i.by}</span></span><span>{i.status.replace('_', ' ').toLowerCase()}</span></div>)}
                </div>
              ))}
            </div>
          </div>
        )}
      </Sheet>

      <PrintBill sessionId={printId} open={!!printId} onClose={() => setPrintId(null)} />

      <Sheet open={!!esc} onClose={() => setEsc(null)} title={esc && `Customer abscond · ${esc.table}`}>
        <p className="mb-3 text-content/85">Closes the tab and frees the seats. Confirmed items {esc && <b className="text-content">{rupees(esc.totals.confirmedTotal)}</b>} are logged as unpaid. A reason is required.</p>
        <input className="input mb-4" placeholder="Reason (required)" value={escReason} onChange={(e) => setEscReason(e.target.value)} autoFocus />
        <button className="btn-danger" disabled={escReason.trim().length < 3} onClick={markEscaped}>Close as unpaid</button>
      </Sheet>

      <Sheet open={!!paying} onClose={() => setPaying(null)} title={paying && `Record payment · ${paying.table}`}>
        <p className="mb-4 text-content/80">Amount due <b className="text-content">{paying && rupees(paying.totals.confirmedTotal)}</b>. How did they pay?</p>
        <div className="grid gap-3">
          {[['CASH', '💵 Cash'], ['UPI', '📱 UPI'], ['CARD', '💳 Card']].map(([m, label]) => <button key={m} className="btn-ghost" onClick={() => close(m)}>{label}</button>)}
        </div>
      </Sheet>

      <Sheet open={!!reset} onClose={() => setReset(null)} title={reset && `Reset ${reset.table}`}>
        <p className="mb-3 text-sm text-content/80">The tab closes and the table becomes free. A reason is required.</p>
        <input className="input mb-4" placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        <button className="btn-danger" disabled={busy || !reason.trim()} onClick={doReset}>Reset session</button>
      </Sheet>

      <Sheet open={!!deleting} onClose={() => setDeleting(null)} title={deleting && `Delete ${deleting.table} session?`}>
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-sm font-medium leading-relaxed text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
          <span aria-hidden="true" className="mt-0.5 shrink-0">⚠️</span>
          <p>Warning: This permanently deletes this session, its orders, and its bill record. Only use this to remove test sessions.</p>
        </div>
        {deleting && (
          <div className="mb-4 rounded-2xl border border-line/15 bg-tint/[0.04] p-3 text-sm text-content/80">
            <div className="font-bold text-content">{deleting.table} · {deleting.status}</div>
            <div>{deleting.customerName || 'Guest'}{deleting.customerPhone ? ` · ${deleting.customerPhone}` : ''} · {rupees(deleting.paidTotal ?? deleting.totals.confirmedTotal)}</div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-ghost !rounded-full" disabled={busy} onClick={() => setDeleting(null)}>Cancel</button>
          <button
            type="button"
            disabled={busy || !deleting}
            onClick={async () => {
              setBusy(true);
              try {
                await staffApi.del(`/admin/sessions/${deleting.id}`);
                setDeleting(null);
                load();
              } catch (e) { setErr(e.message); }
              setBusy(false);
            }}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#DC2626] px-4 py-2 text-sm font-bold text-white shadow-[0_4px_12px_rgba(220,38,38,0.3)] transition-all hover:bg-[#B91C1C] active:scale-[0.98] disabled:opacity-45"
          >
            {busy ? 'Deleting…' : 'Delete permanently'}
          </button>
        </div>
      </Sheet>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
