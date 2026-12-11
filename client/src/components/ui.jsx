import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../lib/i18n.jsx';

export const Aurora = () => (
  <div className="aurora" aria-hidden="true"><i /><i /><i /></div>
);

export function LangToggle() {
  const { lang, setLang } = useT();
  return (
    <button onClick={() => setLang(lang === 'en' ? 'ta' : 'en')} className="chip border-line/15 bg-tint/[0.06] min-h-[44px] px-3 text-sm" aria-label="Language">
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
  VOIDED: 'bg-tint/5 border-line/15 text-content/70',
};
const BADGE_ICON = { PENDING: '●', CONFIRMED: '✓', DISPUTED: '!', VOID_REQUESTED: '?', VOIDED: '✕' };
const BADGE_KEY = { PENDING: 'pending', CONFIRMED: 'confirmed', DISPUTED: 'disputed', VOID_REQUESTED: 'voidReq', VOIDED: 'voided' };

export function StatusBadge({ status }) {
  const { t } = useT();
  return <span className={`chip ${BADGES[status]}`}>{BADGE_ICON[status]} {t(BADGE_KEY[status])}</span>;
}

// Shared dialogs follow the visible viewport, including the mobile keyboard.
let openSheets = 0;
let savedOverflow = '';
export function Sheet({ open, onClose, title, children, footer, layer = 70, wide = false }) {
  const { t } = useT();
  const titleId = useId();
  const panel = useRef(null);
  const closeButton = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [viewport, setViewport] = useState(null);
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement;
    if (openSheets++ === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    const update = () => {
      const v = window.visualViewport;
      setViewport(v ? { top: v.offsetTop, height: v.height } : null);
    };
    update();
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    const focusTimer = requestAnimationFrame(() => closeButton.current?.focus({ preventScroll: true }));
    const onKey = (e) => {
      const dialogs = [...document.querySelectorAll('[data-sheet]')];
      const top = dialogs.sort((a, b) => Number(a.style.zIndex) - Number(b.style.zIndex)).at(-1);
      if (!top?.contains(panel.current) || document.querySelector('[role="listbox"]')) return;
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); }
      if (e.key === 'Tab') {
        const controls = [...panel.current.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), [tabindex="0"]')].filter((el) => el.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', onKey);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
      if (--openSheets === 0) document.body.style.overflow = savedOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const reveal = () => {
      const active = document.activeElement;
      const content = panel.current?.querySelector('.sheet-content');
      if (!content?.contains(active)) return;
      const field = active.getBoundingClientRect();
      const bounds = content.getBoundingClientRect();
      if (field.bottom > bounds.bottom - 12) content.scrollTop += field.bottom - bounds.bottom + 12;
      else if (field.top < bounds.top + 12) content.scrollTop -= bounds.top - field.top + 12;
    };
    const frame = requestAnimationFrame(reveal);
    panel.current?.addEventListener('focusin', reveal);
    const currentPanel = panel.current;
    return () => { cancelAnimationFrame(frame); currentPanel?.removeEventListener('focusin', reveal); };
  }, [open, viewport?.height, viewport?.top]);
  if (!open) return null;
  return createPortal(
    <div data-sheet className={`sheet-overlay fixed inset-x-0 flex items-end justify-center md:items-center ${viewport?.height < 480 ? 'sheet-short' : ''}`} style={{ zIndex: layer, ...(viewport || {}) }} role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : t('close')}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div ref={panel} className={`sheet-dialog glass-strong relative flex w-full min-w-0 flex-col rounded-t-3xl md:rounded-3xl ${wide ? 'md:max-w-[580px]' : 'md:max-w-md'}`}>
        <div className="sheet-heading flex shrink-0 items-center justify-between gap-3 border-b border-line/10 px-4 py-3 sm:px-5">
          {title && <h3 id={titleId} className="min-w-0 break-words text-lg font-bold leading-snug">{title}</h3>}
          <button ref={closeButton} type="button" className="ml-auto min-h-[44px] shrink-0 rounded-xl bg-tint/10 px-3 font-semibold" onClick={onClose}>{t('close')} ✕</button>
        </div>
        <div className={`sheet-content min-h-0 overflow-y-auto px-4 pt-3 sm:px-5 ${footer ? 'pb-3' : 'pb-safe'}`}>{children}</div>
        {footer && <div className="sheet-footer shrink-0 border-t border-line/10 px-4 pt-3 pb-safe sm:px-5">{footer}</div>}
      </div>
    </div>, document.body
  );
}

// Reserve exactly the height of the phone's action bar, including translated text.
export function MobileActions({ children }) {
  const bar = useRef(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const update = () => {
      const h = bar.current?.getBoundingClientRect().height || 0;
      setHeight(h);
      document.documentElement.style.setProperty('--mobile-actions-height', `${h}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar.current);
    return () => { observer.disconnect(); document.documentElement.style.removeProperty('--mobile-actions-height'); };
  }, []);
  return <>
    <div className="lg:hidden" style={{ height: height + 16 }} aria-hidden="true" />
    <div ref={bar} className="fixed inset-x-0 bottom-0 z-40 lg:hidden">
      <div className="glass-strong mx-auto max-w-lg space-y-3 rounded-t-3xl px-4 pt-3 pb-safe">{children}</div>
    </div>
  </>;
}

export function Spinner() {
  return <div className="h-10 w-10 rounded-full border-4 border-line/10 border-t-violet-400 animate-spin" />;
}

export function ErrorToast({ message, onDone }) {
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(onDone, 4000);
    return () => clearTimeout(id);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div className="fixed inset-x-0 top-20 z-[95] mx-auto w-[min(92vw,420px)] animate-rise">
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

export function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/80 bg-emerald-100/80 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
      <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
      Live
    </span>
  );
}

// Consistent page title row: title + subtitle on the left, optional actions on the right (vertically centred).
export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm leading-snug text-content/75 sm:text-base">{subtitle}</p>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}
