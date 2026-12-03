import { useState } from 'react';
import { useT } from '../lib/i18n.jsx';
import { iconFor, rupees, timeOf } from '../lib/format.js';
import { StatusBadge, Sheet } from './ui.jsx';

const FRAME = {
  PENDING: 'border-amber-glow/60 bg-amber-glow/[0.09] animate-pulseGlow',
  CONFIRMED: 'border-mint/20',
  DISPUTED: 'border-rose-glow/60 bg-rose-glow/[0.08]',
  VOID_REQUESTED: 'border-sky-glow/50 bg-sky-glow/[0.07]',
  VOIDED: 'border-line/5 opacity-50',
};

/** Customer-facing item card. `queued` = 'confirm' | 'dispute' while the 5s undo window is open. */
export default function ItemCard({ item, me, queued, onConfirm, onDispute, onVoid }) {
  const { t } = useT();
  const [rejectOpen, setRejectOpen] = useState(false);
  const shown = queued ? (queued === 'confirm' ? 'CONFIRMED' : 'VOIDED') : item.status;
  const owner = me.isOwner;
  const voided = shown === 'VOIDED';

  return (
    <div className={`glass rounded-3xl border p-4 animate-rise ${FRAME[shown]}`}>
      <div className="item-summary flex items-start gap-3">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-tint/[0.07] text-3xl">{iconFor(item.name)}</div>
        <div className="min-w-0 flex-1">
          <div className={`break-words text-lg font-bold leading-snug ${voided ? 'line-through' : ''}`}>{item.name}</div>
          <div className="item-quantity-price mt-2 text-2xl font-black leading-tight sm:text-3xl">{item.qty} × {rupees(item.price)}</div>
          <div className="text-xs text-content/75">{timeOf(item.createdAt)} · {t('byWaiter')} {item.waiter}</div>
        </div>
        <div className="item-amount min-w-0 text-right">
          <div className="break-words text-xl font-extrabold">{rupees(item.price * item.qty)}</div>
          <div className="mt-1"><StatusBadge status={shown} /></div>
        </div>
      </div>

      {item.waiterNote && <div className="mt-3 rounded-xl bg-tint/[0.06] px-3 py-2 text-sm text-content/90">📝 {item.waiterNote}</div>}

      {item.status === 'PENDING' && !queued && (
        <div className="mt-4 flex items-center justify-center gap-8">
          <button type="button" className="item-confirm-icon" aria-label={`${t('confirm')} ${item.name}`} title={t('confirm')} onClick={onConfirm}><span aria-hidden="true">✓</span></button>
          <button type="button" className="item-reject-icon" aria-label={`${t('dispute')} ${item.name}`} title={t('dispute')} onClick={() => setRejectOpen(true)}><span aria-hidden="true">✕</span></button>
        </div>
      )}

      <Sheet open={rejectOpen && item.status === 'PENDING' && !queued} onClose={() => setRejectOpen(false)} title={t('rejectTitle')}>
        <p className="font-bold">{item.name}</p>
        <p className="item-quantity-price mt-2 text-2xl font-black">{item.qty} × {rupees(item.price)}</p>
        <p className="mt-4 leading-relaxed text-content/85">{t('rejectWarning')}</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" className="btn-ghost" onClick={() => setRejectOpen(false)}>{t('notNow')}</button>
          <button type="button" className="btn-danger" onClick={() => { setRejectOpen(false); onDispute?.(); }}>{t('rejectConfirm')}</button>
        </div>
      </Sheet>

      {item.status === 'VOID_REQUESTED'  && (
        <div className="mt-4">
          <div className="mb-3 rounded-xl bg-sky-glow/10 px-3 py-2 text-sm text-sky-glow">
            {t('voidTitle')}{item.voidReason ? ` — “${item.voidReason}”` : ''}
          </div>
          {owner && (
            <div className="grid grid-cols-2 gap-3">
              <button className="btn-green !whitespace-normal !text-base !leading-tight" onClick={() => onVoid(true)}>{t('approveVoid')}</button>
              <button className="btn-ghost !whitespace-normal !text-base !leading-tight" onClick={() => onVoid(false)}>{t('keepItem')}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
