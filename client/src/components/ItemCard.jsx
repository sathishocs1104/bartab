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
export default function ItemCard({ item, me, queued, showPrices = true, onConfirm, onDispute, onVoid }) {
  const { t } = useT();
  const [rejectOpen, setRejectOpen] = useState(false);
  const shown = queued ? (queued === 'confirm' ? 'CONFIRMED' : 'VOIDED') : item.status;
  const owner = me.isOwner;
  const voided = shown === 'VOIDED';

  return (
    <div className={`glass rounded-3xl border p-3 animate-rise ${FRAME[shown]}`}>
      <div className="customer-item-summary">
        <div className="min-w-0">
          <div className="flex items-start gap-2">
            <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-tint/[0.07] text-3xl">{iconFor(item.name, item.type)}</span>
            <div className="min-w-0">
              <div className={`break-words text-[16px] font-bold leading-snug ${voided ? 'line-through' : ''}`}>{item.name}</div>
              {item.offer && (
                <span className="mt-0.5 inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  {item.offer.label}
                </span>
              )}
            </div>
          </div>
          <div className="item-quantity-price mt-1 text-[21px] font-black leading-tight sm:text-[27px]">{showPrices ? `${item.qty} × ${rupees(item.price)}` : `Qty ${item.qty}`}</div>
          <div className="mt-1 break-words text-xs text-content/75">{timeOf(item.createdAt)} · {t('byWaiter')} {item.waiter}</div>
        </div>
        <div className="min-w-0 text-right">
          {showPrices && (
            <>
              <div className="break-words text-[19px] font-extrabold tabular-nums">{rupees(item.amount ?? item.price * item.qty)}</div>
              {item.discount > 0 && <div className="text-xs tabular-nums text-content/50 line-through">{rupees(item.price * item.qty)}</div>}
            </>
          )}
          <div className={`mt-1 ${shown === 'PENDING' ? '[&>.chip]:text-[11px] [&>.chip]:px-2 [&>.chip]:py-0.5' : ''}`}><StatusBadge status={shown} /></div>
          {item.status === 'PENDING' && !queued && (
            <div className="mt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                className="grid h-9 w-9 place-items-center rounded-full border border-rose-300/45 bg-rose-500/10 text-sm font-semibold text-content/65 transition-all hover:bg-rose-500/20 hover:text-rose-600 active:scale-90 [[data-theme='dark']_&]:border-rose-400/30 [[data-theme='dark']_&]:text-content/70 [[data-theme='dark']_&]:hover:text-rose-300"
                aria-label={`${t('dispute')} ${item.name}`}
                title={t('dispute')}
                onClick={() => setRejectOpen(true)}
              >
                <span aria-hidden="true">✕</span>
              </button>
              <button
                type="button"
                className="grid h-[52px] w-[52px] place-items-center rounded-full bg-[#14532D] text-xl font-bold text-white shadow-[0_6px_16px_rgba(20,83,45,0.35)] transition-all hover:bg-[#166534] active:scale-90"
                aria-label={`${t('confirm')} ${item.name}`}
                title={t('confirm')}
                onClick={onConfirm}
              >
                <span aria-hidden="true">✓</span>
              </button>
            </div>
          )}

        </div>
      </div>
      {voided && item.voidReason && <div className="mt-2 text-sm text-content/75">{t('reasonNote')}: {item.voidReason}</div>}
      {item.waiterNote && <div className="mt-2 rounded-xl bg-tint/[0.06] px-3 py-2 text-sm text-content/90">📝 {item.waiterNote}</div>}

      <Sheet open={rejectOpen && item.status === 'PENDING' && !queued} onClose={() => setRejectOpen(false)} title={t('rejectTitle')}>
        <p className="font-bold">{item.name}</p>
        <p className="item-quantity-price mt-2 text-2xl font-black">{showPrices ? `${item.qty} × ${rupees(item.price)}` : `Qty ${item.qty}`}</p>
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-medium leading-relaxed text-rose-700 [[data-theme='dark']_&]:border-rose-500/40 [[data-theme='dark']_&]:bg-rose-500/15 [[data-theme='dark']_&]:text-rose-200">
          <span aria-hidden="true" className="mt-0.5 shrink-0">⚠️</span>
          <p>{t('rejectWarning')}</p>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" className="btn-ghost !rounded-full !font-bold" onClick={() => setRejectOpen(false)}>{t('notNow')}</button>
          <button type="button" className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#DC2626] px-4 py-2 text-sm font-bold text-white shadow-[0_4px_12px_rgba(220,38,38,0.3)] transition-all hover:bg-[#B91C1C] active:scale-[0.98]" onClick={() => { setRejectOpen(false); onDispute?.(); }}>{t('rejectConfirm')}</button>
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
