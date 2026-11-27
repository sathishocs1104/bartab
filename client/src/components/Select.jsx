import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Dark, touch-friendly dropdown (the native <select> popup is a white OS widget and unreadable on this dark UI).
 * options: [{ value, label, hint? }]. The list is a fixed-position portal so Sheets / scroll areas never clip it.
 */
export default function Select({ value, onChange, options, placeholder = 'Select…', className = '', ariaLabel, disabled }) {
  const btn = useRef(null);
  const [pos, setPos] = useState(null); // { left, width, top?, bottom? } while open
  const current = options.find((o) => o.value === value);

  const close = () => setPos(null);
  const toggle = () => {
    if (pos) return close();
    const r = btn.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    const up = below < 260 && r.top > below; // not enough room below -> open upwards
    setPos({ left: r.left, width: r.width, ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), maxH: Math.min(360, (up ? r.top : below) - 16) });
  };

  useEffect(() => {
    if (!pos) return;
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); };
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
        <span className={`min-w-0 flex-1 truncate ${current ? 'text-white' : 'text-white/60'}`}>{current ? current.label : placeholder}</span>
        <span className={`shrink-0 text-white/80 transition-transform ${pos ? 'rotate-180' : ''}`} aria-hidden="true">▾</span>
      </button>

      {pos && createPortal(
        <>
          <div className="fixed inset-0 z-[120]" onClick={close} />
          <ul
            role="listbox"
            className="glass-strong fixed z-[121] overflow-y-auto rounded-2xl border border-white/20 p-1.5 shadow-2xl animate-fade"
            style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH }}
          >
            {options.length === 0 && <li className="px-3 py-3 text-white/70">Nothing to choose</li>}
            {options.map((o) => (
              <li key={String(o.value)} role="option" aria-selected={o.value === value}>
                <button
                  type="button"
                  onClick={() => { onChange(o.value); close(); }}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-base font-semibold transition active:scale-[.99] ${o.value === value ? 'bg-violet-500/25 text-white' : 'text-white/95 hover:bg-white/10'}`}
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.hint && <span className="shrink-0 text-sm font-normal text-white/70">{o.hint}</span>}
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
