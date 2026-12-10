import { useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, LiveBadge, PageHeader, Sheet } from '../../components/ui.jsx';

const SEAT_STATES = {
  available: {
    label: 'Available',
    color: 'border-[#8dc5a4] bg-[#eaf5ee] text-[#14532d] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200',
    iconColor: 'text-[#2e8b57] dark:text-emerald-300',
    dotColor: 'bg-[#2e8b57] dark:bg-emerald-400',
  },
  locked: {
    label: 'Waiter Locked',
    color: 'border-violet-300 bg-violet-50/90 text-violet-950 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200',
    iconColor: 'text-violet-600 dark:text-violet-300',
    dotColor: 'bg-violet-600 dark:bg-violet-400',
  },
  blocked: {
    label: 'Blocked',
    color: 'border-slate-300 bg-slate-100/90 text-slate-600 dark:border-slate-600/50 dark:bg-slate-700/40 dark:text-slate-300',
    iconColor: 'text-slate-400 dark:text-slate-400',
    dotColor: 'bg-slate-400 dark:bg-slate-400',
  },
};

const ChairIcon = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M7.2 4.5 C7.2 3.4 8.1 2.8 9.2 2.8 H14.8 C15.9 2.8 16.8 3.4 16.8 4.5 L16.1 11.4 C16.0 12.1 15.4 12.5 14.7 12.5 H9.3 C8.6 12.5 8.0 12.1 7.9 11.4 Z" fill="currentColor" />
    <path d="M4.2 10.2 C4.2 9.4 4.8 8.8 5.6 8.8 C6.4 8.8 7.0 9.4 7.0 10.2 V13.2 C7.0 13.7 7.4 14.0 7.9 14.0 H16.1 C16.6 14.0 17.0 13.7 17.0 13.2 V10.2 C17.0 9.4 17.6 8.8 18.4 8.8 C19.2 8.8 19.8 9.4 19.8 10.2 V14.4 C19.8 16.2 18.4 17.6 16.6 17.6 H7.4 C5.6 17.6 4.2 16.2 4.2 14.4 Z" fill="currentColor" />
    <path d="M7.2 17.4 L6.0 20.8 C5.8 21.3 6.2 21.8 6.7 21.8 C7.1 21.8 7.5 21.5 7.6 21.1 L8.8 17.6 Z" fill="currentColor" />
    <path d="M16.8 17.4 L18.0 20.8 C18.2 21.3 17.8 21.8 17.3 21.8 C16.9 21.8 16.5 21.5 16.4 21.1 L15.2 17.6 Z" fill="currentColor" />
  </svg>
);

const BarChair = ({ label, state, title, ariaLabel }) => (
  <span
    title={title}
    aria-label={ariaLabel}
    className={`admin-seat-number inline-flex h-11 w-full shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-[13px] border-[1.5px] px-2 text-base font-bold tabular-nums leading-none ${state.color}`}
  >
    <ChairIcon className={`h-5 w-5 ${state.iconColor}`} />
    <span>{label}</span>
  </span>
);

const Stepper = ({ value, set, min = 1, max = 50 }) => (
  <div className="flex items-center gap-3">
    <button type="button" className="btn-ghost !w-16 !text-2xl" onClick={() => set(Math.max(min, value - 1))}>−</button>
    <div className="w-14 text-center text-4xl font-black">{value}</div>
    <button type="button" className="btn-ghost !w-16 !text-2xl" onClick={() => set(Math.min(max, value + 1))}>+</button>
  </div>
);

export default function ManageTables() {
  const [tables, setTables] = useState(null);
  const [filter, setFilter] = useState('all'); // 'all' | 'active' | 'disabled'
  const [mode, setMode] = useState(null); // 'one' | 'bulk' | { edit: table }
  const [name, setName] = useState('');
  const [seats, setSeats] = useState(4);
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = () => staffApi.get('/admin/tables').then((r) => setTables(r.tables)).catch(() => {});
  useLive('tables:update', load);

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); setMode(null); await load(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const open = (m, t) => { setMode(m); setName(t?.name || ''); setSeats(t?.seats || 4); };
  const edit = mode?.edit;

  const submit = () => run(async () => {
    if (mode === 'one') await staffApi.post('/admin/tables', { name: name.trim(), seats });
    else if (mode === 'bulk') await staffApi.post('/admin/tables/bulk', { count, seats, prefix: 'T' });
    else await staffApi.patch(`/admin/tables/${edit.id}`, { name: name.trim(), seats });
  });
  const toggle = (t) => run(() => staffApi.patch(`/admin/tables/${t.id}`, { active: !t.active }));

  const allCount = tables?.length ?? 0;
  const activeCount = tables?.filter((t) => t.active).length ?? 0;
  const disabledCount = allCount - activeCount;
  const visibleTables = tables?.filter((t) => (filter === 'all' ? true : filter === 'active' ? t.active : !t.active));
  const filterTabs = [
    { id: 'all', label: `All Tables (${allCount})` },
    { id: 'active', label: `Active (${activeCount})` },
    { id: 'disabled', label: `Disabled (${disabledCount})` },
  ];

  return (
    <div>
      <PageHeader
        title={(
          <span className="inline-flex flex-wrap items-center gap-2.5">
            <span>Tables &amp; seats</span>
            <LiveBadge />
          </span>
        )}
        subtitle="Add tables; waiters seat guests on numbered seats."
      >
        <button className="btn-ghost !w-auto !min-h-[48px] !px-4 !text-base" onClick={() => open('bulk')}>＋ Many</button>
        <button className="btn-primary !w-auto !min-h-[48px] !px-4 !text-base" onClick={() => open('one')}>＋ Table</button>
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-line/10 bg-slate-200/70 p-1 dark:bg-tint/[0.06]" role="tablist" aria-label="Filter tables">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                filter === tab.id
                  ? 'bg-white text-content shadow-sm dark:bg-tint/20'
                  : 'text-content/65 hover:text-content'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4" aria-label="Seat status legend">
          {Object.entries(SEAT_STATES).map(([key, state]) => (
            <div key={key} className="inline-flex items-center gap-1.5 text-sm font-semibold text-content/75">
              <span className={`h-2.5 w-2.5 rounded-full ${state.dotColor}`} aria-hidden="true" />
              <ChairIcon className={`h-4 w-4 ${state.iconColor}`} />
              <span>{state.label}</span>
            </div>
          ))}
        </div>
      </div>

      {tables?.length === 0 && (
        <div className="glass rounded-4xl p-12 text-center text-content/80"><div className="text-5xl">🪑</div><p className="mt-3">No tables yet. Add your first table to start taking orders.</p></div>
      )}

      {tables && tables.length > 0 && visibleTables?.length === 0 && (
        <div className="glass rounded-3xl p-8 text-center text-sm font-medium text-content/70">
          No {filter === 'active' ? 'active' : 'disabled'} tables.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleTables?.map((t) => {
          const lockedCount = new Set(t.occupiedSeats.filter((n) => n >= 1 && n <= t.seats)).size;
          const availableCount = t.active ? Math.max(0, t.seats - lockedCount) : 0;
          const chipClass = `chip whitespace-nowrap border-line/15 text-content/90 ${t.active ? 'bg-tint/5' : 'bg-white/80 dark:bg-tint/10'}`;
          return (
            <div
              key={t.id}
              className={`glass flex flex-col rounded-3xl p-4 animate-rise ${t.active ? '' : '!border-slate-300/85 !bg-slate-200/75 dark:!border-slate-700/60 dark:!bg-slate-800/75'}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`chip whitespace-nowrap ${t.active ? 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300' : 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-300'}`}>
                  {t.active ? 'Enabled' : 'Disabled'}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className={chipClass}>{t.seats} seats</span>
                  <span className={chipClass}>{availableCount}/{t.seats} Available</span>
                </div>
              </div>
              <div className={`mt-2.5 truncate text-2xl font-black leading-tight ${t.active ? '' : 'text-content/60'}`} title={t.name}>{t.name}</div>
              <div className="mt-3.5 grid grid-cols-4 gap-2">
                {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => {
                  const state = SEAT_STATES[t.occupiedSeats.includes(n) ? 'locked' : t.active ? 'available' : 'blocked'];
                  return <BarChair key={n} label={n} state={state} title={`Seat ${n}: ${state.label}`} ariaLabel={`Seat ${n}: ${state.label}`} />;
                })}
              </div>
              <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                <button
                  className="btn !min-h-[42px] !rounded-xl border border-slate-200 bg-white/95 !text-sm text-content transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 dark:border-line/20 dark:bg-tint/[0.08] dark:hover:border-accent/40 dark:hover:bg-accent/15 dark:hover:text-accent"
                  onClick={() => open({ edit: t }, t)}
                >
                  Edit
                </button>
                <button
                  className={`btn !min-h-[42px] !rounded-xl border border-slate-200 bg-white/95 !text-sm transition dark:border-line/20 dark:bg-tint/[0.08] ${t.active ? 'text-content hover:border-rose-200 hover:bg-rose-100/80 hover:text-rose-700 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/15 dark:hover:text-rose-300' : 'text-violet-700 hover:border-emerald-200 hover:bg-emerald-100/85 hover:text-emerald-700 dark:text-accent dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300'}`}
                  onClick={() => toggle(t)}
                >
                  {t.active ? 'Disable' : 'Enable'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <Sheet open={!!mode} onClose={() => setMode(null)} title={mode === 'one' ? 'Add table' : mode === 'bulk' ? 'Add many tables' : `Edit ${edit?.name}`}>
        <div className="space-y-4">
          {mode === 'bulk' ? (
            <div className="flex items-center justify-between"><span className="font-semibold text-content/90">How many tables</span><Stepper value={count} set={setCount} max={50} /></div>
          ) : (
            <input className="input" placeholder="Table name (e.g. T5, Garden 1)" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          )}
          <div className="flex items-center justify-between"><span className="font-semibold text-content/90">Seats per table</span><Stepper value={seats} set={setSeats} /></div>
          {mode === 'bulk' && <p className="text-sm text-content/70">Names continue from your highest existing T-number (T1, T2, …).</p>}
          <button className="btn-primary" disabled={busy || (mode !== 'bulk' && !name.trim())} onClick={submit}>{mode === 'bulk' ? `Create ${count} tables` : 'Save'}</button>
        </div>
      </Sheet>
      <ErrorToast message={err} onDone={() => setErr('')} />
    </div>
  );
}
