import { useCallback, useRef, useState } from 'react';
import { useT } from '../lib/i18n.jsx';

/**
 * 5-second undo for confirm/dispute. The server transition machine has no "undo", so the call is
 * simply held back client-side: Undo cancels it before it is ever sent (nothing auto-confirms).
 */
export function useUndoable(onError) {
  const [queued, setQueued] = useState({}); // key -> { label, kind }
  const timers = useRef({});

  const undo = useCallback((key) => {
    clearTimeout(timers.current[key]);
    delete timers.current[key];
    setQueued((q) => { const { [key]: _x, ...rest } = q; return rest; });
  }, []);

  const queue = useCallback((key, info, run) => {
    if (timers.current[key]) return;
    timers.current[key] = setTimeout(async () => {
      try { await run(); } catch (e) { onError?.(e.message); }
      delete timers.current[key];
      setQueued((q) => { const { [key]: _x, ...rest } = q; return rest; });
    }, 5000);
    setQueued((q) => ({ ...q, [key]: info }));
    navigator.vibrate?.(30);
  }, [onError]);

  return { queued, queue, undo };
}

export function UndoToasts({ queued, undo }) {
  const { t } = useT();
  const keys = Object.keys(queued);
  if (!keys.length) return null;
  return (
    <div className="fixed inset-x-0 bottom-[calc(var(--mobile-actions-height,100px)+12px)] lg:bottom-6 z-[90] pointer-events-none max-h-[35dvh] overflow-y-auto flex flex-col items-center gap-2 px-4">
      {keys.map((k) => (
        <div key={k} className="glass-strong pointer-events-auto relative w-full max-w-md overflow-hidden rounded-2xl animate-rise">
          <div className="flex items-center gap-3 pl-4 pr-2 py-2">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-content/75">{queued[k].kind === 'dispute' ? t('disputing') : t('confirming')}</div>
              <div className="truncate font-semibold">{queued[k].label}</div>
            </div>
            <button onClick={() => undo(k)} className="min-h-[56px] rounded-xl bg-tint/10 px-6 font-bold text-amber-glow active:scale-95">{t('undo')}</button>
          </div>
          <div className="absolute bottom-0 left-0 h-1 w-full origin-left bg-gradient-to-r from-violet-400 to-cyan-300 animate-drain" />
        </div>
      ))}
    </div>
  );
}
