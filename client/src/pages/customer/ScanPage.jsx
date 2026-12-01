import { ThemeIconToggle } from '../../components/ThemeContext.jsx';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useT } from '../../lib/i18n.jsx';
import { Aurora, Spinner } from '../../components/ui.jsx';

// The waiter's order QR lands here: /r/:token. The first device becomes owner; others wait for approval.
export default function ScanPage() {
  const { token } = useParams();
  const nav = useNavigate();
  const pathname = useLocation().pathname;
  const recovery = pathname.startsWith('/recover/');
  const invite = pathname.startsWith('/j/'); // owner's invite QR vs waiter's order QR
  const { t } = useT();
  const [err, setErr] = useState('');

  useEffect(() => {
    api.post(`/${recovery ? 'recover' : invite ? 'j' : 'r'}/${encodeURIComponent(token)}/scan`)
      .then((r) => nav(r.approved ? '/tab' : '/waiting', { replace: true }))
      .catch((e) => setErr(e.status === 404 ? t('badCode') : e.message));
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <Aurora /><div className="absolute right-4 top-[max(1rem,var(--safe-t))]"><ThemeIconToggle /></div>
      <div className="glass rounded-4xl p-10 animate-rise">
        {err ? <><div className="text-5xl">🚫</div><p className="mt-4 text-lg font-semibold text-rose-glow">{err}</p></>
          : <><div className="flex justify-center"><Spinner /></div><p className="mt-5 text-lg font-semibold text-content/90">{t('opening')}</p></>}
      </div>
    </div>
  );
}
