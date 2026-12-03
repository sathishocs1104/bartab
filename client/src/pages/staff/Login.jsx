import InstallApp from '../../components/InstallApp.jsx';
import { ThemeIconToggle } from '../../components/ThemeContext.jsx';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { useStaff } from '../../components/StaffContext.jsx';
import { Aurora } from '../../components/ui.jsx';

export default function Login() {
  const { staff, login } = useStaff();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (staff) return <Navigate to={staff.role === 'MANAGER' ? '/admin/dashboard' : '/staff'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r = await staffApi.post('/staff/login', { name: name.trim(), pin });
      login({ token: r.token, staff: r.staff });
      nav(r.staff.role === 'MANAGER' ? '/admin/dashboard' : '/staff', { replace: true });
    } catch (e2) { setErr(e2.message); setPin(''); }
    setBusy(false);
  };

  return (
    <div className="login-page grid place-items-center px-5">
      <Aurora /><div className="absolute right-4 top-[max(1rem,var(--safe-t))]"><ThemeIconToggle /></div>
      <form onSubmit={submit} className="glass w-full max-w-sm space-y-4 rounded-4xl p-7 animate-rise">
        <div className="text-center">
          <div className="login-brand text-6xl">🍸</div>
          <h1 className="mt-2 text-3xl font-black gradient-text">Bar Easy Staff</h1>
          <p className="text-sm text-content/70">Sign in with your name and PIN</p>
        </div>
        <input className="input" placeholder="Name" autoCapitalize="words" autoComplete="username" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input text-center text-3xl tracking-[.6em]" placeholder="••••" type="password" inputMode="numeric" pattern="\d*" maxLength={4} autoComplete="current-password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} />
        {err && <div className="rounded-xl bg-rose-glow/15 px-3 py-2 text-center text-sm font-semibold text-rose-glow">{err}</div>}
        <button className="btn-primary" disabled={busy || !name.trim() || pin.length !== 4}>{busy ? '…' : 'Sign in'}</button>
        <InstallApp />
      </form>
    </div>
  );
}
