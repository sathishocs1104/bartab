import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { PageHeader } from '../../components/ui.jsx';

const TONE = (a) =>
  /DISPUTED|REJECTED|RESET|ESCAPED/.test(a) ? 'text-rose-glow border-rose-glow/40' :
  /CONFIRMED|APPROVED|CLOSED|STARTED/.test(a) ? 'text-mint border-mint/40' :
  /VOID/.test(a) ? 'text-sky-glow border-sky-glow/40' : 'text-white/90 border-white/15';

function summary(l) {
  const d = l.data || {};
  const bits = [d.name, d.from && d.to && `${d.from} → ${d.to}`, d.reason && `“${d.reason}”`, d.unpaidTotal !== undefined && `unpaid ₹${d.unpaidTotal / 100}`, d.manual && 'manual verify', d.note && `📝 ${d.note}`, d.qty && `×${d.qty}`].filter(Boolean);
  return bits.join(' · ');
}

export default function AuditLog() {
  const [params, setParams] = useSearchParams();
  const sessionId = params.get('sessionId') || '';
  const [logs, setLogs] = useState(null);

  useEffect(() => {
    staffApi.get(`/admin/audit${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`).then((r) => setLogs(r.logs)).catch(() => {});
  }, [sessionId]);

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Every status change, newest first.">
        {sessionId && <button className="chip min-h-[44px] border-white/20 bg-white/10 px-4 text-sm text-white" onClick={() => setParams({})}>One session · clear ✕</button>}
      </PageHeader>
      <div className="space-y-2">
        {logs?.map((l) => (
          <div key={l.id} className="glass flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-3">
            <span className="w-20 shrink-0 text-sm text-white/70">{new Date(l.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            <span className={`chip ${TONE(l.action)}`}>{l.action}</span>
            <span className="chip border-white/10 text-white/75">{l.actorType}</span>
            {l.table && <span className="text-sm text-white/75">{l.table}</span>}
            <span className="min-w-0 basis-full text-sm text-white/90 sm:basis-auto">{summary(l)}</span>
          </div>
        ))}
        {logs?.length === 0 && <div className="glass rounded-3xl p-10 text-center text-white/75">Nothing logged yet.</div>}
      </div>
    </div>
  );
}
