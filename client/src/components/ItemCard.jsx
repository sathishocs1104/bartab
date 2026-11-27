import { useT } from '../lib/i18n.jsx';
import { iconFor, rupees, timeOf } from '../lib/format.js';
import { StatusBadge } from './ui.jsx';

const FRAME = {
  PENDING: 'border-amber-glow/60 bg-amber-glow/[0.09] animate-pulseGlow',
  CONFIRMED: 'border-mint/20',
  DISPUTED: 'border-rose-glow/60 bg-rose-glow/[0.08]',
  VOID_REQUESTED: 'border-sky-glow/50 bg-sky-glow/[0.07]',
  VOIDED: 'border-white/5 opacity-50',
};

/** Customer-facing item card. `queued` = 'confirm' | 'dispute' while the 5s undo window is open. */
export default function ItemCard({ item, me, queued, noConfirm, onConfirm, onDispute, onVoid }) {
  const { t } = useT();
  const shown = queued ? (queued === 'confirm' ? 'CONFIRMED' : 'DISPUTED') : item.status;
  const owner = me.isOwner;
  const voided = item.status === 'VOIDED';

  return (
    <div className={`glass rounded-3xl border p-4 animate-rise ${FRAME[shown]}`}>
      <div className="flex items-start gap-3">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/[0.07] text-3xl">{iconFor(item.name)}</div>
        <div className="min-w-0 flex-1">
          <div className={`text-lg font-bold leading-tight ${voided ? 'line-through' : ''}`}>{item.name}</div>
          <div className="mt-0.5 text-sm font-medium text-white/90">{item.qty} × {rupees(item.price)}</div>
          <div className="text-xs text-white/75">{timeOf(item.createdAt)} · {t('byWaiter')} {item.waiter}</div>
        </div>
        <div className="text-right">
          <div className="text-xl font-extrabold">{rupees(item.price * item.qty)}</div>
          <div className="mt-1"><StatusBadge status={shown} /></div>
        </div>
      </div>

      {item.waiterNote && <div className="mt-3 rounded-xl bg-white/[0.06] px-3 py-2 text-sm text-white/90">📝 {item.waiterNote}</div>}

      {item.status === 'PENDING' && !queued && (
        <div className={`mt-4 grid gap-3 ${noConfirm ? '' : 'grid-cols-[1.4fr_1fr]'}`}>
          {noConfirm ? null : owner ? <button className="btn-green" onClick={onConfirm}>✓ {t('confirm')}</button>
            : <div className="grid place-items-center rounded-2xl bg-white/5 px-3 text-center text-sm text-white/75">{t('waitOwner')}</div>}
          <button className="btn-danger" onClick={onDispute}>✕ {t('dispute')}</button>
        </div>
      )}

      {item.status === 'VOID_REQUESTED' && (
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
