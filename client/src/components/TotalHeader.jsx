import { ThemeIconToggle } from './ThemeContext.jsx';
import { useSite } from './SiteContext.jsx';
import UnwindMark from './UnwindMark.jsx';
import { useT } from '../lib/i18n.jsx';
import { layoutLabel, rupees } from '../lib/format.js';
import { LangToggle, useCountUp } from './ui.jsx';

// Pinned at the top of every customer screen: "₹2,340 · 7 items".
export default function TotalHeader({ tab, onInvite }) {
  const { t } = useT();
  const site = useSite();
  const { confirmedTotal, confirmedCount, pendingTotal, pendingCount } = tab.totals;
  const showPrices = tab.showPrices !== false;
  const shown = useCountUp(confirmedTotal ?? 0);
  return (
    <header className="customer-header sticky top-0 z-40 px-4 pt-safe pb-3">
      <div className="glass mx-auto max-w-5xl rounded-3xl px-4 py-3 sm:rounded-4xl sm:px-5 sm:py-4">
        <div className="flex items-center justify-between gap-2 border-b border-line/10 pb-2.5">
          <div className="inline-flex min-w-0 items-center gap-2 rounded-full border border-line/10 bg-white/95 py-1 pl-1.5 pr-3 shadow-[0_3px_10px_rgba(20,20,50,0.06)] dark:bg-white/[0.08]">
            <UnwindMark className="!h-7 !w-7 !rounded-lg sm:!h-8 sm:!w-8 sm:!rounded-[10px]" />
            <span className="truncate font-display text-sm font-extrabold tracking-tight text-content sm:text-base">{site.name}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeIconToggle /><LangToggle />
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="chip min-w-0 max-w-full break-words border-violet-400/40 bg-violet-400/10 text-accent">🪑 {t('table')} {layoutLabel(tab.session.layout, t('seat'))}</span>
          {tab.session.partySize && <span className="text-sm font-semibold text-content/85">👥 {tab.session.partySize}{tab.session.sponsorPays ? ' · ' + t('sponsorPays') : ''}</span>}
        </div>
        {(tab.booking?.name || tab.booking?.phone || onInvite) && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex flex-col gap-0.5 text-base sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
              {(tab.booking?.name || tab.booking?.phone) && (
                <>
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-300">
                    <svg className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    <span className="truncate">{tab.booking.name || '—'}</span>
                  </span>
                  {tab.booking.phone && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700 tabular-nums dark:text-teal-300">
                      <svg className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                      <span>{tab.booking.phone}</span>
                    </span>
                  )}
                </>
              )}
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
