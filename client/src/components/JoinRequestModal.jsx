import { useState } from 'react';
import { api } from '../lib/api.js';
import { useT } from '../lib/i18n.jsx';
import { useTab } from './CustomerContext.jsx';
import { Sheet } from './ui.jsx';
import { layoutLabel } from '../lib/format.js';

// Full-screen "someone wants to join your tab": impossible to miss. "Not now" closes it and the page underneath is untouched;
// a NEW request (new member) pops it up again. Only the owner ever receives pendingMembers.
export default function JoinRequestModal() {
  const { t } = useT();
  const { tab } = useTab();
  // "Not now" survives a page reload (per guest), but a NEW guest always pops it up again.
  const [hidden, setHidden] = useState(() => new Set(JSON.parse(sessionStorage.getItem('bt_join_hidden') || '[]')));
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState('');

  const waiting = (tab?.pendingMembers || []).filter((m) => !hidden.has(m.id));
  if (!tab || tab.pending || !waiting.length || tab.session?.status === 'CLOSED') return null;

  const decide = async (m, approve) => {
    setBusy(m.id); setErr('');
    try { await api.post(`/members/${m.id}/${approve ? 'approve' : 'deny'}`); } catch (e) { setErr(e.message); }
    setBusy(null);
  };
  const close = () => setHidden((h) => { const n = new Set([...h, ...waiting.map((m) => m.id)]); sessionStorage.setItem('bt_join_hidden', JSON.stringify([...n])); return n; });

  return (
    <Sheet open onClose={close} title={t('joinTitle')} layer={110}>
      <div className="text-center">
        <div className="relative mx-auto grid h-16 w-16 place-items-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-amber-glow/30" />
          <span className="relative text-4xl">🙋</span>
        </div>
        <p className="mt-1 text-content/80">{t('table')} {layoutLabel(tab.session.layout, t('seat'))}</p>

        <ul className="mt-5 space-y-3">
          {waiting.map((m) => (
            <li key={m.id} className="rounded-3xl bg-tint/[0.07] p-4">
              <div className="break-words text-xl font-black">{m.name}</div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button className="btn-green" disabled={!!busy} onClick={() => decide(m, true)}>✓ {t('allow')}</button>
                <button className="btn-danger" disabled={!!busy} onClick={() => decide(m, false)}>✕ {t('deny')}</button>
              </div>
            </li>
          ))}
        </ul>

        <p className="mt-4 rounded-2xl bg-amber-glow/10 px-3 py-2 text-sm font-semibold text-amber-glow">⚠ {t('joinWarn')}</p>
        {err && <p className="mt-3 text-sm font-semibold text-rose-glow">{err}</p>}
        <button className="btn-ghost mt-4" onClick={close}>{t('notNow')}</button>
      </div>
    </Sheet>
  );
}
