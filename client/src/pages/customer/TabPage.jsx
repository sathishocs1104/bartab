import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../../lib/api.js';
import { rupees, timeOf } from '../../lib/format.js';
import { useT } from '../../lib/i18n.jsx';
import { useTab } from '../../components/CustomerContext.jsx';
import ReportButton from '../../components/ReportButton.jsx';
import TotalHeader from '../../components/TotalHeader.jsx';
import ItemCard from '../../components/ItemCard.jsx';
import { Aurora, ErrorToast, OfflineBanner, Sheet, Spinner } from '../../components/ui.jsx';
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
        <p className="mt-2 text-white/80">{t('scanBody')}</p>
        <Link to="/staff" className="mt-6 inline-block text-sm text-white/70 underline">{t('staffLogin')}</Link>
      </div>
    </div>
  );
}

function ClosedView() {
  const { t } = useT();
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <Aurora />
      <div className="glass max-w-sm rounded-4xl p-8 animate-rise">
        <div className="text-6xl">🥂</div>
        <h1 className="mt-4 text-2xl font-black">{t('closedTitle')}</h1>
        <p className="mt-2 text-white/80">{t('closedBody')}</p>
      </div>
    </div>
  );
}

export default function TabPage() {
  const { t } = useT();
  const nav = useNavigate();
  const { tab, online } = useTab();
  const [err, setErr] = useState('');
  const [review, setReview] = useState(false);
  const [invite, setInvite] = useState(null);
  const [dismissed, setDismissed] = useState(() => new Set());
  const [showCode, setShowCode] = useState(false);
  const { queued, queue, undo } = useUndoable(setErr);

  // Bill requested (by the owner) -> everyone is taken to the overall bill. Only on the transition, so "Back to tab" still works.
  const status = tab?.session?.status;
  const prevStatus = useRef(status);
  useEffect(() => {
    if (prevStatus.current === 'OPEN' && status === 'BILLING') nav('/bill');
    prevStatus.current = status;
  }, [status, nav]);

  if (tab === undefined) return <div className="grid min-h-screen place-items-center"><Aurora /><Spinner /></div>;
  if (tab === null) return <NoTab />;
  if (tab.pending) return <Navigate to="/waiting" replace />;
  if (tab.session.status === 'CLOSED') return <ClosedView />;

  const { me, items, session } = tab;
  const sorted = [...items].sort((a, b) => ORDER[a.status] - ORDER[b.status] || new Date(a.createdAt) - new Date(b.createdAt));
  const pending = items.filter((i) => i.status === 'PENDING');
  const reject = (item) => queue(item.id, { label: item.name, kind: 'dispute' }, () => api.post(`/items/${item.id}/dispute`));
  const confirmAll = () => queue('all', { label: `${t('confirmAll')} (${pending.length})`, kind: 'confirm' }, () => api.post('/items/confirm-all'));
  const decideVoid = (item, approve) => api.post(`/items/${item.id}/void-decision`, { approve }).catch((e) => setErr(e.message));
  const approveMember = (id) => api.post(`/members/${id}/approve`).catch((e) => setErr(e.message));
  const billing = session.status === 'BILLING';
  // Batches fully confirmed and not yet verified by the waiter: their code must be reachable WITHOUT scrolling a long list.
  const readyRounds = tab.rounds.filter((r) => r.ackCode && items.some((i) => i.roundId === r.id) && items.filter((i) => i.roundId === r.id).every((i) => i.status !== 'PENDING'));
  const alerts = (tab.activity || []).filter((a) => !a.mine && ['JOINED', 'VOID_ASK'].includes(a.type) && Date.now() - new Date(a.at) < 120_000 && !dismissed.has(a.id));
  const actText = (a) => t(`a_${a.type}`, { by: a.by, n: String(a.n ?? ''), name: a.name ?? '' });
  const newestRound = tab.rounds[tab.rounds.length - 1]?.id;
  const openInvite = () => api.post('/session/invite').then(setInvite).catch((e) => setErr(e.message));

  const Action = () => {
    if (billing) return <Link to="/bill" className="btn-primary">🧾 {t('viewBill')}</Link>;
    if (me.isOwner && pending.length > 0) return (
      <div className="space-y-2">
        <button className="btn-green" disabled={!!queued.all} onClick={() => setReview(true)}>✓ {t('confirmAll')} ({pending.length})</button>
        <p className="px-2 text-center text-xs text-white/80">{t('confirmAllHint')}</p>
      </div>
    );
    if (me.isOwner) return <button className="btn-primary" disabled={!items.length} onClick={() => api.post('/session/request-bill').catch((e) => setErr(e.message))}>🧾 {t('requestBill')}</button>;
    return <p className="px-2 text-center text-sm text-white/75">{t('onlyOwner')}</p>;
  };

  return (
    <div className="min-h-screen pb-44 lg:pb-12">
      <Aurora />
      <OfflineBanner show={!online} text={t('offline')} />
      <TotalHeader tab={tab} onInvite={me.isOwner ? openInvite : undefined} />

      <main className="mx-auto grid max-w-5xl gap-5 px-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="space-y-3">
          {alerts.map((a) => (
            <div key={a.id} className="glass flex items-center gap-3 rounded-3xl border border-amber-glow/60 bg-amber-glow/10 p-4 animate-rise" role="alert">
              <div className="text-2xl">⚠️</div>
              <div className="flex-1 font-semibold">{actText(a)}</div>
              <button className="min-h-[44px] rounded-xl bg-white/10 px-3 text-sm font-semibold" onClick={() => setDismissed((d) => new Set(d).add(a.id))}>{t('dismiss')}</button>
            </div>
          ))}
          {tab.pendingMembers.map((m) => (
            <div key={m.id} className="glass flex items-center gap-3 rounded-3xl border border-violet-400/40 p-4 animate-rise">
              <div className="text-3xl">🙋</div>
              <div className="flex-1 font-bold">{m.name} <span className="font-normal text-white/80">{t('wantsJoin')}</span></div>
              <button className="btn-primary !w-auto" onClick={() => approveMember(m.id)}>{t('approve')}</button>
            </div>
          ))}

          {sorted.length === 0 && (
            <div className="glass rounded-4xl p-10 text-center text-white/80 animate-rise">
              <div className="text-5xl">🍹</div>
              <p className="mt-3">{t('noItems')}</p>
            </div>
          )}

          {[...tab.rounds].reverse().map((r) => {
            const list = sorted.filter((i) => i.roundId === r.id);
            const allDone = list.length > 0 && list.every((i) => i.status !== 'PENDING');
            return (
              <div key={r.id} className="space-y-3">
                <div className="flex items-center gap-2 px-1 pt-2 text-sm font-semibold uppercase tracking-widest text-white/70">
                  <span>{t('round')} {r.n}</span><span>· {timeOf(r.claimedAt)}</span>
                  {r.ackedAt && <span className="chip border-mint/40 bg-mint/10 text-mint normal-case tracking-normal">✓ {t('verified')}</span>}
                </div>
                {me.isOwner && allDone && r.ackCode && <div className="rounded-2xl bg-mint/15 px-3 py-2 text-sm font-semibold text-mint">✓ {t('codeReady')}</div>}
                {list.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    me={me}
                    queued={queued[item.id]?.kind || (queued.all && item.status === 'PENDING' ? 'confirm' : undefined)}
                    onDispute={() => reject(item)}
                    onVoid={(a) => decideVoid(item, a)}
                  />
                ))}
              </div>
            );
          })}
          {tab.activity?.length > 0 && (
            <details className="glass rounded-3xl p-4">
              <summary className="cursor-pointer text-sm font-semibold uppercase tracking-widest text-white/80">{t('activity')}</summary>
              <ul className="mt-3 space-y-2">
                {tab.activity.slice(0, 8).map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 text-sm text-white/90">
                    <span>{actText(a)}{a.mine && <span className="ml-1 text-white/60">({t('you')})</span>}</span>
                    <span className="shrink-0 text-white/60">{timeOf(a.at)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="text-center"><ReportButton /></div>
        </section>

        <aside className="hidden lg:block">
          <div className="glass sticky top-40 space-y-4 rounded-4xl p-5">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-white/70">{t('members')}</h2>
            <ul className="space-y-2">
              {tab.members.map((m) => (
                <li key={m.id} className="flex items-center gap-2"><span className="text-xl">{m.isOwner ? '👑' : '🧑'}</span>{m.name}{m.id === me.id && <span className="chip border-white/15 text-white/75">{t('you')}</span>}</li>
              ))}
            </ul>
            <Action />
          </div>
        </aside>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 lg:hidden">
        <div className="glass-strong mx-auto max-w-lg rounded-t-4xl px-4 pt-4 pb-safe"><Action /></div>
      </div>

      {readyRounds.length > 0 && !showCode && (
        <button onClick={() => setShowCode(true)} className="fixed right-4 bottom-[calc(var(--safe-b)+118px)] z-[45] flex min-h-[56px] items-center gap-2 rounded-full bg-gradient-to-br from-emerald-300 to-mint px-5 text-base font-extrabold text-[#04140d] shadow-[0_10px_40px_-8px_rgba(46,230,166,.8)] animate-pulseGlow lg:bottom-8 lg:right-8">
          📲 {t('codeBtn')}
        </button>
      )}
      {showCode && readyRounds.length > 0 && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/90 px-4 py-6 backdrop-blur-md animate-fade" role="dialog" aria-modal="true">
          <div className="mx-auto max-w-sm space-y-4">
            <h2 className="text-center text-2xl font-extrabold text-mint">{t('showWaiter')}</h2>
            {readyRounds.map((r) => (
              <div key={r.id} className="glass-strong rounded-4xl p-5 text-center">
                <div className="text-sm font-semibold uppercase tracking-widest text-white/80">{t('round')} {r.n}</div>
                <div className="mx-auto mt-3 w-fit rounded-3xl bg-white p-4"><QRCodeSVG value={r.ackCode} size={240} /></div>
                <div className="mt-4 text-5xl font-black tracking-[.25em]">{r.ackCode}</div>
              </div>
            ))}
            <p className="text-center text-sm text-white/80">{t('showWaiterBody')}</p>
            <button className="btn-ghost" onClick={() => setShowCode(false)}>{t('close')}</button>
          </div>
        </div>
      )}

      <Sheet open={review} onClose={() => setReview(false)} title={t('reviewTitle')}>
        <ul className="mb-4 max-h-[50vh] divide-y divide-white/10 overflow-y-auto">
          {pending.map((i) => (
            <li key={i.id} className={`flex items-center gap-3 py-3 ${i.qty >= 6 || i.price * i.qty >= 200000 ? '-mx-2 rounded-2xl border border-amber-glow/60 bg-amber-glow/10 px-2' : ''}`}>
              <span className="grid h-10 min-w-[2.5rem] place-items-center rounded-xl bg-white/10 px-2 text-lg font-extrabold">{i.qty}</span>
              <span className="min-w-0 flex-1 font-semibold leading-tight">{i.name}{(i.qty >= 6 || i.price * i.qty >= 200000) && <span className="chip ml-2 border-amber-glow/60 bg-amber-glow/20 text-amber-glow">⚠ {t('checkQty')}</span>}{tab.rounds.length > 1 && i.roundId === newestRound && <span className="chip ml-2 border-amber-glow/50 bg-amber-glow/15 text-amber-glow">{t('reviewNew')}</span>}</span>
              <span className="font-bold">{rupees(i.price * i.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="mb-4 flex items-center justify-between text-xl font-extrabold"><span>{t('subtotal')}</span><span>{rupees(pending.reduce((n, i) => n + i.price * i.qty, 0))}</span></div>
        <p className="mb-3 rounded-2xl bg-white/[0.07] px-3 py-2 text-center text-sm text-white/90">🔒 {t('trustLine')}</p>
        <button className="btn-green" onClick={() => { setReview(false); confirmAll(); }}>✓ {pending.some((i) => i.qty >= 6 || i.price * i.qty >= 200000) ? t('yesChecked') : t('yesConfirm')}</button>
      </Sheet>

      <Sheet open={!!invite} onClose={() => setInvite(null)} title={`👥 ${t('invite')}`}>
        {invite && (
          <div className="text-center">
            <div className="mx-auto w-fit rounded-3xl bg-white p-4"><QRCodeSVG value={`${window.location.origin}/j/${invite.token}`} size={220} /></div>
            <p className="mt-4 text-white/85">{t('inviteBody')}</p>
          </div>
        )}
      </Sheet>

      <UndoToasts queued={queued} undo={undo} />
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
