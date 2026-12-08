import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStaff } from '../../components/StaffContext.jsx';
export default function PlatformAccess() {
  const token = useRef(window.location.hash.slice(1));
  const started = useRef(false);
  const [error, setError] = useState('');
  const { login } = useStaff();
  const navigate = useNavigate();
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    history.replaceState(null, '', '/platform-access');
    fetch('/api/staff/platform-access', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ token: token.current }) }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Access failed');
      login(data); navigate('/admin/dashboard', { replace: true });
    }).catch(e => setError(e.message));
  }, [login, navigate]);
  return <main className="grid min-h-screen place-items-center p-6"><div className="glass max-w-md rounded-3xl p-8 text-center"><h1 className="mb-3 text-xl font-bold">Opening bar workspace</h1><p role={error ? 'alert' : 'status'}>{error || 'Signing you in securely…'}</p>{error && <p className="mt-3 text-sm text-content/60">Return to the superadmin portal and click Access for a new link.</p>}</div></main>;
}
