import { useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader, Sheet } from '../../components/ui.jsx';

const Stepper = ({ value, set, min = 1, max = 50 }) => (
  <div className="flex items-center gap-3">
    <button type="button" className="btn-ghost !w-16 !text-2xl" onClick={() => set(Math.max(min, value - 1))}>−</button>
    <div className="w-14 text-center text-4xl font-black">{value}</div>
    <button type="button" className="btn-ghost !w-16 !text-2xl" onClick={() => set(Math.min(max, value + 1))}>+</button>
  </div>
);

export default function ManageTables() {
  const [tables, setTables] = useState(null);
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

  return (
    <div>
      <PageHeader title="Tables & seats" subtitle="Add tables; waiters seat guests on numbered seats.">
        <button className="btn-ghost !w-auto !min-h-[48px] !px-4 !text-base" onClick={() => open('bulk')}>＋ Many</button>
        <button className="btn-primary !w-auto !min-h-[48px] !px-4 !text-base" onClick={() => open('one')}>＋ Table</button>
      </PageHeader>

      {tables?.length === 0 && (
        <div className="glass rounded-4xl p-12 text-center text-content/80"><div className="text-5xl">🪑</div><p className="mt-3">No tables yet. Add your first table to start taking orders.</p></div>
      )}

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {tables?.map((t) => (
          <div
            key={t.id}
            className={`glass flex flex-col rounded-3xl p-4 animate-rise ${t.active ? '' : '!border-slate-200 !bg-slate-100/95 dark:!border-slate-700/50 dark:!bg-slate-800/60'}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className={`min-w-0 break-words text-2xl font-black leading-tight ${t.active ? '' : 'text-content/60'}`}>{t.name}</div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className={`chip whitespace-nowrap ${t.active ? 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300' : 'border-slate-300 bg-slate-200/80 text-slate-600 dark:border-slate-600/40 dark:bg-slate-700/60 dark:text-slate-300'}`}>
                  {t.active ? 'Enabled' : 'Disabled'}
                </span>
                <span className="chip whitespace-nowrap border-line/15 bg-tint/5 text-content/90">{t.seats} seats</span>
              </div>
            </div>
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => (
                <span key={n} className={`grid h-9 w-9 place-items-center rounded-xl text-xs font-bold ${t.occupiedSeats.includes(n) ? 'bg-amber-glow/20 text-amber-glow ring-1 ring-amber-glow/50' : t.active ? 'bg-tint/[0.07] text-content/80' : 'bg-white/80 text-content/50 dark:bg-tint/[0.05]'}`}>{n}</span>
              ))}
            </div>
            <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
              <button
                className="btn !min-h-[42px] !rounded-xl border border-slate-200 bg-white/95 !text-sm text-content transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 dark:border-line/20 dark:bg-tint/[0.08] dark:hover:border-accent/40 dark:hover:bg-accent/15 dark:hover:text-accent"
                onClick={() => open({ edit: t }, t)}
              >
                Edit
              </button>
              <button
                className={`btn !min-h-[42px] !rounded-xl border border-slate-200 bg-white/95 !text-sm text-content transition dark:border-line/20 dark:bg-tint/[0.08] ${t.active ? 'hover:border-rose-200 hover:bg-rose-100/80 hover:text-rose-700 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/15 dark:hover:text-rose-300' : 'hover:border-emerald-200 hover:bg-emerald-100/85 hover:text-emerald-700 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300'}`}
                onClick={() => toggle(t)}
              >
                {t.active ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        ))}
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
