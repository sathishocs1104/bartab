import { useEffect, useRef, useState } from 'react';

/**
 * Waiter scans the customer's 6-digit "confirmed" QR. Uses the camera + BarcodeDetector where the
 * browser has them (camera needs https or localhost); manual 6-digit entry always works.
 */
export default function CodeScanner({ onCode, busy }) {
  const video = useRef(null);
  const callback = useRef(onCode);
  const scanning = useRef(false);
  const busyRef = useRef(busy);
  callback.current = onCode;
  busyRef.current = busy;
  const [manual, setManual] = useState('');
  const [camOk, setCamOk] = useState(null);

  useEffect(() => {
    let stream; let timer; let stopped = false; let lastCode = ''; let lastScanAt = 0;
    (async () => {
      if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return setCamOk(false);
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        if (stopped) return;
        setCamOk(true);
        timer = setInterval(async () => {
          if (scanning.current || busyRef.current || stopped) return;
          scanning.current = true;
          try {
            const [hit] = await detector.detect(video.current);
            if (!stopped && hit && /^\d{6}$/.test(hit.rawValue) && (hit.rawValue !== lastCode || Date.now() - lastScanAt > 2000)) {
              lastCode = hit.rawValue; lastScanAt = Date.now();
              await callback.current(hit.rawValue);
            }
          } catch { /* frame not ready */ } finally { scanning.current = false; }
        }, 350);
      } catch { stream?.getTracks().forEach(t => t.stop()); if (!stopped) setCamOk(false); }
    })();
    return () => { stopped = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      {camOk !== false && (
        <div className="relative overflow-hidden rounded-3xl border border-indigo-400/30 bg-black/80 shadow-lg dark:border-emerald-400/35">
          <video ref={video} playsInline muted className="max-h-[35dvh] aspect-square w-full object-cover" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="relative h-44 w-44">
              <span className="absolute left-0 top-0 h-6 w-6 rounded-tl-xl border-l-4 border-t-4 border-indigo-400 dark:border-emerald-400" />
              <span className="absolute right-0 top-0 h-6 w-6 rounded-tr-xl border-r-4 border-t-4 border-indigo-400 dark:border-emerald-400" />
              <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-indigo-400 dark:border-emerald-400" />
              <span className="absolute bottom-0 right-0 h-6 w-6 rounded-br-xl border-b-4 border-r-4 border-indigo-400 dark:border-emerald-400" />
              <span className="animate-scan-sweep absolute inset-x-2 top-1/2 h-0.5 rounded-full bg-indigo-400 shadow-[0_0_10px_rgba(129,140,248,0.9)] dark:bg-emerald-400 dark:shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
            </div>
          </div>
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-md">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            Live QR Scan
          </span>
        </div>
      )}
      {camOk === false && (
        <div className="flex items-start gap-3 rounded-2xl border border-indigo-400/25 bg-[#F5F3FF] p-3.5 text-sm text-content/85 dark:border-emerald-400/25 dark:bg-emerald-500/10">
          <span className="text-xl" aria-hidden="true">🍸</span>
          <p className="leading-snug">Camera scan is unavailable here. Ask the customer for their 6-digit confirmation code and enter it below.</p>
        </div>
      )}
      <label className="block space-y-1.5">
        <span className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-content/75">
          <span>Customer 6-digit code</span>
          <span className="tabular-nums text-[11px] text-content/50">{manual.length}/6</span>
        </span>
        <input
          className="input !min-h-[54px] text-center text-2xl font-extrabold tracking-[0.45em] placeholder:tracking-[0.35em] placeholder:text-content/30 focus:ring-2 focus:ring-accent/40"
          inputMode="numeric"
          maxLength={6}
          placeholder="000000"
          value={manual}
          onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))}
        />
      </label>
      <button
        type="button"
        className="inline-flex min-h-[50px] w-full items-center justify-center gap-3 rounded-full bg-[#14532D] px-6 py-3 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(20,83,45,0.28)] transition-all hover:bg-[#166534] active:scale-[0.98] disabled:opacity-45"
        disabled={busy || manual.length !== 6}
        onClick={() => onCode(manual)}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-sm font-bold" aria-hidden="true">✓</span>
        <span>{busy ? 'Verifying…' : 'Verify Customer'}</span>
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
    </div>
  );
}
