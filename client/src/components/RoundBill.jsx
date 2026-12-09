import { useT } from '../lib/i18n.jsx';
import { rupees, timeOf } from '../lib/format.js';

export default function RoundBill({ rounds = [], showPrices = true }) {
  const { t } = useT();
  return <div className="space-y-5">{rounds.map((round) => (
    <section key={round.id || 'other'} className="border-b border-line/15 pb-4 last:border-0">
      <h3 className="text-lg font-bold">{round.n ? `${t('round')} ${round.n}` : t('otherItems')}</h3>
      <p className="mt-1 text-sm text-content/75">{t('confirmedTime')}: {round.confirmedAt ? timeOf(round.confirmedAt) : '—'}</p>
      <ul className="mt-2 divide-y divide-line/10">
        {round.lines.map((line, idx) => <li key={`${line.name}-${line.price ?? ''}-${line.offer?.id || ''}-${idx}`} className="py-3">
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <span>{line.name}</span>
            {line.offer && <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">{line.offer.label}</span>}
          </div>
          <div className="mt-1 text-content/85">
            {showPrices ? (
              <>
                {line.qty} × {rupees(line.price)}
                {line.discount > 0 && <span className="text-emerald-700 dark:text-emerald-300"> − {rupees(line.discount)}</span>}
                {' '}= <strong className="text-content">{rupees(line.amount)}</strong>
              </>
            ) : (
              <span>Qty: <strong className="text-content">{line.qty}</strong></span>
            )}
          </div>
        </li>)}
      </ul>
      {showPrices && <div className="mt-2 flex justify-between gap-3 font-bold"><span>{t('roundTotal')}</span><span>{rupees(round.total)}</span></div>}
    </section>
  ))}</div>;
}
