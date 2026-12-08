import { useState } from 'react';
import { prettyTime } from './OfferSchedule.jsx';
import { offerDate, offerStatus } from '../lib/offerDisplay.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const tones = {
  live: 'bg-mint/10 text-mint',
  scheduled: 'bg-accent/10 text-accent',
  paused: 'bg-amber-glow/10 text-amber-glow',
  ended: 'bg-tint/10 text-content/60',
};

export default function OfferCard({ offer, catalog, now, busy, onEdit, onToggle }) {
  const [expanded, setExpanded] = useState(false);
  const status = offerStatus(offer, now);
  const categories = offer.scope === 'CATEGORIES';
  const names = categories ? offer.categories : offer.menuItemIds.map(id => {
    const item = catalog.menu.find(item => item.id === id);
    return item ? `${item.name} · ${item.size || 'Standard'}` : 'Item no longer on menu';
  });
  const days = [...new Set(offer.weekdays)].sort();
  const dayLabel = days.length === 7 ? 'Every day' : days.join() === '1,2,3,4,5' ? 'Mon–Fri' : days.join() === '0,6' ? 'Sat & Sun' : days.map(day => DAYS[day]).join(', ');
  return <article className="glass flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line/15">
    <div className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${tones[status.tone]}`}>{status.label}</span>
        <span className="text-xs text-content/55">{categories ? `${names.length} ${names.length === 1 ? 'category' : 'categories'}` : `${names.length} ${names.length === 1 ? 'item' : 'items'}`}</span>
      </div>
      <h2 className="text-2xl font-extrabold tracking-tight text-accent">{offer.kind === 'BOGO' ? `Buy ${offer.buyQty ?? 1} Get ${offer.freeQty ?? 1} free` : `${offer.percent}% off`}</h2>
      <p className="mt-1 break-words text-sm font-medium text-content/65">{offer.name}</p>
      <div className="mt-4">
        <h3 className="mb-2 text-xs font-semibold text-content/55">{categories ? 'On all items in' : 'On these items'}</h3>
        <ul className="flex flex-wrap gap-1.5">{(expanded ? names : names.slice(0, 2)).map((name, index) => <li key={index} className="max-w-full break-words rounded-lg bg-tint/5 px-2.5 py-1.5 text-sm font-medium">{name}</li>)}</ul>
        {names.length > 2 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="mt-1 min-h-[44px] text-sm font-semibold text-accent">{expanded ? 'Show less' : `View ${names.length - 2} more`}</button>}
        {offer.kind === 'BOGO' && <p className="mt-2 text-xs text-content/60">Same item & size, ordered together.</p>}
      </div>
      <div className="mt-4 space-y-1.5 rounded-xl bg-tint/5 p-3">
        <p className="text-base font-bold">{offer.allDay ? 'All day' : `${prettyTime(offer.startTime)} – ${prettyTime(offer.endTime)}`}{!offer.allDay && offer.endTime < offer.startTime && <span className="ml-1 text-xs font-medium text-accent">next day</span>}</p>
        <p className="text-sm text-content/75">{offerDate(offer.startDate)}{offer.startDate !== offer.endDate && ` – ${offerDate(offer.endDate)}`}</p>
        {offer.startDate !== offer.endDate && <p className="text-xs text-content/60">{dayLabel} · India time</p>}
        {offer.startDate === offer.endDate && <p className="text-xs text-content/60">India time</p>}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-content/65">{status.hint}</p>
    </div>
    <div className="mt-auto flex gap-2 border-t border-line/10 p-3">
      <button type="button" className="btn-ghost flex-1 !min-h-[44px] !text-sm" disabled={busy} onClick={() => onEdit(offer)} aria-label={`Edit ${offer.name}`}>{status.tone === 'ended' ? 'Edit dates & reuse' : 'Edit offer'}</button>
      {status.tone !== 'ended' && <button type="button" className={`${offer.active ? 'btn-ghost' : 'btn-primary'} flex-1 !min-h-[44px] !text-sm`} disabled={busy} onClick={() => onToggle(offer)} aria-label={`${offer.active ? 'Pause' : 'Enable'} ${offer.name}`}>{offer.active ? 'Pause' : 'Enable offer'}</button>}
    </div>
  </article>;
}
