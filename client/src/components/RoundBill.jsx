import { useT } from '../lib/i18n.jsx';
import { rupees, timeOf } from '../lib/format.js';

export default function RoundBill({ rounds = [] }) {
  const { t } = useT();
  return <div className="space-y-5">{rounds.map((round) => (
    <section key={round.id || 'other'} className="border-b border-line/15 pb-4 last:border-0">
      <h3 className="text-lg font-bold">{round.n ? `${t('round')} ${round.n}` : t('otherItems')}</h3>
      <p className="mt-1 text-sm text-content/75">{t('confirmedTime')}: {round.confirmedAt ? timeOf(round.confirmedAt) : '—'}</p>
      <ul className="mt-2 divide-y divide-line/10">
        {round.lines.map((line) => <li key={`${line.name}-${line.price}`} className="py-3">
          <div className="font-semibold">{line.name}</div>
          <div className="mt-1 text-content/85">{line.qty} × {rupees(line.price)} = <strong className="text-content">{rupees(line.amount)}</strong></div>
        </li>)}
      </ul>
      <div className="mt-2 flex justify-between gap-3 font-bold"><span>{t('roundTotal')}</span><span>{rupees(round.total)}</span></div>
    </section>
  ))}</div>;
}
