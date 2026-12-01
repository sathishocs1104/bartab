import { useState } from 'react';
import { api } from '../lib/api.js';
import { useT } from '../lib/i18n.jsx';
import { Sheet } from './ui.jsx';

// "Not my table / something is wrong": tells the manager (any member can, even before being approved).
export default function ReportButton({ className = '' }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [state, setState] = useState({ busy: false, done: false, err: '' });

  const send = async () => {
    setState({ busy: true, done: false, err: '' });
    try { await api.post('/session/report', note.trim() ? { note: note.trim() } : {}); setState({ busy: false, done: true, err: '' }); }
    catch (e) { setState({ busy: false, done: false, err: e.message }); }
  };

  return (
    <>
      <button onClick={() => { setOpen(true); setState({ busy: false, done: false, err: '' }); }} className={`min-h-[44px] text-sm font-semibold text-content/80 underline ${className}`}>🚩 {t('report')}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`🚩 ${t('report')}`}>
        {state.done ? (
          <p className="rounded-2xl bg-mint/15 px-4 py-3 font-semibold text-mint">{t('reportDone')}</p>
        ) : (
          <div className="space-y-3">
            <input className="input" placeholder={t('reportAsk')} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
            {state.err && <p className="text-sm font-semibold text-rose-glow">{state.err}</p>}
            <button className="btn-danger" disabled={state.busy} onClick={send}>{t('reportSend')}</button>
          </div>
        )}
      </Sheet>
    </>
  );
}
