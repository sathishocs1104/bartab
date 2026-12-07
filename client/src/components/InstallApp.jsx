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
  return (
    <div className="mt-2 space-y-3 border-t border-[#E9E4F5] pt-4 dark:border-line/15">
      {available && (
        <button
          type="button"
          className="btn-ghost !min-h-[44px] !rounded-xl !text-sm"
          onClick={() => installApp().catch(() => setError('Use your browser menu to install Unwind.'))}
        >
          Install Unwind
        </button>
      )}
      <div className="flex items-center gap-3 rounded-2xl border border-[#EDE9FE] bg-[#F8F6FF] p-3 text-left dark:border-line/15 dark:bg-tint/[0.06]">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EDE9FE] text-[#6D28D9] dark:bg-violet-500/20 dark:text-violet-300" aria-hidden="true">
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="6" y="2" width="12" height="20" rx="2.5" />
            <line x1="12" y1="18" x2="12.01" y2="18" strokeWidth="2.5" />
          </svg>
        </span>
        <p className="text-xs leading-relaxed text-content/75">
          Add <strong className="font-semibold text-content">Unwind</strong> to your home screen from your browser menu. On iPhone, open in Safari and choose Share →{' '}
          <span className="inline-block rounded-md bg-[#EDE9FE] px-1.5 py-0.5 font-semibold text-[#6D28D9] dark:bg-violet-500/20 dark:text-violet-300">
            Add to Home Screen.
          </span>
        </p>
      </div>
      {error && <p role="status" className="mt-2 text-center text-xs text-content/70">{error}</p>}
    </div>
  );
}
