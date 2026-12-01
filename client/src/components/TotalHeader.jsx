import { ThemeIconToggle } from './ThemeContext.jsx';
import { useT } from '../lib/i18n.jsx';
import { layoutLabel, rupees } from '../lib/format.js';
import { LangToggle, useCountUp } from './ui.jsx';
import { useTab } from './CustomerContext.jsx';

// Pinned at the top of every customer screen: "₹2,340 · 7 items".
export default function TotalHeader({ tab, onInvite }) {
  const { t } = useT();
  const { voiceOn, toggleVoice } = useTab();
  const { confirmedTotal, confirmedCount, pendingTotal, pendingCount } = tab.totals;
  const shown = useCountUp(confirmedTotal);
  return (
    <header className="customer-header sticky top-0 z-40 px-4 pt-safe pb-3">
      <div className="glass mx-auto max-w-5xl rounded-3xl px-4 py-3 sm:rounded-4xl sm:px-5 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="chip min-w-0 max-w-full break-words border-violet-400/40 bg-violet-400/10 text-accent">🪑 {t('table')} {layoutLabel(tab.session.layout, t('seat'))}</span>
          <div className="flex items-center gap-2">
            <button onClick={toggleVoice} aria-label={voiceOn ? t('voiceOn') : t('voiceOff')} aria-pressed={voiceOn} className="grid h-11 w-11 place-items-center rounded-full border border-line/20 bg-tint/10 text-lg">{voiceOn ? '🔊' : '🔇'}</button>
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
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <span className="break-all text-4xl font-extrabold tracking-tight gradient-text sm:text-6xl">{rupees(shown)}</span>
          <span className="text-base font-semibold text-content/80 sm:text-xl">· {confirmedCount} {confirmedCount === 1 ? t('item') : t('items')}</span>
        </div>
        {pendingCount > 0 && (
          <div className="mt-1.5 inline-flex items-center gap-2 rounded-full bg-amber-glow/15 px-3 py-1 text-sm font-semibold text-amber-glow">
            ● +{rupees(pendingTotal)} {t('awaiting')} ({pendingCount})
          </div>
        )}
      </div>
    </header>
  );
}
