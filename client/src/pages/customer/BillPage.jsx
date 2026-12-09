import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useT } from '../../lib/i18n.jsx';
import { rupees } from '../../lib/format.js';
import { useTab } from '../../components/CustomerContext.jsx';
import TotalHeader from '../../components/TotalHeader.jsx';
import BillCharges from '../../components/BillCharges.jsx';
import RoundBill from '../../components/RoundBill.jsx';
import ItemCard from '../../components/ItemCard.jsx';
import { Aurora, ErrorToast, OfflineBanner, Spinner, MobileActions } from '../../components/ui.jsx';
import { UndoToasts, useUndoable } from '../../components/undo.jsx';
import { NoTab, ClosedView } from './TabPage.jsx';

export default function BillPage() {
  const { t } = useT();
  const { tab, online } = useTab();
  const [bill, setBill] = useState(null);
  const [err, setErr] = useState('');
  const { queued, queue, undo } = useUndoable(setErr);

  // The amount ALWAYS comes from the server; refetch whenever the live tab changes.
  useEffect(() => {
    if (tab && !tab.pending && tab.session.status !== 'CLOSED') api.get('/session/bill').then(setBill).catch(() => {});
  }, [tab]);

  if (tab === undefined) return <div className="grid min-h-screen place-items-center"><Aurora /><div className="flex flex-col items-center gap-3"><Spinner />{!online && <p className="px-5 text-center text-content/80">Unable to connect. Your saved orders are safe. Retrying…</p>}</div></div>;
  if (tab === null) return <NoTab />;
  if (tab.pending) return <Navigate to="/waiting" replace />;
  if (tab.session.status === 'CLOSED') return <ClosedView session={tab.session} />;
  if (tab.session.status === 'OPEN') return <Navigate to="/tab" replace />;

  const { me, items } = tab;
  const showPrices = tab.showPrices !== false && bill?.showPrices !== false;
  const confirmedQty = tab.totals.confirmedCount;
  const pending = items.filter((i) => i.status === 'PENDING');
  const unresolved = items.filter((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED');
  const closed = tab.session.status === 'CLOSED';

  const dispute = (item) => queue(item.id, { label: item.name, kind: 'dispute' }, () => api.post(`/items/${item.id}/dispute`));
  const confirm = (item) => queue(item.id, { label: item.name, kind: 'confirm' }, () => api.post(`/items/${item.id}/confirm`));
  const confirmAll = () => queue('all', { label: `${t('confirmAll')} (${pending.length})`, kind: 'confirm' }, () => api.post('/items/confirm-all'));

  return (
    <div className="min-h-screen lg:pb-12">
      <Aurora />
      <OfflineBanner show={!online} text={t('offline')} />
      <TotalHeader tab={tab} />

      <main className="mx-auto grid grid-cols-1 max-w-5xl gap-5 px-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0 space-y-3">
          <h1 className="px-1 text-2xl font-black">🧾 {t('billTitle')}</h1>

          {pending.length > 0 && (
            <>
              <p className="px-1 font-semibold text-amber-glow">{t('mustConfirm')}</p>
              {pending.map((i) => (
                <ItemCard key={i.id} item={i} me={me} showPrices={showPrices} queued={queued[i.id]?.kind || (queued.all ? 'confirm' : undefined)} onConfirm={() => confirm(i)} onDispute={() => dispute(i)} />
              ))}
            </>
          )}

          {unresolved.length > 0 && (
            <>
              <p className="px-1 font-semibold text-rose-glow">{t('resolving')}</p>
              {unresolved.map((i) => <ItemCard key={i.id} item={i} me={{ ...me, isOwner: false }} showPrices={showPrices} />)}
            </>
          )}

          {bill && bill.lines.length > 0 && (
            <div className="glass rounded-4xl p-5 animate-rise">
              <div className="mb-3 text-sm font-semibold uppercase tracking-widest text-content/75">{t('receipt')}</div>
              <RoundBill rounds={bill.rounds} showPrices={showPrices} />
              {showPrices && <BillCharges bill={bill} subtotalHint={t('subtotalHint')} />}
            </div>
          )}
        </section>

        <aside className={`space-y-4 ${pending.length + unresolved.length === 0 ? 'order-first lg:order-none' : ''}`}>
          <div className="glass rounded-4xl p-6 text-center animate-rise">
            {showPrices ? (
              <>
                <div className="text-sm font-semibold uppercase tracking-widest text-content/70">{t('finalTotal')}</div>
                <div className="mt-1 break-all text-4xl sm:text-6xl font-black gradient-text">{bill ? rupees(bill.total) : '…'}</div>
                {bill && <p className="mt-2 text-sm text-content/75">{t('taxIncluded')}</p>}
              </>
            ) : (
              <>
                <div className="text-sm font-semibold uppercase tracking-widest text-content/70">{t('orders')}</div>
                <div className="mt-1 text-3xl font-black text-content sm:text-4xl">{confirmedQty} {confirmedQty === 1 ? t('item') : t('items')}</div>
              </>
            )}
            {bill && bill.lines.length > 0 && (
              <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-tint/[0.06] px-3 py-1 text-xs font-semibold text-content/75 lg:hidden">
                <span aria-hidden="true">↓</span>
                <span>{t('billBelowHint')}</span>
              </p>
            )}
            {showPrices && bill && !bill.sponsorPays && bill.memberCount > 1 && (
              <div className="mt-4 rounded-2xl bg-tint/[0.06] p-4">
                <div className="text-sm text-content/75">{t('perPerson')} ({bill.memberCount} {t('people')})</div>
                <div className="text-3xl font-extrabold">{rupees(bill.perMember)}</div>
              </div>
            )}
          </div>

          {!closed && (
            <div className="glass rounded-4xl border border-mint/40 p-6 text-center animate-rise">
              <div className="text-4xl">🧑‍🍳</div>
              <div className="mt-2 text-lg font-bold">{t('billWaiter')}</div>
              <p className="mt-1 text-sm text-content/80">{t('billWaiterBody')}</p>
            </div>
          )}

          <Link to="/tab" className="btn-ghost hidden lg:flex">{t('back')}</Link>
        </aside>
      </main>

      <MobileActions>
          {pending.length > 0 && !closed
            ? <button className="btn-green" disabled={Object.keys(queued).length > 0} onClick={confirmAll}>✓ {t('confirmAll')} ({pending.length})</button>
            : <Link to="/tab" className="btn-ghost">{t('back')}</Link>}
      </MobileActions>
      {pending.length > 0 && !closed && (
        <div className="mx-auto mt-5 hidden max-w-5xl px-4 lg:block"><button className="btn-green !max-w-sm" disabled={Object.keys(queued).length > 0} onClick={confirmAll}>✓ {t('confirmAll')} ({pending.length})</button></div>
      )}

      <UndoToasts queued={queued} undo={undo} />
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
