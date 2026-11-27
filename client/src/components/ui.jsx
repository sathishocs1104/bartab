import { useEffect, useState } from 'react';
import { useT } from '../lib/i18n.jsx';

export const Aurora = () => (
  <div className="aurora" aria-hidden="true"><i /><i /><i /></div>
);

export function LangToggle() {
  const { lang, setLang } = useT();
  return (
    <button onClick={() => setLang(lang === 'en' ? 'ta' : 'en')} className="chip border-white/15 bg-white/[0.06] min-h-[40px] px-4 text-sm" aria-label="Language">
      🌐 {lang === 'en' ? 'தமிழ்' : 'English'}
    </button>
  );
}

export function OfflineBanner({ show, text }) {
  if (!show) return null;
  return (
    <div className="sticky top-0 z-50 bg-rose-glow/90 text-white text-center text-sm font-semibold py-2 pt-safe backdrop-blur">
      ⚠️ {text}
    </div>
  );
}

const BADGES = {
  PENDING: 'bg-amber-glow/15 border-amber-glow/50 text-amber-glow',
  CONFIRMED: 'bg-mint/15 border-mint/40 text-mint',
  DISPUTED: 'bg-rose-glow/15 border-rose-glow/50 text-rose-glow',
  VOID_REQUESTED: 'bg-sky-glow/15 border-sky-glow/50 text-sky-glow',
  VOIDED: 'bg-white/5 border-white/15 text-white/70',
};
const BADGE_ICON = { PENDING: '●', CONFIRMED: '✓', DISPUTED: '!', VOID_REQUESTED: '?', VOIDED: '✕' };
const BADGE_KEY = { PENDING: 'pending', CONFIRMED: 'confirmed', DISPUTED: 'disputed', VOID_REQUESTED: 'voidReq', VOIDED: 'voided' };

export function StatusBadge({ status }) {
  const { t } = useT();
  return <span className={`chip ${BADGES[status]}`}>{BADGE_ICON[status]} {t(BADGE_KEY[status])}</span>;
}

// Bottom sheet on phones/tablets, centred dialog on desktop.
export function Sheet({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center animate-fade" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full md:max-w-md glass-strong rounded-t-4xl md:rounded-4xl p-5 pb-safe animate-sheet">
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-white/20 md:hidden" />
        {title && <h3 className="text-xl font-bold mb-4">{title}</h3>}
        {children}
      </div>
    </div>
  );
}

export function Spinner() {
  return <div className="h-10 w-10 rounded-full border-4 border-white/10 border-t-violet-400 animate-spin" />;
}

export function ErrorToast({ message, onDone }) {
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(onDone, 4000);
    return () => clearTimeout(id);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-28 z-[80] w-[min(92vw,420px)] animate-rise">
      <div className="glass-strong rounded-2xl px-4 py-3 text-rose-glow font-semibold text-center">{message}</div>
    </div>
  );
}

// Animated number for the pinned total.
export function useCountUp(target) {
  const [v, setV] = useState(target);
  useEffect(() => {
    const from = v; const start = performance.now(); let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / 600);
      setV(Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return v;
}

// Consistent page title row: title + subtitle on the left, optional actions on the right (vertically centred).
export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm leading-snug text-white/75 sm:text-base">{subtitle}</p>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}
