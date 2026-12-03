import { useEffect, useState } from 'react';
import { canInstall, installApp } from '../lib/pwa.js';

export default function InstallApp() {
  const [available, setAvailable] = useState(canInstall);
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
  const [error, setError] = useState('');
  useEffect(() => {
    const refresh = () => setAvailable(canInstall());
    const done = () => setInstalled(true);
    window.addEventListener('bareasy:install', refresh);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('bareasy:install', refresh);
      window.removeEventListener('appinstalled', done);
    };
  }, []);
  if (installed) return null;
  return <div className="space-y-2 border-t border-line/15 pt-4 text-center">
    {available ? <button type="button" className="btn-ghost !min-h-[44px] !text-sm" onClick={() => installApp().catch(() => setError('Use your browser menu to install Bar Easy.'))}>Install Bar Easy</button>
      : <p className="text-xs leading-relaxed text-content/70">Add Bar Easy to your home screen from your browser menu. On iPhone, open in Safari and choose Share → Add to Home Screen.</p>}
    {error && <p role="status" className="text-xs text-content/70">{error}</p>}
  </div>;
}
