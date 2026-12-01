import { useState } from 'react';
import { staffApi } from '../lib/api.js';
import { Sheet } from './ui.jsx';

export default function ChangePin({ open, onClose }) {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ ok: false, text: '' });

  const digits = (set) => (e) => set(e.target.value.replace(/\D/g, '').slice(0, 4));
  const valid = cur.length === 4 && next.length === 4 && next === again;

  const submit = async () => {
    setBusy(true); setMsg({ ok: false, text: '' });
    try {
      await staffApi.post('/staff/change-pin', { currentPin: cur, newPin: next });
      setMsg({ ok: true, text: 'PIN changed. Use the new PIN next time you sign in.' });
      setCur(''); setNext(''); setAgain('');
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Change PIN">
      <div className="space-y-3">
        {[['Current PIN', cur, setCur], ['New PIN (4 digits)', next, setNext], ['Repeat new PIN', again, setAgain]].map(([ph, v, set]) => (
          <input key={ph} className="input text-center text-2xl tracking-[.4em]" type="password" inputMode="numeric" maxLength={4} placeholder={ph} value={v} onChange={digits(set)} />
        ))}
        {next && again && next !== again && <p className="text-sm font-semibold text-rose-glow">PINs do not match</p>}
        {msg.text && <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${msg.ok ? 'bg-mint/15 text-mint' : 'bg-rose-glow/15 text-rose-glow'}`}>{msg.text}</p>}
        <button className="btn-primary" disabled={busy || !valid} onClick={submit}>Save new PIN</button>
      </div>
    </Sheet>
  );
}
