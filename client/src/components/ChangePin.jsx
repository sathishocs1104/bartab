import { useStaff } from './StaffContext.jsx';
import { useState } from 'react';
import { staffApi } from '../lib/api.js';
import { Sheet } from './ui.jsx';

export default function ChangePin({ open, onClose }) {
  const { staff } = useStaff();
  const manager = staff?.role === 'MANAGER';
  const labelName = 'PIN';
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ ok: false, text: '' });

  const digits = (set) => (e) => set(manager && set === setCur ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 4));
  const valid = (manager ? cur.length >= 4 : cur.length === 4) && /^\d{4}$/.test(next) && next === again;

  const submit = async () => {
    setBusy(true); setMsg({ ok: false, text: '' });
    try {
      await staffApi.post('/staff/change-pin', { currentPin: cur, newPin: next });
      setMsg({ ok: true, text: `${labelName} changed. Use it next time you sign in.` });
      setCur(''); setNext(''); setAgain('');
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };

  return (
    <Sheet open={open} onClose={onClose} title={`Change ${labelName}`}>
      <div className="space-y-4">
        <p className="text-xs text-content/70">Enter your current PIN (or existing admin password) and choose a new 4-digit PIN.</p>
        {[
          [manager ? 'Current PIN or password' : 'Current PIN', cur, setCur],
          ['New PIN (4 digits)', next, setNext],
          [`Confirm new ${labelName}`, again, setAgain],
        ].map(([label, v, set]) => (
          <label key={label} className="block space-y-1.5">
            <span className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-content/75">
              <span>{label}</span>
              <span className="tabular-nums text-[11px] text-content/50">{v.length}/{manager && set === setCur ? 128 : 4}</span>
            </span>
            <input
              className="input !min-h-[48px] text-center text-xl font-bold tracking-[0.5em] placeholder:tracking-[0.35em] placeholder:text-content/30 focus:ring-2 focus:ring-accent/40"
              type="password"
              inputMode={manager && set === setCur ? 'text' : 'numeric'}
              maxLength={manager && set === setCur ? 128 : 4}
              placeholder="••••"
              value={v}
              onChange={digits(set)}
            />
          </label>
        ))}
        {next && again && next !== again && (
          <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
            New values do not match
          </p>
        )}
        {msg.text && (
          <p className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${msg.ok ? 'bg-mint/15 text-mint' : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'}`}>
            {msg.text}
          </p>
        )}
        <button className="btn-primary !mt-2 !min-h-[48px] font-bold" disabled={busy || !valid} onClick={submit}>
          {busy ? 'Saving…' : `Save new ${labelName}`}
        </button>
      </div>
    </Sheet>
  );
}
