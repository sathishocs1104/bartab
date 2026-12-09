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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tables?.map((t) => (
          <div key={t.id} className="glass rounded-4xl p-5 animate-rise">
            <div className="flex items-center justify-between gap-2">
              <div className={`text-4xl font-black ${t.active ? '' : 'text-content/60'}`}>{t.name}</div>
              <div className="flex items-center gap-1.5">
                <span className={`chip ${t.active ? 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300' : 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-300'}`}>
                  {t.active ? 'Enabled' : 'Disabled'}
                </span>
                <span className="chip border-line/15 bg-tint/5 text-content/90">{t.seats} seats</span>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {Array.from({ length: t.seats }, (_, i) => i + 1).map((n) => (
                <span key={n} className={`grid h-10 w-10 place-items-center rounded-xl text-sm font-bold ${t.occupiedSeats.includes(n) ? 'bg-amber-glow/20 text-amber-glow ring-1 ring-amber-glow/50' : t.active ? 'bg-tint/[0.07] text-content/80' : 'bg-tint/[0.05] text-content/50'}`}>{n}</span>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                className="btn !min-h-[48px] border border-slate-200 bg-white/90 !text-base text-content transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 dark:border-line/20 dark:bg-tint/[0.08] dark:hover:border-accent/40 dark:hover:bg-accent/15 dark:hover:text-accent"
                onClick={() => open({ edit: t }, t)}
              >
                Edit
              </button>
              <button
                className={`btn !min-h-[48px] border !text-base transition ${t.active ? 'border-rose-200 bg-rose-100/80 text-rose-700 hover:border-rose-600 hover:bg-rose-600 hover:text-white dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-600 dark:hover:text-white' : 'border-emerald-200 bg-emerald-100/85 text-emerald-700 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white'}`}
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
