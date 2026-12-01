import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Dark, touch-friendly dropdown (the native <select> popup is a white OS widget and unreadable on this dark UI).
 * options: [{ value, label, hint? }]. The list is a fixed-position portal so Sheets / scroll areas never clip it.
 */
export default function Select({ value, onChange, options, placeholder = 'Select…', className = '', ariaLabel, disabled }) {
  const btn = useRef(null);
  const list = useRef(null);
  const [pos, setPos] = useState(null); // { left, width, top?, bottom? } while open
  const current = options.find((o) => o.value === value);

  const close = () => setPos(null);
  const toggle = () => {
    if (pos) return close();
    const r = btn.current.getBoundingClientRect();
    const v = window.visualViewport;
    const topEdge = v?.offsetTop || 0;
    const bottomEdge = topEdge + (v?.height || window.innerHeight);
    const below = bottomEdge - r.bottom;
    const above = r.top - topEdge;
    const up = below < 260 && above > below;
    const maxH = Math.max(48, Math.min(360, (up ? above : below) - 16));
    const width = Math.min(r.width, window.innerWidth - 16);
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), width, top: up ? Math.max(topEdge + 8, r.top - maxH - 6) : r.bottom + 6, maxH });
  };

  useEffect(() => {
    if (!pos) return;
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    const onScroll = (e) => { if (!list.current?.contains(e.target)) close(); };
    window.addEventListener('scroll', onScroll, true);
    window.visualViewport?.addEventListener('resize', close);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', close); window.removeEventListener('scroll', onScroll, true); window.visualViewport?.removeEventListener('resize', close); };
  }, [pos]);

  return (
    <>
      <button
        ref={btn}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={!!pos}
        aria-label={ariaLabel}
        onClick={toggle}
        className={`input flex items-center justify-between gap-2 text-left !text-base disabled:opacity-50 ${className}`}
      >
        <span className={`min-w-0 flex-1 truncate ${current ? 'text-content' : 'text-content/60'}`}>{current ? current.label : placeholder}</span>
        <span className={`shrink-0 text-content/80 transition-transform ${pos ? 'rotate-180' : ''}`} aria-hidden="true">▾</span>
      </button>

      {pos && createPortal(
        <>
          <div className="fixed inset-0 z-[120]" onClick={close} />
          <ul
            ref={list}
            role="listbox"
            className="glass-strong fixed z-[121] overflow-y-auto rounded-2xl border border-line/20 p-1.5 shadow-2xl animate-fade"
            style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH }}
          >
            {options.length === 0 && <li className="px-3 py-3 text-content/70">Nothing to choose</li>}
            {options.map((o) => (
              <li key={String(o.value)} role="option" aria-selected={o.value === value}>
                <button
                  type="button"
                  onClick={() => { onChange(o.value); close(); }}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-base font-semibold transition active:scale-[.99] ${o.value === value ? 'bg-violet-500/25 text-content' : 'text-content/95 hover:bg-tint/10'}`}
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.hint && <span className="shrink-0 text-sm font-normal text-content/70">{o.hint}</span>}
                  {o.value === value && <span className="shrink-0 text-mint">✓</span>}
                </button>
              </li>
            ))}
          </ul>
        </>,
        document.body,
      )}
    </>
  );
}
