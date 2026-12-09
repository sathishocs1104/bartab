import { useState } from 'react';
import { prettyTime } from './OfferSchedule.jsx';
import { offerDate, offerStatus } from '../lib/offerDisplay.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STATUS_BADGES = {
  live: {
    badge: 'border border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  scheduled: {
    badge: 'border border-sky-200 bg-sky-100 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-300',
    dot: 'bg-sky-500',
  },
  paused: {
    badge: 'border border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  ended: {
    badge: 'border border-slate-200 bg-slate-200/80 text-slate-600 dark:border-slate-600/40 dark:bg-slate-700/40 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
};

const KIND_THEMES = {
  BOGO: {
    card: '!border-emerald-200/90 !bg-emerald-50/80 dark:!border-emerald-500/30 dark:!bg-emerald-950/30',
    title: 'text-content',
    pill: 'border-emerald-200 bg-white/95 text-content/85 dark:border-emerald-500/25 dark:bg-emerald-950/45',
    box: 'border-emerald-200 bg-white/95 dark:border-emerald-500/25 dark:bg-emerald-950/40',
    icon: 'text-emerald-600 dark:text-emerald-400',
    link: 'text-emerald-700 dark:text-emerald-300',
    footer: 'border-emerald-200/80 bg-white/55 dark:border-emerald-500/20 dark:bg-black/10',
  },
  PERCENT: {
    card: '!border-blue-300/80 !bg-blue-100/70 dark:!border-sky-500/30 dark:!bg-sky-950/35',
    title: 'text-content',
    pill: 'border-blue-200 bg-white/95 text-content/85 dark:border-sky-500/25 dark:bg-sky-950/45',
    box: 'border-blue-200 bg-white/95 dark:border-sky-500/25 dark:bg-sky-950/40',
    icon: 'text-blue-600 dark:text-sky-400',
    link: 'text-blue-700 dark:text-sky-300',
    footer: 'border-blue-200/80 bg-white/55 dark:border-sky-500/20 dark:bg-black/10',
  },
};

export default function OfferCard({ offer, catalog, now, busy, onEdit, onToggle }) {
  const [expanded, setExpanded] = useState(false);
  const status = offerStatus(offer, now);
  const statusStyle = STATUS_BADGES[status.tone] || STATUS_BADGES.scheduled;
  const theme = offer.kind === 'BOGO' ? KIND_THEMES.BOGO : KIND_THEMES.PERCENT;
  const categories = offer.scope === 'CATEGORIES';
  const names = categories ? offer.categories : offer.menuItemIds.map(id => {
    const item = catalog.menu.find(item => item.id === id);
    return item ? `${item.name} · ${item.size || 'Standard'}` : 'Item no longer on menu';
  });
  const days = [...new Set(offer.weekdays)].sort();
  const dayLabel = days.length === 7 ? 'Every day' : days.join() === '1,2,3,4,5' ? 'Mon–Fri' : days.join() === '0,6' ? 'Sat & Sun' : days.map(day => DAYS[day]).join(', ');
  return <article className={`glass flex min-w-0 flex-col overflow-hidden rounded-3xl transition ${theme.card}`}>
    <div className="flex flex-1 flex-col p-5">
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${statusStyle.badge}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} aria-hidden="true" />
          {status.label}
        </span>
        <span className="rounded-full border border-line/15 bg-white/80 px-2.5 py-1 text-xs font-semibold text-content/70 dark:bg-tint/10">
          {categories ? `${names.length} ${names.length === 1 ? 'category' : 'categories'}` : `${names.length} ${names.length === 1 ? 'dish' : 'dishes'}`}
        </span>
      </div>

      <div className="mt-3.5">
        <h2 className={`text-2xl font-black tracking-tight ${theme.title}`}>
          {offer.kind === 'BOGO' ? `Buy ${offer.buyQty ?? 1} Get ${offer.freeQty ?? 1} free` : `${offer.percent}% off`}
        </h2>
        <p className="mt-0.5 break-words text-sm font-semibold text-content/75">{offer.name}</p>
      </div>

      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-content/55">{categories ? 'On all items in' : 'Dishes included'}</h3>
          {names.length > 3 && (
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className={`text-xs font-bold hover:underline ${theme.link}`}>
              {expanded ? 'Show less' : `+${names.length - 3} more`}
            </button>
          )}
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {(expanded ? names : names.slice(0, 3)).map((name, index) => (
            <li key={index} className={`max-w-full break-words rounded-xl border px-2.5 py-1 text-xs font-semibold shadow-sm ${theme.pill}`}>
              {name}
            </li>
          ))}
        </ul>
        {offer.kind === 'BOGO' && <p className="mt-2 text-xs text-content/60">Same item & size, ordered together.</p>}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className={`flex items-start gap-2.5 rounded-2xl border p-3 ${theme.box}`}>
          <svg className={`mt-0.5 h-4 w-4 shrink-0 ${theme.icon}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-content/50">Time</p>
            <p className="mt-0.5 text-sm font-bold leading-snug">
              {offer.allDay ? 'All day' : `${prettyTime(offer.startTime)} – ${prettyTime(offer.endTime)}`}
            </p>
            {!offer.allDay && offer.endTime < offer.startTime && <p className={`text-[11px] font-semibold ${theme.link}`}>Ends next day</p>}
          </div>
        </div>
        <div className={`flex items-start gap-2.5 rounded-2xl border p-3 ${theme.box}`}>
          <svg className={`mt-0.5 h-4 w-4 shrink-0 ${theme.icon}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-content/50">Date</p>
            <p className="mt-0.5 text-sm font-bold leading-snug">{offerDate(offer.startDate)}{offer.startDate !== offer.endDate && ` – ${offerDate(offer.endDate)}`}</p>
            <p className="text-[11px] text-content/60">{offer.startDate !== offer.endDate ? `${dayLabel} · IST` : 'India time (IST)'}</p>
          </div>
        </div>
      </div>

      <p className="mt-auto pt-3 text-xs leading-relaxed text-content/65">{status.hint}</p>
    </div>

    <div className={`mt-auto flex gap-2.5 border-t p-3.5 ${theme.footer}`}>
      <button type="button" className="btn flex-1 !min-h-[44px] !rounded-xl border border-violet-200 bg-violet-50 !text-sm text-violet-700 transition hover:border-violet-600 hover:bg-violet-600 hover:text-white dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300 dark:hover:bg-violet-600 dark:hover:text-white" disabled={busy} onClick={() => onEdit(offer)} aria-label={`Edit ${offer.name}`}>{status.tone === 'ended' ? 'Edit dates & reuse' : 'Edit offer'}</button>
      {status.tone !== 'ended' && (
        <button
          type="button"
          className={`btn flex-1 !min-h-[44px] !rounded-xl border !text-sm transition ${offer.active ? 'border-amber-200 bg-amber-100/85 text-amber-800 hover:border-amber-600 hover:bg-amber-600 hover:text-white dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-600 dark:hover:text-white' : 'border-emerald-200 bg-emerald-100/90 text-emerald-700 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white'}`}
          disabled={busy}
          onClick={() => onToggle(offer)}
          aria-label={`${offer.active ? 'Pause' : 'Enable'} ${offer.name}`}
        >
          {offer.active ? 'Pause' : 'Enable offer'}
        </button>
      )}
    </div>
  </article>;
}
