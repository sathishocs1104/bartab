import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { PageHeader } from '../../components/ui.jsx';
import { rupees } from '../../lib/format.js';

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
  const [report, setReport] = useState(null);
  useEffect(() => { staffApi.get('/admin/reports/waiters').then(setReport).catch(() => {}); }, []);

  useEffect(() => {
    staffApi.get(`/admin/audit${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`).then((r) => setLogs(r.logs)).catch(() => {});
  }, [sessionId]);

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
            {report.waiters.map((w) => (
              <div key={w.id} className={`glass rounded-3xl p-4 ${w.flagged ? 'border-rose-glow/60' : ''}`}>
                <div className="flex items-center justify-between">
                  <div className="text-lg font-bold">{w.name}</div>
                  {w.flagged && <span className="chip border-rose-glow/60 bg-rose-glow/15 text-rose-glow">⚠ Review</span>}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-xl bg-tint/[0.06] p-2"><div className="text-lg font-extrabold">{w.itemsAdded}</div>items sold</div>
                  <div className={`rounded-xl p-2 ${w.rejectRate >= 20 ? 'bg-rose-glow/15 text-rose-glow' : 'bg-tint/[0.06]'}`}><div className="text-lg font-extrabold">{w.rejectRate}%</div>rejected by customers</div>
                  <div className="rounded-xl bg-tint/[0.06] p-2"><div className="text-lg font-extrabold">{rupees(w.billed)}</div>billed</div>
                  <div className="rounded-xl bg-tint/[0.06] p-2"><div className="text-lg font-extrabold">{w.voidRequests}</div>void requests</div>
                  <div className={`rounded-xl p-2 ${w.escapedTabs >= 2 ? 'bg-rose-glow/15 text-rose-glow' : 'bg-tint/[0.06]'}`}><div className="text-lg font-extrabold">{w.escapedTabs}</div>abscond count</div>
                  <div className="rounded-xl bg-tint/[0.06] p-2"><div className="text-lg font-extrabold">{w.manualVerifies}</div>manual verifies</div>
                  <div className={`rounded-xl p-2 ${w.repeatOwnerDevices > 0 ? 'bg-amber-glow/15 text-amber-glow' : 'bg-tint/[0.06]'}`}><div className="text-lg font-extrabold">{w.repeatOwnerDevices}</div>repeat owner phones</div>
                  <div className={`rounded-xl p-2 ${w.fastConfirms >= 3 ? 'bg-amber-glow/15 text-amber-glow' : 'bg-tint/[0.06]'}`}><div className="text-lg font-extrabold">{w.fastConfirms}</div>instant confirms</div>
                </div>
              </div>
            ))}
            {report.waiters.length === 0 && <div className="text-content/75">No waiters yet.</div>}
          </div>
        </section>
      )}
      <div className="space-y-2">
        {logs?.map((l) => (
          <div key={l.id} className="glass flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-3">
            <span className="w-20 shrink-0 text-sm text-content/70">{new Date(l.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            <span className={`chip ${TONE(l.action)}`}>{l.action === 'SESSION_ESCAPED' ? 'SESSION_ABSCONDED' : l.action}</span>
            <span className="chip border-line/10 text-content/75">{l.actorType}</span>
            {l.table && <span className="text-sm text-content/75">{l.table}</span>}
            <span className="min-w-0 basis-full text-sm text-content/90 sm:basis-auto">{summary(l)}</span>
          </div>
        ))}
        {logs?.length === 0 && <div className="glass rounded-3xl p-10 text-center text-content/75">Nothing logged yet.</div>}
      </div>
    </div>
  );
}
