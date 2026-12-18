import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { PageHeader } from '../../components/ui.jsx';
import { dateOf, rupees } from '../../lib/format.js';

const displayDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('-') : value;

const TONE = (a) =>
  /DISPUTED|REJECTED|RESET|ESCAPED|REPORT/.test(a) ? 'text-rose-glow border-rose-glow/40' :
  /CONFIRMED|APPROVED|CLOSED|STARTED/.test(a) ? 'text-mint border-mint/40' :
  /VOID/.test(a) ? 'text-sky-glow border-sky-glow/40' : 'text-content/90 border-line/15';

function summary(l) {
  const d = l.data || {};
  const bits = [d.name, d.from && d.to && `${d.from} → ${d.to}`, d.reason && `“${d.reason}”`, d.unpaidTotal !== undefined && `unpaid ₹${d.unpaidTotal / 100}`, d.manual && 'manual verify', d.note && `📝 ${d.note}`, d.qty && `×${d.qty}`].filter(Boolean);
  return bits.join(' · ');
}

export default function AuditLog() {
  const [params, setParams] = useSearchParams();
  const sessionId = params.get('sessionId') || '';
  const [logs, setLogs] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestId = useRef(0);
  const [report, setReport] = useState(null);
  useEffect(() => { staffApi.get('/admin/reports/waiters').then(setReport).catch(() => {}); }, []);

  const load = (cursor = null) => {
    if (typeof cursor !== 'string') cursor = null;
    setLoadingMore(true);
    const id = ++requestId.current;
    const qs = new URLSearchParams(Object.entries({ sessionId, cursor }).filter(([, v]) => v)).toString();
    staffApi.get(`/admin/audit${qs ? `?${qs}` : ''}`)
      .then((r) => {
        if (id !== requestId.current) return;
        setLogs((current) => cursor ? [...(current || []), ...r.logs.filter((l) => !(current || []).some((old) => old.id === l.id))] : r.logs);
        setNextCursor(r.nextCursor ?? null);
      })
      .catch(() => {})
      .finally(() => { if (id === requestId.current) setLoadingMore(false); });
  };

  useEffect(() => { load(); }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Every status change, newest first.">
        {sessionId && <button className="chip min-h-[44px] border-line/20 bg-tint/10 px-4 text-sm text-content" onClick={() => setParams({})}>One session · clear ✕</button>}
      </PageHeader>
      {report && !sessionId && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-widest text-content/75">
            Waiter report · This week (Mon–Sun){report.range ? ` · ${displayDate(report.range.from)} — ${displayDate(report.range.to)}` : ''}
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.waiters.map((w) => {
              const metrics = [
                { label: 'Items Sold', value: w.itemsAdded },
                { label: 'Total Billed', value: rupees(w.billed), accent: 'text-indigo-700 dark:text-indigo-300' },
                { label: 'Customer Rejects', value: `${w.rejectRate}%`, alert: w.rejectRate >= 20 },
                { label: 'Void Requests', value: w.voidRequests },
                { label: 'Abscond Tabs', value: w.escapedTabs, alert: w.escapedTabs >= 2 },
                { label: 'Manual Verifies', value: w.manualVerifies },
              ];
              return (
                <div key={w.id} className={`glass rounded-3xl p-4 sm:p-5 ${w.flagged ? 'border-rose-glow/60' : ''}`}>
                  <div className="flex items-center justify-between gap-2 border-b border-line/10 pb-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-extrabold text-accent">
                        {w.name?.[0]?.toUpperCase() || 'W'}
                      </span>
                      <div className="truncate text-lg font-extrabold tracking-tight text-content">{w.name}</div>
                    </div>
                    {w.flagged && <span className="chip shrink-0 border-rose-glow/60 bg-rose-glow/15 text-rose-glow">⚠ Review</span>}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {metrics.map((m) => (
                      <div
                        key={m.label}
                        className={`rounded-2xl border px-3 py-2.5 ${
                          m.alert
                            ? 'border-rose-glow/40 bg-rose-glow/10 text-rose-glow'
                            : 'border-line/10 bg-white/60 dark:bg-white/[0.04]'
                        }`}
                      >
                        <div className={`text-[11px] font-semibold uppercase tracking-wide ${m.alert ? 'text-rose-glow/90' : 'text-content/60'}`}>
                          {m.label}
                        </div>
                        <div className={`mt-1 text-xl font-extrabold leading-tight tabular-nums ${m.alert ? 'text-rose-glow' : m.accent || 'text-content'}`}>
                          {m.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            {report.waiters.length === 0 && <div className="text-content/75">No waiters yet.</div>}
          </div>
        </section>
      )}
      <div className="space-y-2">
        {logs?.map((l) => (
          <div key={l.id} className="glass flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-3">
            <span className="w-24 shrink-0 text-xs leading-tight text-content/70 tabular-nums">
              <span className="block font-semibold text-content/85">{dateOf(l.createdAt)}</span>
              <span>{new Date(l.createdAt).toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}</span>
            </span>
            <span className={`chip ${TONE(l.action)}`}>{l.action === 'SESSION_ESCAPED' ? 'SESSION_ABSCONDED' : l.action}</span>
            <span className="chip border-line/10 text-content/75">{l.actorType}</span>
            {l.table && <span className="text-sm text-content/75">{l.table}</span>}
            <span className="min-w-0 basis-full text-sm text-content/90 sm:basis-auto">{summary(l)}</span>
          </div>
        ))}
        {logs?.length === 0 && <div className="glass rounded-3xl p-10 text-center text-content/75">Nothing logged yet.</div>}
      </div>
      {nextCursor && (
        <div className="mt-5 flex flex-col items-center gap-2">
          <p className="text-xs font-medium text-content/65">Showing {logs?.length || 0} logs</p>
          <button type="button" className="btn-ghost !w-auto !px-5 !text-sm" disabled={loadingMore} onClick={() => load(nextCursor)}>
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  );
}
