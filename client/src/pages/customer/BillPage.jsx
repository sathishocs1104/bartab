import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../../lib/api.js';
import { markSelfClose } from '../../lib/voice.js';
import { useT } from '../../lib/i18n.jsx';
import { rupees } from '../../lib/format.js';
import { useTab } from '../../components/CustomerContext.jsx';
import TotalHeader from '../../components/TotalHeader.jsx';
import ItemCard from '../../components/ItemCard.jsx';
import { Aurora, ErrorToast, OfflineBanner, Spinner } from '../../components/ui.jsx';
import { UndoToasts, useUndoable } from '../../components/undo.jsx';
import { NoTab } from './TabPage.jsx';

export default function BillPage() {
  const { t } = useT();
  const { tab, online } = useTab();
  const [bill, setBill] = useState(null);
  const [err, setErr] = useState('');
  const { queued, queue, undo } = useUndoable(setErr);

  // The amount ALWAYS comes from the server; refetch whenever the live tab changes.
  useEffect(() => {
    if (tab && !tab.pending) api.get('/session/bill').then(setBill).catch(() => {});
  }, [tab]);

  if (tab === undefined) return <div className="grid min-h-screen place-items-center"><Aurora /><Spinner /></div>;
  if (tab === null) return <NoTab />;
  if (tab.pending) return <Navigate to="/waiting" replace />;
  if (tab.session.status === 'OPEN') return <Navigate to="/tab" replace />;

  const { me, items } = tab;
  const pending = items.filter((i) => i.status === 'PENDING');
  const unresolved = items.filter((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED');
  const closed = tab.session.status === 'CLOSED';
  const canClose = me.isOwner && !closed && pending.length === 0 && unresolved.length === 0;
  const closeTab = () => { if (window.confirm(t('closeAsk'))) { markSelfClose(); api.post('/session/close').catch((e) => setErr(e.message)); } };

  const dispute = (item) => queue(item.id, { label: item.name, kind: 'dispute' }, () => api.post(`/items/${item.id}/dispute`));
  const confirmAll = () => queue('all', { label: `${t('confirmAll')} (${pending.length})`, kind: 'confirm' }, () => api.post('/items/confirm-all'));

  return (
    <div className="min-h-screen pb-44 lg:pb-12">
      <Aurora />
      <OfflineBanner show={!online} text={t('offline')} />
      <TotalHeader tab={tab} />

      <main className="mx-auto grid max-w-5xl gap-5 px-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="space-y-3">
          <h1 className="px-1 text-2xl font-black">🧾 {t('billTitle')}</h1>

          {pending.length > 0 && (
            <>
              <p className="px-1 font-semibold text-amber-glow">{t('mustConfirm')}</p>
              {pending.map((i) => (
                <ItemCard key={i.id} item={i} me={me} queued={queued[i.id]?.kind} onDispute={() => dispute(i)} />
              ))}
            </>
          )}

          {unresolved.length > 0 && (
            <>
              <p className="px-1 font-semibold text-rose-glow">{t('resolving')}</p>
              {unresolved.map((i) => <ItemCard key={i.id} item={i} me={{ ...me, isOwner: false }} />)}
            </>
          )}

          {bill && bill.lines.length > 0 && (
            <div className="glass rounded-4xl p-5 animate-rise">
              <div className="mb-3 text-sm font-semibold uppercase tracking-widest text-white/75">{t('receipt')}</div>
              <ul className="divide-y divide-white/10">
                {bill.lines.map((l) => (
                  <li key={`${l.name}-${l.price}`} className="flex items-center gap-3 py-3">
                    <span className="grid h-10 min-w-[2.5rem] place-items-center rounded-xl bg-white/10 px-2 text-lg font-extrabold">{l.qty}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-tight">{l.name}</span>
                      <span className="text-sm text-white/75">{rupees(l.price)} each</span>
                    </span>
                    <span className="text-lg font-bold">{rupees(l.amount)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex items-center justify-between border-t border-white/20 pt-3 text-xl font-extrabold"><span>{t('subtotal')}</span><span>{rupees(bill.total)}</span></div>
            </div>
          )}
        </section>

        <aside className={`space-y-4 ${pending.length + unresolved.length === 0 ? 'order-first lg:order-none' : ''}`}>
          <div className="glass rounded-4xl p-6 text-center animate-rise">
            <div className="text-sm font-semibold uppercase tracking-widest text-white/70">{t('paid')}</div>
            <div className="mt-1 text-6xl font-black gradient-text">{bill ? rupees(bill.total) : '…'}</div>
            {bill && bill.memberCount > 1 && (
              <div className="mt-4 rounded-2xl bg-white/[0.06] p-4">
                <div className="text-sm text-white/75">{t('perPerson')} ({bill.memberCount} {t('people')})</div>
                <div className="text-3xl font-extrabold">{rupees(bill.perMember)}</div>
              </div>
            )}
          </div>

          {bill && bill.total > 0 && bill.blockers === 0 && pending.length === 0 && !closed && (
            <div className="glass rounded-4xl p-6 text-center animate-rise">
              <div className="font-bold">{t('payUpi')}</div>
              <div className="mx-auto mt-4 w-fit rounded-3xl bg-white p-4"><QRCodeSVG value={bill.upiUri} size={190} /></div>
              <p className="mt-3 text-sm text-white/75">{t('scanPay')}</p>
              <p className="mt-1 text-xs text-white/70">{t('billSoon')}</p>
            </div>
          )}

          {canClose && <button className="btn-green" onClick={closeTab}>✓ {t('closeTab')}</button>}
          <Link to="/tab" className="btn-ghost hidden lg:flex">{t('back')}</Link>
        </aside>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 lg:hidden">
        <div className="glass-strong mx-auto max-w-lg space-y-3 rounded-t-4xl px-4 pt-4 pb-safe">
          {me.isOwner && pending.length > 0 && !closed
            ? <button className="btn-green" onClick={confirmAll}>✓ {t('confirmAll')} ({pending.length})</button>
            : <Link to="/tab" className="btn-ghost">{t('back')}</Link>}
        </div>
      </div>
      {me.isOwner && pending.length > 0 && !closed && (
        <div className="mx-auto mt-5 hidden max-w-5xl px-4 lg:block"><button className="btn-green !max-w-sm" onClick={confirmAll}>✓ {t('confirmAll')} ({pending.length})</button></div>
      )}

      <UndoToasts queued={queued} undo={undo} />
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
