import { ThemeIconToggle } from './ThemeContext.jsx';
import { useT } from '../lib/i18n.jsx';
import { layoutLabel, rupees } from '../lib/format.js';
import { LangToggle, useCountUp } from './ui.jsx';

// Pinned at the top of every customer screen: "₹2,340 · 7 items".
export default function TotalHeader({ tab, onInvite }) {
  const { t } = useT();
  const { confirmedTotal, confirmedCount, pendingTotal, pendingCount } = tab.totals;
  const showPrices = tab.showPrices !== false;
  const shown = useCountUp(confirmedTotal ?? 0);
  return (
    <header className="customer-header sticky top-0 z-40 px-4 pt-safe pb-3">
      <div className="glass mx-auto max-w-5xl rounded-3xl px-4 py-3 sm:rounded-4xl sm:px-5 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="chip min-w-0 max-w-full break-words border-violet-400/40 bg-violet-400/10 text-accent">🪑 {t('table')} {layoutLabel(tab.session.layout, t('seat'))}</span>
          <div className="flex items-center gap-2">
            <ThemeIconToggle /><LangToggle />
          </div>
        </div>
        {tab.session.partySize && <div className="mt-1 text-sm font-semibold text-content/85">👥 {tab.session.partySize}{tab.session.sponsorPays ? ' · ' + t('sponsorPays') : ''}</div>}
        {(tab.booking?.name || tab.booking?.phone || onInvite) && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 break-words text-sm text-content/85">
              {(tab.booking?.name || tab.booking?.phone) && <>👤 {tab.booking.name || '—'}{tab.booking.phone && <span className="block sm:ml-2 sm:inline">📞 {tab.booking.phone}</span>}</>}
            </div>
            {onInvite && <button onClick={onInvite} className="chip min-h-[44px] shrink-0 border-line/25 bg-tint/10 px-3 text-sm text-content">👥 {t('invite')}</button>}
          </div>
        )}
        {showPrices ? (
          <>
            <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-content/70">{t('subtotal')}</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <span className="break-all text-[33px] font-extrabold tracking-tight gradient-text sm:text-[57px]">{rupees(shown)}</span>
              <span className="text-base font-semibold text-content/80 sm:text-xl">· {confirmedCount} {confirmedCount === 1 ? t('item') : t('items')}</span>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('subtotalHint')}</p>
            {pendingCount > 0 && (
              <div className="mt-1.5 inline-flex items-center gap-2 rounded-full bg-amber-glow/15 px-3 py-1 text-sm font-semibold text-amber-glow">
                ● +{rupees(pendingTotal)} {t('awaiting')} ({pendingCount})
              </div>
            )}
          </>
        ) : (
          <>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
              <span className="text-2xl font-extrabold tracking-tight text-content sm:text-3xl">{confirmedCount} {confirmedCount === 1 ? t('item') : t('items')}</span>
            </div>
            {pendingCount > 0 && (
              <div className="mt-1.5 inline-flex items-center gap-2 rounded-full bg-amber-glow/15 px-3 py-1 text-sm font-semibold text-amber-glow">
                ● {pendingCount} {t('awaiting')}
              </div>
            )}
          </>
        )}
      </div>
    </header>
  );
}
