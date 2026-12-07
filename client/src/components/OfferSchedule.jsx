import { useId, useState } from 'react';
import Select from './Select.jsx';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = value => String(value).padStart(2, '0');
export const indiaToday = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
export const addDays = (date, days) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const prettyDate = date => date ? new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Choose a date';
export const prettyTime = time => {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${pad(minute)} ${hour >= 12 ? 'PM' : 'AM'}`;
};

function DateField({ label, value, min, onChange }) {
  const id = useId();
  return <div className="min-w-0">
    <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
    <input id={id} required type="date" min={min} value={value} onChange={event => onChange(event.target.value)}
      onClick={event => { try { event.currentTarget.showPicker?.(); } catch { /* Native input remains available. */ } }}
      className="input !min-h-[52px] !text-base" />
    <p className="mt-1 text-xs text-content/65">{prettyDate(value)}</p>
  </div>;
}

function TimeField({ label, value, onChange }) {
  const [hour, minute] = value.split(':').map(Number);
  const period = hour >= 12 ? 'PM' : 'AM';
  const update = (h, m, p) => onChange(`${pad((Number(h) % 12) + (p === 'PM' ? 12 : 0))}:${pad(m)}`);
  return <div className="rounded-xl border border-line/15 p-3">
    <p className="mb-2 text-sm font-semibold">{label} <span className="float-right text-accent">{prettyTime(value)}</span></p>
    <div className="grid grid-cols-[1fr_1fr_1.2fr] gap-2">
      <div><p className="mb-1 text-xs text-content/65">Hour</p><Select ariaLabel={`${label} hour`} value={hour % 12 || 12} onChange={h => update(h, minute, period)} options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: pad(i + 1) }))} /></div>
      <div><p className="mb-1 text-xs text-content/65">Minute</p><Select ariaLabel={`${label} minute`} value={minute} onChange={m => update(hour, m, period)} options={Array.from({ length: 60 }, (_, i) => ({ value: i, label: pad(i) }))} /></div>
      <div><p className="mb-1 text-xs text-content/65">AM / PM</p><Select ariaLabel={`${label} AM or PM`} value={period} onChange={p => update(hour, minute, p)} options={['AM', 'PM'].map(p => ({ value: p, label: p }))} /></div>
    </div>
    <div className="mt-2 flex gap-2">{[0, 15, 30, 45].map(m => <button type="button" key={m} aria-label={`${label} minute ${pad(m)}`} aria-pressed={minute === m} onClick={() => update(hour, m, period)} className={`min-h-[44px] flex-1 rounded-lg text-sm font-semibold ${minute === m ? 'bg-accent/10 text-accent' : 'bg-tint/5'}`}>:{pad(m)}</button>)}</div>
  </div>;
}

export default function OfferSchedule({ form, setForm, range, setRange }) {
  const [customTime, setCustomTime] = useState(!['16:00/19:00', '18:00/21:00', '21:00/00:00'].includes(`${form.startTime}/${form.endTime}`));
  const change = patch => setForm(prev => ({ ...prev, ...patch }));
  const today = indiaToday();
  const chooseDate = startDate => setForm(prev => ({ ...prev, startDate, endDate: startDate && prev.endDate < startDate ? startDate : prev.endDate }));
  const shortcut = (startDate, days) => { setRange(days > 1); change({ startDate, endDate: addDays(startDate, days - 1), weekdays: [0, 1, 2, 3, 4, 5, 6] }); };
  const button = active => `${active ? 'bg-accent/10 text-accent border-accent/40' : 'bg-tint/5 border-line/15'} min-h-[44px] rounded-xl border px-3 text-sm font-semibold`;
  return <section className="space-y-4" aria-label="Offer dates and times">
    <div>
      <h4 className="mb-2 text-sm font-semibold">When should this offer run?</h4>
      <div className="grid grid-cols-2 gap-2">{[[false, 'One day'], [true, 'Date range']].map(([value, label]) => <button key={label} type="button" aria-pressed={range === value} className={button(range === value)} onClick={() => setRange(value)}>{label}</button>)}</div>
      <div className="mt-2 flex flex-wrap gap-2">{[['Today', today, 1], ['Tomorrow', addDays(today, 1), 1], ['Next 7 days', today, 7]].map(([label, date, days]) => <button key={label} type="button" className={button(form.startDate === date && (days === 1 ? !range : range && form.endDate === addDays(date, days - 1)))} onClick={() => shortcut(date, days)}>{label}</button>)}</div>
    </div>
    <DateField label={range ? 'Start date' : 'Offer date'} value={form.startDate} onChange={chooseDate} />
    {range && <DateField label="End date (included)" value={form.endDate} min={form.startDate} onChange={endDate => change({ endDate })} />}
    {range && <div><p className="mb-2 text-sm font-semibold">Repeat on</p><div className="mb-2 flex flex-wrap gap-2">{[['Every day', [0,1,2,3,4,5,6]], ['Weekdays', [1,2,3,4,5]], ['Weekend', [0,6]]].map(([label, days]) => <button key={label} type="button" className={button(days.length === form.weekdays.length && days.every(day => form.weekdays.includes(day)))} onClick={() => change({ weekdays: days })}>{label}</button>)}</div><div className="grid grid-cols-4 gap-2">{DAYS.map((label, day) => <button key={day} type="button" aria-pressed={form.weekdays.includes(day)} className={button(form.weekdays.includes(day))} onClick={() => change({ weekdays: form.weekdays.includes(day) ? form.weekdays.filter(d => d !== day) : [...form.weekdays, day] })}>{label}</button>)}</div></div>}
    <div><h4 className="mb-2 text-sm font-semibold">Offer hours</h4><div className="grid grid-cols-2 gap-2">{[[true, 'All day'], [false, 'Set hours']].map(([value, label]) => <button key={label} type="button" aria-pressed={form.allDay === value} className={button(form.allDay === value)} onClick={() => change({ allDay: value })}>{label}</button>)}</div></div>
    {!form.allDay && <>
      <div className="flex flex-wrap gap-2">{[['4–7 PM', '16:00', '19:00'], ['6–9 PM', '18:00', '21:00'], ['9 PM–12 AM', '21:00', '00:00']].map(([label, startTime, endTime]) => <button key={label} type="button" className={button(form.startTime === startTime && form.endTime === endTime)} onClick={() => { change({ startTime, endTime }); setCustomTime(false); }}>{label}</button>)}</div>
      <button type="button" aria-expanded={customTime} className="min-h-[44px] text-sm font-semibold text-accent" onClick={() => setCustomTime(!customTime)}>{customTime ? 'Hide custom hours' : 'Choose different hours'}</button>
      {customTime && <div className="space-y-3"><TimeField label="Start time" value={form.startTime} onChange={startTime => change({ startTime })} />
      <TimeField label="End time" value={form.endTime} onChange={endTime => change({ endTime })} /></div>}
      {form.startTime === form.endTime && <p role="alert" className="text-sm text-rose-glow">Choose a different end time, or select All day.</p>}
    </>}
    <div className="rounded-xl bg-accent/10 p-3 text-sm leading-relaxed" aria-live="polite">
      <p className="font-semibold">{prettyDate(form.startDate)}{range && ` → ${prettyDate(form.endDate)}`}</p>
      {range && <p>{form.weekdays.length === 7 ? 'Every day' : DAYS.filter((_, day) => form.weekdays.includes(day)).join(', ') || 'Choose at least one day'}</p>}
      <p>{form.allDay ? 'All day' : `${prettyTime(form.startTime)} – ${prettyTime(form.endTime)}${form.endTime < form.startTime ? ' (next day)' : ''}`} · IST</p>
      {!form.allDay && form.endTime < form.startTime && <p className="mt-1 text-xs text-content/65">Ends the following morning. Selected dates are the nights the offer starts.</p>}
    </div>
  </section>;
}
