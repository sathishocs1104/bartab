import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { rupees } from '../../lib/format.js';
import { useLive } from '../../components/StaffContext.jsx';
import { ErrorToast, PageHeader } from '../../components/ui.jsx';
import Select from '../../components/Select.jsx';

const dateInIndia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const displayDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('-') : value;
const ACTION = {
  CONFIRM: ['Customer confirmation', (a) => `${a.count} items awaiting review`],
  VERIFY: ['Waiter verification', (a) => `${a.count} rounds ready to scan`],
  PAYMENT: ['Collect payment', (a) => `${rupees(a.amount)} confirmed`],
  LONG_OPEN: ['Open over 2 hours', (a) => `${a.minutes} minutes open`],
  FIRST_SCAN: ['First customer scan', () => 'Show the order QR to the customer'],
};
const card = 'glass rounded-3xl p-5';
export default function Dashboard() {
  const [period, setPeriod] = useState('today');
  const [from, setFrom] = useState(dateInIndia);
  const [to, setTo] = useState(dateInIndia);
  const [waiter, setWaiter] = useState('');
  const [waiters, setWaiters] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [selectedBar, setSelectedBar] = useState(null);
  const request = useRef(0);
  const valid = period !== 'custom' || (from && to && from <= to);
  const load = useCallback(async () => {
    const id = ++request.current;
    if (!valid) { setLoading(false); return; }
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period, ...(waiter && { waiterId: waiter }), ...(period === 'custom' && { from, to }) });
      const next = await staffApi.get(`/admin/dashboard?${qs}`);
      if (id === request.current) { setData(next); setErr(''); }
    } catch (e) { if (id === request.current) { setData(null); setErr(e.message); } }
    finally { if (id === request.current) setLoading(false); }
  }, [period, waiter, from, to, valid]);
  useLive('tables:update', load);
  useLive('menu:update', load);
  useLive('waiters:update', () => { staffApi.get('/admin/waiters').then((r) => setWaiters(r.waiters)).catch((e) => setErr(e.message)); load(); });
  useEffect(() => {
    setData(null); setSelectedBar(null); load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);

  const s = data?.summary;
  const max = Math.max(1, ...(data?.chart.map((p) => p.amount) || []));
  const historyQuery = new URLSearchParams({ ...(waiter && { waiterId: waiter }), from: data?.range.from || '', to: data?.range.to || '' });
  return <div className="space-y-6">
    <PageHeader title="Bar dashboard" subtitle="Collections, waiter performance and live work. All dates use India time.">
      <button className="btn-ghost !w-auto !text-sm" disabled={loading || !valid} onClick={load}>{loading ? 'Updating…' : 'Refresh'}</button>
    </PageHeader>
    <div className={card}>
      <div className="flex flex-wrap gap-2" aria-label="Reporting period">
        {[['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['month', 'This month'], ['custom', 'Date range']].map(([key, label]) => <button key={key} aria-pressed={period === key} onClick={() => setPeriod(key)} className={`min-h-[44px] rounded-xl px-4 font-semibold ${period === key ? 'bg-violet-500 text-content' : 'bg-tint/10 text-content/75'}`}>{label}</button>)}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div><span className="mb-1 block text-sm text-content/70">Waiter</span><Select ariaLabel="Dashboard waiter" value={waiter} onChange={setWaiter} options={[{ value: '', label: 'All waiters' }, ...waiters.map((w) => ({ value: w.id, label: w.name + (w.active ? '' : ' (disabled)') }))]} /></div>
        {period === 'custom' && <>
          <label className="text-sm text-content/70">From<input className="input mt-1" type="date" value={from} max={to || dateInIndia()} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="text-sm text-content/70">To<input className="input mt-1" type="date" value={to} min={from} max={dateInIndia()} onChange={(e) => setTo(e.target.value)} /></label>
        </>}
      </div>
      {!valid && <p className="mt-3 text-amber-glow">Choose both dates, with From on or before To.</p>}
      {data && valid && <p className="mt-3 text-sm text-content/65">{displayDate(data.range.from)} — {displayDate(data.range.to)} · Collections filtered by payment collector; live work by seating/order waiter.</p>}
    </div>

    {!data && loading && <p role="status" className="py-8 text-center text-content/70">Loading dashboard…</p>}
    {data && valid && <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[
          ['Collected sales', rupees(s.sales), 'Cash / UPI / Card bills closed in this period'],
          ['Paid bills', s.bills, 'Excludes escaped and force-reset tabs'],
          ['Average bill', rupees(s.average), 'Collected sales ÷ paid bills'],
          ['Customers served', s.customers, `Recorded headcount on paid bills · ${s.missingHeadcounts} bills without headcount`],
          ['Unpaid / escaped', rupees(s.unpaid), 'Confirmed amount left unpaid in this period'],
          ['Open tab amount · live', rupees(s.openAmount), `${s.openTabs} open tabs · ${s.occupiedTables} occupied tables now`],
        ].map(([label, value, hint]) => <div key={label} className={card}><p className="text-sm font-semibold text-content/70">{label}</p><div className="mt-2 break-words text-3xl font-black">{value}</div><p className="mt-2 text-xs text-content/60">{hint}</p></div>)}
      </div>

      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-lg font-bold">Collected sales trend</h2><p className="text-sm text-content/65">Tap a bar for amount and bill count.</p></div>
          <div className="text-sm"><strong>{s.changePercent === null ? 'No comparison baseline' : `${s.changePercent > 0 ? '+' : ''}${s.changePercent}% vs previous period`}</strong><p className="text-content/60">Previous: {rupees(s.previousSales)} · equal days, same elapsed time</p></div>
        </div>
        <div className="mt-5 overflow-x-auto pb-2">
          <div className="flex h-52 items-end gap-2" style={{ minWidth: Math.max(400, data.chart.length * 30) }}>
            {data.chart.map((p, i) => <button key={p.label} className="group flex h-full min-w-0 flex-1 flex-col justify-end gap-2 text-center" aria-label={`${displayDate(p.label)}: ${rupees(p.amount)}, ${p.bills} bills`} title={`${displayDate(p.label)}: ${rupees(p.amount)} · ${p.bills} bills`} onClick={() => setSelectedBar(i)}>
              <span className={`block w-full rounded-t-md ${selectedBar === i ? 'bg-mint' : 'bg-violet-400 group-hover:bg-cyan-300'}`} style={{ height: Math.max(3, p.amount / max * 160) }} />
              <span className="h-6 text-[10px] text-content/65">{data.chart.length === 24 && !p.label.includes('-') ? p.label.slice(0, 2) : displayDate(p.label).slice(0, 5)}</span>
            </button>)}
          </div>
        </div>
        <p className="mt-2 text-sm text-content/75" aria-live="polite">{selectedBar !== null && data.chart[selectedBar] ? `${displayDate(data.chart[selectedBar].label)}: ${rupees(data.chart[selectedBar].amount)} · ${data.chart[selectedBar].bills} bills` : s.bills ? 'Amounts are based on recorded payment time.' : 'No paid bills in this period.'}</p>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card}><h2 className="mb-4 text-lg font-bold">Payment split</h2>
          {data.payments.map((p) => <div key={p.method} className="mb-4"><div className="mb-2 flex justify-between gap-3"><span>{p.method} <span className="text-sm text-content/60">· {p.count} bills</span></span><strong>{rupees(p.amount)}</strong></div><div className="h-2 rounded-full bg-tint/10"><div className="h-full rounded-full bg-cyan-300" style={{ width: `${s.sales ? p.amount / s.sales * 100 : 0}%` }} /></div></div>)}
          <Link className="text-sm text-sky-glow underline" to={`/admin/sessions?${historyQuery}`}>Open session history</Link>
        </section>
        <section className={card}><div className="flex justify-between gap-3"><h2 className="text-lg font-bold">Unavailable menu · live</h2><Link className="text-sky-glow underline" to="/admin/menu">Manage stock</Link></div>
          <p className="mt-1 text-sm text-content/60">{data.stock.count} servings unavailable across the bar</p>
          <ul className="mt-3 max-h-60 space-y-2 overflow-auto">{data.stock.items.map((m) => <li key={m.id} className="rounded-xl bg-tint/5 p-2 text-sm">{m.name} · {m.size || 'Standard'}<span className="block text-xs text-content/60">{m.category}</span></li>)}</ul>
          {!data.stock.count && <p className="mt-5 text-mint">All menu servings are available.</p>}
          {data.stock.count > data.stock.items.length && <p className="mt-2 text-sm text-content/65">Showing first {data.stock.items.length}; open Menu for all.</p>}
        </section>
      </div>

      <section className={card}><h2 className="text-lg font-bold">Needs attention · live now</h2><p className="mt-1 text-sm text-content/60">Includes current tabs from earlier days. Multiple actions can belong to the same table.</p>
        {!data.actions.length && <p className="mt-4 text-mint">No pending actions.</p>}
        <div className="mt-4 grid gap-3 md:grid-cols-2">{data.actions.map((a, i) => <Link key={`${a.sessionId || a.bookingId}-${a.kind}-${i}`} to={a.sessionId ? `/admin/sessions?sessionId=${encodeURIComponent(a.sessionId)}` : '/admin/tables'} className="flex items-center gap-3 rounded-2xl bg-tint/5 p-4 hover:bg-tint/10"><span className="text-xl font-black">{a.table}</span><div className="min-w-0 flex-1"><strong className="block">{ACTION[a.kind][0]}</strong><span className="text-sm text-content/65">{ACTION[a.kind][1](a)}</span></div><span aria-hidden="true">→</span></Link>)}</div>
      </section>

      <section className={card}><h2 className="text-lg font-bold">Waiter performance</h2><p className="mt-1 text-sm text-content/60">Sessions handled started in this period and can involve multiple waiters. Collections count each paid bill once, under its collector.</p>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="border-b border-line/15 text-content/60"><tr>{['Waiter', 'Sessions handled', 'Bills collected', 'Collection', 'Average bill'].map((h) => <th key={h} className="px-2 py-3">{h}</th>)}</tr></thead><tbody>{data.waiters.map((w) => <tr key={w.id} className="border-b border-line/5"><td className="px-2 py-3 font-semibold">{w.name}{!w.active && <span className="block text-xs text-content/50">Disabled</span>}</td><td className="px-2">{w.sessions}</td><td className="px-2">{w.bills}</td><td className="px-2">{rupees(w.amount)}</td><td className="px-2">{rupees(w.average)}</td></tr>)}</tbody></table></div>
        {!data.waiters.length && <p className="mt-4 text-content/65">No waiters to report.</p>}
        {data.otherCollections > 0 && <p className="mt-3 text-sm text-content/65">Manager / unattributed collections: {rupees(data.otherCollections)}. Included in overall sales, not assigned to waiters.</p>}
      </section>
    </>}
    <ErrorToast message={err} onDone={() => setErr('')} />
  </div>;
}
