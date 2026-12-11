import { usePanelMotion } from '../../lib/motion.js';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { readyCustomerRounds } from '../../lib/customerRounds.js';
import { api } from '../../lib/api.js';
import { rupees, timeOf } from '../../lib/format.js';
import { useT } from '../../lib/i18n.jsx';
import { useTab } from '../../components/CustomerContext.jsx';
import { useSite } from '../../components/SiteContext.jsx';
import UnwindMark from '../../components/UnwindMark.jsx';
import ReportButton from '../../components/ReportButton.jsx';
import TotalHeader from '../../components/TotalHeader.jsx';
import ItemCard from '../../components/ItemCard.jsx';
import { Aurora, ErrorToast, OfflineBanner, Sheet, Spinner, MobileActions } from '../../components/ui.jsx';
import { UndoToasts, useUndoable } from '../../components/undo.jsx';

const ORDER = { PENDING: 0, VOID_REQUESTED: 1, DISPUTED: 2, CONFIRMED: 3, VOIDED: 4 };

export function NoTab() {
  const { t } = useT();
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <Aurora />
      <div className="glass max-w-sm rounded-4xl p-8 animate-rise">
        <div className="text-6xl">📷</div>
        <h1 className="mt-4 text-2xl font-black">{t('scanTitle')}</h1>
        <p className="mt-2 text-content/80">{t('scanBody')}</p>
        <Link to="/staff" className="mt-6 inline-block text-sm text-content/70 underline">{t('staffLogin')}</Link>
      </div>
    </div>
  );
}

export function ClosedView({ session }) {
  const { t } = useT();
  const site = useSite();
  const paid = ['CASH', 'UPI', 'CARD'].includes(session?.paymentMethod);
  return (
    <div className="grid min-h-screen place-items-center px-4 py-6 text-center sm:px-6 sm:py-10">
      <Aurora />
      <div
        role="status"
        className={`glass relative w-full max-w-[380px] overflow-hidden rounded-[32px] border pt-7 pb-0 shadow-[0_20px_50px_rgba(76,29,149,0.10)] sm:max-w-md md:max-w-lg sm:pt-9 animate-rise ${
          paid
            ? 'border-white/90 bg-white/95 dark:border-emerald-400/25 dark:bg-ink/90'
            : 'border-violet-300/50 bg-white/95 dark:border-violet-400/25 dark:bg-ink/90'
        }`}
      >
        <div className="px-6 sm:px-9">
          <div className="mx-auto inline-flex items-center gap-2.5 rounded-full border border-line/10 bg-white px-4 py-1.5 shadow-[0_4px_14px_rgba(20,20,50,0.06)] dark:bg-white/[0.08]">
            <UnwindMark />
            <span className="font-display text-base font-extrabold tracking-tight text-content sm:text-lg">{site.name}</span>
          </div>

          <div className="relative mx-auto mt-7 flex h-28 w-48 items-center justify-center sm:mt-8 sm:h-32 sm:w-56">
            {paid && (
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 220 120" fill="none" aria-hidden="true">
                <rect x="28" y="14" width="12" height="4" rx="2" transform="rotate(38 28 14)" fill="#F97316" />
                <rect x="14" y="48" width="10" height="4" rx="2" transform="rotate(14 14 48)" fill="#A855F7" />
                <rect x="24" y="88" width="12" height="4" rx="2" transform="rotate(-18 24 88)" fill="#FACC15" />
                <rect x="184" y="42" width="12" height="4" rx="2" transform="rotate(-32 184 42)" fill="#38BDF8" />
                <rect x="176" y="76" width="10" height="4" rx="2" transform="rotate(24 176 76)" fill="#EC4899" />
                <path d="M162 10l2.2 6.8 6.8 2.2-6.8 2.2-2.2 6.8-2.2-6.8-6.8-2.2 6.8-2.2L162 10Z" fill="#10B981" />
                <circle cx="176" cy="14" r="2.2" fill="#059669" />
              </svg>
            )}

            {paid ? (
              <div className="relative grid h-24 w-24 place-items-center rounded-full bg-emerald-500/12 ring-[12px] ring-emerald-500/[0.06] sm:h-28 sm:w-28">
                <span className="grid h-16 w-16 place-items-center rounded-full bg-[#10B981] text-white shadow-[0_12px_28px_rgba(16,185,129,0.42)] sm:h-20 sm:w-20">
                  <svg className="h-9 w-9 sm:h-10 sm:w-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </span>
              </div>
            ) : (
              <div className="grid h-24 w-24 place-items-center rounded-full bg-violet-500/15 text-4xl ring-[12px] ring-violet-500/[0.07] sm:h-28 sm:w-28 sm:text-5xl" aria-hidden="true">
                🥂
              </div>
            )}
          </div>

          <h1 className="mt-4 text-2xl font-black tracking-tight text-content sm:text-3xl">{t(paid ? 'paidClosedTitle' : 'closedTitle')}</h1>
          {paid && (
            <svg className="mx-auto mt-1 h-2.5 w-36 sm:w-44" viewBox="0 0 180 10" fill="none" aria-hidden="true">
              <path d="M4 7.5C52 2.5 128 2.5 176 6.5" stroke="#10B981" strokeOpacity="0.55" strokeWidth="3.5" strokeLinecap="round" />
            </svg>
          )}
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-content/75 sm:text-base">{t(paid ? 'paidClosedBody' : 'closedBody')}</p>
        </div>

        <div className="relative mt-6 w-full sm:mt-8" aria-hidden="true">
          <svg className="block w-full" viewBox="0 0 400 110" fill="none" preserveAspectRatio="xMidYMax slice">
            <path d="M0 44C75 18 145 18 215 36C285 54 345 48 400 28V110H0V44Z" className="fill-[#F3EEFF] dark:fill-violet-500/10" />
            <ellipse cx="64" cy="78" rx="16" ry="7" transform="rotate(-38 64 78)" className="fill-[#DDD6FE]/70 dark:fill-violet-400/15" />
            <ellipse cx="336" cy="80" rx="16" ry="7" transform="rotate(32 336 80)" className="fill-[#DDD6FE]/70 dark:fill-violet-400/15" />
            <g className="stroke-[#C4B5FD] dark:stroke-violet-400/35" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="152" cy="24" r="7" className="fill-white/70 dark:fill-transparent" />
              <path d="M116 26h36l-18 22-18-22Z" className="fill-[#EDE9FE]/80 dark:fill-violet-500/15" />
              <path d="M134 48v24M122 72h24" />
              <rect x="176" y="42" width="32" height="30" rx="4" className="fill-[#EDE9FE]/70 dark:fill-violet-500/15" />
              <circle cx="187" cy="59" r="5" className="fill-white/60 dark:fill-transparent" />
              <circle cx="198" cy="56" r="5" className="fill-white/60 dark:fill-transparent" />
              <path d="M234 10h12v14l7 10v38a3 3 0 0 1-3 3h-20a3 3 0 0 1-3-3V34l7-10V10Z" className="fill-[#EDE9FE]/85 dark:fill-violet-500/15" />
              <path d="M232 10h16" />
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}

export default function TabPage() {
  const { t } = useT();
  const nav = useNavigate();
  const { tab, online } = useTab();
  const [err, setErr] = useState('');
  const [orderTab, setOrderTab] = useState('current');
  const orderMotion = usePanelMotion(orderTab, ['current', 'past']);
  const [review, setReview] = useState(false);
  const [invite, setInvite] = useState(null);
  const [dismissed, setDismissed] = useState(() => new Set());
  const [showCode, setShowCode] = useState(false);
  const [confirming, setConfirming] = useState({});
  const inFlight = useRef(new Set());
  const { queued, queue, undo } = useUndoable(setErr);

  // Bill requested (by the owner) -> everyone is taken to the overall bill. Only on the transition, so "Back to tab" still works.
  const status = tab?.session?.status;
  const prevStatus = useRef(status);
  useEffect(() => {
    if (prevStatus.current === 'OPEN' && status === 'BILLING') nav('/bill');
    prevStatus.current = status;
  }, [status, nav]);

  const seenRounds = useRef({ sessionId: null, ids: new Set() });
  useEffect(() => {
    const ready = readyCustomerRounds(tab);
    const previous = seenRounds.current.sessionId === tab?.session?.id ? seenRounds.current.ids : new Set();
    const shouldOpen = ready.some((round) => !previous.has(round.id));
    seenRounds.current = { sessionId: tab?.session?.id, ids: new Set(ready.map((round) => round.id)) };
    // Open only after the server confirms review is complete, including friends' decisions.
    if (shouldOpen) {
      setOrderTab('current');
      setReview(false);
      setInvite(null);
      setShowCode(true);
    } else if (!ready.length) setShowCode(false);
  }, [tab]);

  if (tab === undefined) return <div className="grid min-h-screen place-items-center"><Aurora /><div className="flex flex-col items-center gap-3"><Spinner />{!online && <p className="px-5 text-center text-content/80">Unable to connect. Your saved orders are safe. Retrying…</p>}</div></div>;
  if (tab === null) return <NoTab />;
  if (tab.pending) return <Navigate to="/waiting" replace />;
  if (tab.session.status === 'CLOSED') return <ClosedView session={tab.session} />;

  const { me, items, session } = tab;
  const showPrices = tab.showPrices !== false;
  const sorted = [...items].sort((a, b) => ORDER[a.status] - ORDER[b.status] || new Date(a.createdAt) - new Date(b.createdAt));
  const pending = items.filter((i) => i.status === 'PENDING');
  const reject = (item) => queue(item.id, { label: item.name, kind: 'dispute' }, () => api.post(`/items/${item.id}/dispute`));
  const submitConfirmation = async (key, url) => {
    if (inFlight.current.has(key) || inFlight.current.has('all') || (key === 'all' && inFlight.current.size)) return;
    inFlight.current.add(key);
    setConfirming((current) => ({ ...current, [key]: true }));
    try { await api.post(url); } catch (e) { setErr(e.message); }
    finally {
      inFlight.current.delete(key);
      setConfirming((current) => { const next = { ...current }; delete next[key]; return next; });
    }
  };
  const confirm = (item) => submitConfirmation(item.id, `/items/${item.id}/confirm`);
  const confirmAll = () => submitConfirmation('all', '/items/confirm-all');
  const decideVoid = (item, approve) => api.post(`/items/${item.id}/void-decision`, { approve }).catch((e) => setErr(e.message));
  const approveMember = (id) => api.post(`/members/${id}/approve`).catch((e) => setErr(e.message));
  const denyMember = (id) => api.post(`/members/${id}/deny`).catch((e) => setErr(e.message));
  const needsVerification = session.awaitingScanCount > 0 || tab.rounds.some((r) => !r.ackedAt);
  const billing = session.status === 'BILLING';
  const codeRounds = readyCustomerRounds(tab);
  const alerts = (tab.activity || []).filter((a) => !a.mine && ['JOINED', 'VOID_ASK', 'CANCELLED'].includes(a.type) && Date.now() - new Date(a.at) < 120_000 && !dismissed.has(a.id));
  const actText = (a) => t(`a_${a.type}`, { by: a.by, n: String(a.n ?? ''), name: a.name ?? '' });
  const newestRound = tab.rounds[tab.rounds.length - 1]?.id;
  const visibleRounds = [...tab.rounds].reverse().filter((r) => orderTab === 'past' ? !!r.ackedAt : !r.ackedAt);
  const openInvite = () => api.post('/session/invite').then(setInvite).catch((e) => setErr(e.message));

  const Action = () => {
    if (billing) return <Link to="/bill" className="btn-primary">🧾 {t('viewBill')}</Link>;
    if (pending.length > 0) return (
      <div className="space-y-2">
        <button
          type="button"
          className="inline-flex w-full items-center justify-center gap-3 rounded-full bg-[#14532D] px-6 py-3 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(20,83,45,0.28)] transition-all hover:bg-[#166534] active:scale-[0.98] disabled:opacity-45"
          disabled={Object.keys(queued).length > 0 || Object.keys(confirming).length > 0}
          onClick={() => setReview(true)}
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-sm font-bold" aria-hidden="true">✓</span>
          <span>{t('confirmAll')} ({pending.length})</span>
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
        <p className="px-2 text-center text-xs text-content/80">{t('confirmAllHint')}</p>
      </div>
    );
    if (me.isOwner && needsVerification) return <p className="px-2 text-center text-sm text-amber-glow">{t('verifyBeforeBill')}</p>;
    if (me.isOwner) return (
      <button
        type="button"
        className="inline-flex w-full items-center justify-center gap-3 rounded-full bg-[#14532D] px-6 py-3 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(20,83,45,0.28)] transition-all hover:bg-[#166534] active:scale-[0.98] disabled:opacity-45"
        disabled={!items.length}
        onClick={() => api.post('/session/request-bill').catch((e) => setErr(e.message))}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-white" aria-hidden="true">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
            <path d="M8 7h8" />
            <path d="M8 11h8" />
            <path d="M8 15h5" />
          </svg>
        </span>
        <span>{t('requestBill')}</span>
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
    );
    return <p className="px-2 text-center text-sm text-content/75">{t('onlyOwner')}</p>;
  };

  return (
    <div className="min-h-screen lg:pb-12">
      <Aurora />
      <OfflineBanner show={!online} text={t('offline')} />
      <TotalHeader tab={tab} onInvite={me.isOwner ? openInvite : undefined} />

      <main className="mx-auto grid grid-cols-1 max-w-5xl gap-5 px-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 space-y-3">
          {alerts.map((a) => (
            <div key={a.id} className="glass flex items-center gap-3 rounded-3xl border border-amber-glow/60 bg-amber-glow/10 p-4 animate-rise" role="alert">
              <div className="text-2xl">⚠️</div>
              <div className="flex-1 font-semibold">{actText(a)}</div>
              <button className="min-h-[44px] rounded-xl bg-tint/10 px-3 text-sm font-semibold" onClick={() => setDismissed((d) => new Set(d).add(a.id))}>{t('dismiss')}</button>
            </div>
          ))}
          {tab.pendingMembers.map((m) => (
            <div key={m.id} className="glass flex flex-wrap items-center gap-3 rounded-3xl border border-violet-400/40 p-4 animate-rise">
              <div className="text-3xl">🙋</div>
              <div className="min-w-0 flex-1 break-words font-bold">{m.name} <span className="font-normal text-content/80">{t('wantsJoin')}</span></div>
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:flex-col">
                <button className="btn-primary !w-auto" onClick={() => approveMember(m.id)}>{t('approve')}</button>
                <button className="btn-danger !w-auto" onClick={() => denyMember(m.id)}>{t('deny')}</button>
              </div>
            </div>
          ))}

          <div className="glass customer-order-tabs relative grid grid-cols-2 gap-2 rounded-2xl p-2" role="tablist" aria-label={t('orders')}>
            <span aria-hidden="true" className="customer-order-indicator" style={{ transform: orderTab === 'past' ? 'translateX(calc(100% + 8px))' : 'translateX(0)' }} />
            {['current', 'past'].map((key) => (
              <button key={key} id={`tab-${key}`} role="tab" aria-selected={orderTab === key} aria-controls="order-panel" onClick={() => setOrderTab(key)} className={`relative z-10 min-h-[48px] min-w-0 break-words rounded-xl px-2 py-2 text-sm font-bold sm:text-base ${orderTab === key ? 'text-white' : 'text-content/75'}`}>
                {t(key)} ({tab.rounds.filter((r) => key === 'past' ? !!r.ackedAt : !r.ackedAt).length})
              </button>
            ))}
          </div>
          <div ref={orderMotion} id="order-panel" role="tabpanel" aria-labelledby={`tab-${orderTab}`} className="space-y-3">
          {visibleRounds.length === 0 && (
            orderTab === 'current' && tab.rounds.some((r) => !!r.ackedAt) ? (
              <div className="glass rounded-3xl border border-emerald-400/40 bg-emerald-500/[0.06] p-6 text-center shadow-[0_8px_24px_rgba(16,185,129,0.08)] animate-rise sm:p-8">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-500/15 ring-8 ring-emerald-500/10">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-[#10B981] text-white shadow-[0_6px_16px_rgba(16,185,129,0.35)]">
                    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  </span>
                </div>
                <p className="mt-4 text-base font-extrabold text-content sm:text-lg">{t('allVerified')}</p>
                <p className="mt-1 text-sm font-medium text-content/70">{t('allVerifiedSub')}</p>
                <button
                  type="button"
                  onClick={() => setOrderTab('past')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-4 py-2 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/20 active:scale-95 dark:text-emerald-300"
                >
                  <span>{t('past')} ({tab.rounds.filter((r) => !!r.ackedAt).length})</span>
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              </div>
            ) : (
              <div className="glass rounded-4xl p-10 text-center text-content/80 animate-rise">
                <div className="text-5xl">🍹</div>
                <p className="mt-3">{t(orderTab === 'past' ? 'noPast' : 'noCurrent')}</p>
              </div>
            )
          )}

          {visibleRounds.map((r) => {
            const list = sorted.filter((i) => i.roundId === r.id);
            const allDone = list.length > 0 && list.every((i) => i.status !== 'PENDING');
            return (
              <div key={r.id} className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 px-1 pt-2 text-sm font-semibold uppercase tracking-widest text-content/70">
                  <span>{t('round')} {r.n}</span><span>· {timeOf(r.claimedAt)}</span>
                  {r.ackedAt && <span className="chip border-mint/40 bg-mint/10 text-mint normal-case tracking-normal">✓ {t('verified')}</span>}
                </div>
                {allDone && r.ackCode && <div className="rounded-2xl bg-mint/15 px-3 py-2 text-sm font-semibold text-mint">✓ {t('codeReady')}</div>}
                {list.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    me={me}
                    showPrices={showPrices}
                    queued={queued[item.id]?.kind || ((confirming[item.id] || confirming.all) && item.status === 'PENDING' ? 'confirm' : undefined)}
                    onConfirm={() => confirm(item)}
                    onDispute={() => reject(item)}
                    onVoid={(a) => decideVoid(item, a)}
                  />
                ))}
              </div>
            );
          })}
          </div>
          {tab.activity?.length > 0 && (
            <details className="glass rounded-3xl p-4">
              <summary className="cursor-pointer text-sm font-semibold uppercase tracking-widest text-content/80">{t('activity')}</summary>
              <ul className="mt-3 space-y-2">
                {tab.activity.slice(0, 8).map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 text-sm text-content/90">
                    <span>{actText(a)}{a.mine && <span className="ml-1 text-content/60">({t('you')})</span>}</span>
                    <span className="shrink-0 text-content/60">{timeOf(a.at)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="text-center"><ReportButton /></div>
        </section>

        <aside className="hidden lg:block">
          <div className="glass sticky top-40 space-y-4 rounded-4xl p-5">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-content/70">{t('members')}</h2>
            <ul className="space-y-2">
              {tab.members.map((m) => (
                <li key={m.id} className="flex items-center gap-2"><span className="text-xl">{m.isOwner ? '👑' : '🧑'}</span>{m.name}{m.id === me.id && <span className="chip border-line/15 text-content/75">{t('you')}</span>}</li>
              ))}
            </ul>
            <Action />
          </div>
        </aside>
      </main>

      <MobileActions>
        {codeRounds.length > 0 && <button onClick={() => setShowCode(true)} className="btn-green">📲 {t('codeBtn')}</button>}
        <Action />
      </MobileActions>
      {codeRounds.length > 0 && <button onClick={() => setShowCode(true)} className="btn-green !w-auto fixed bottom-8 right-8 z-40 hidden lg:flex">📲 {t('codeBtn')}</button>}
      <Sheet
        open={showCode && codeRounds.length > 0}
        onClose={() => setShowCode(false)}
        title={(() => {
          const waiterName = tab?.items?.find((i) => i.roundId === codeRounds[0]?.id)?.waiter || tab?.items?.[0]?.waiter;
          return waiterName ? `Show QR to ${waiterName} 🙋‍♂️` : 'Show QR to your waiter 🙋‍♂️';
        })()}
      >
        <div className="space-y-4">
          {codeRounds.map((r) => {
            const label = `${t('round')} ${r.n}`;
            // Excavate a small centre area; render the label in HTML so the loaded
            // Sora / Tamil fonts stay crisp instead of tiny text inside an SVG image.
            const labelImage = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="88" height="36"><rect width="88" height="36" fill="white"/></svg>');
            return <div key={r.id} className="rounded-2xl bg-tint/5 p-3 text-center">
              <div className="mb-4 font-display text-xl font-extrabold text-accent">{label}</div>
              <div className="mx-auto inline-block rounded-3xl bg-gradient-to-br from-indigo-500/25 via-purple-500/20 to-cyan-400/25 p-1.5 shadow-lg shadow-indigo-500/10">
                <div className="qr-frame !m-0 !rounded-[20px] !bg-white !p-3">
                  <div className="relative">
                    <QRCodeSVG value={r.ackCode} size={256} fgColor="#312E81" bgColor="#FFFFFF" level="H" minVersion={4} marginSize={2} title={label} imageSettings={{ src: labelImage, width: 88, height: 36, excavate: true }} />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                      <div className="flex items-center justify-center bg-white p-[2px]" style={{ width: '34.375%', height: '14.0625%' }}>
                        <span className={`flex h-full w-full items-center justify-center whitespace-nowrap rounded-md border border-indigo-200 bg-indigo-50 font-display font-extrabold leading-none text-indigo-800 ${r.n > 99 ? 'text-xs' : 'text-sm'}`}>{label}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-4">
                <span className="inline-block rounded-2xl border border-indigo-400/25 bg-indigo-500/10 px-5 py-2 text-3xl font-black tracking-[.22em] text-indigo-700 [[data-theme='dark']_&]:border-emerald-400/30 [[data-theme='dark']_&]:bg-emerald-500/15 [[data-theme='dark']_&]:text-emerald-300">
                  {r.ackCode}
                </span>
              </div>
              <p className="mt-3 text-sm text-content/80">{t('showWaiterBody')}</p>
            </div>;
          })}
        </div>
      </Sheet>

      <Sheet open={review} onClose={() => setReview(false)} title={t('reviewTitle')}>
        <ul className="mb-4 divide-y divide-line/10">
          {pending.map((i) => {
            const lineTotal = i.amount ?? (i.price ?? 0) * i.qty;
            const highAlert = i.qty >= 6 || (showPrices && lineTotal >= 200000);
            return (
              <li key={i.id} className={`flex items-center gap-3 py-3 ${highAlert ? '-mx-2 rounded-2xl border border-amber-glow/60 bg-amber-glow/10 px-2' : ''}`}>
                <span className="grid h-10 min-w-[2.5rem] place-items-center rounded-xl bg-tint/10 px-2 text-lg font-extrabold">{i.qty}</span>
                <span className="min-w-0 flex-1 font-semibold leading-tight">
                  {i.name}
                  {i.offer && <span className="ml-2 inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">{i.offer.label}</span>}
                  {highAlert && <span className="chip ml-2 border-amber-glow/60 bg-amber-glow/20 text-amber-glow">⚠ {t('checkQty')}</span>}
                  {tab.rounds.length > 1 && i.roundId === newestRound && <span className="chip ml-2 border-amber-glow/50 bg-amber-glow/15 text-amber-glow">{t('reviewNew')}</span>}
                </span>
                {showPrices && (
                  <span className="text-right font-bold tabular-nums">
                    <span>{rupees(lineTotal)}</span>
                    {i.discount > 0 && <span className="block text-xs font-normal text-content/50 line-through">{rupees(i.price * i.qty)}</span>}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {showPrices && (
          <>
            <div className="mb-4 flex items-center justify-between text-xl font-extrabold"><span>{t('subtotal')}</span><span>{rupees(pending.reduce((n, i) => n + (i.amount ?? i.price * i.qty), 0))}</span></div>
            <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">{t('subtotalHint')}</p>
          </>
        )}
        <p className="mb-3 rounded-2xl bg-tint/[0.07] px-3 py-2 text-center text-sm text-content/90">🔒 {t('trustLine')}</p>
        <button
          type="button"
          className="inline-flex w-full items-center justify-center gap-3 rounded-full bg-[#14532D] px-6 py-3 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(20,83,45,0.28)] transition-all hover:bg-[#166534] active:scale-[0.98] disabled:opacity-45"
          disabled={Object.keys(confirming).length > 0 || Object.keys(queued).length > 0}
          onClick={() => { setReview(false); confirmAll(); }}
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-sm font-bold" aria-hidden="true">✓</span>
          <span>{pending.some((i) => i.qty >= 6 || (i.amount ?? i.price * i.qty) >= 200000) ? t('yesChecked') : t('yesConfirm')}</span>
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </Sheet>

      <Sheet open={!!invite} onClose={() => setInvite(null)} title={`👥 ${t('invite')}`}>
        {invite && (
          <div className="text-center">
            <div className="qr-frame"><QRCodeSVG value={`${window.location.origin}/j/${invite.token}`} size={220} /></div>
            <p className="mt-4 text-content/85">{t('inviteBody')}</p>
          </div>
        )}
      </Sheet>

      <UndoToasts queued={queued} undo={undo} />
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
