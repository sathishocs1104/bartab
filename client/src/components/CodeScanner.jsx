import { useEffect, useRef, useState } from 'react';

/**
 * Waiter scans the customer's 6-digit "confirmed" QR. Uses the camera + BarcodeDetector where the
 * browser has them (camera needs https or localhost); manual 6-digit entry always works.
 */
export default function CodeScanner({ onCode, busy }) {
  const video = useRef(null);
  const [manual, setManual] = useState('');
  const [camOk, setCamOk] = useState(null);

  useEffect(() => {
    let stream; let timer; let stopped = false;
    (async () => {
      if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return setCamOk(false);
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped) return;
        video.current.srcObject = stream;
        await video.current.play();
        setCamOk(true);
        timer = setInterval(async () => {
          try {
            const [hit] = await detector.detect(video.current);
            if (hit && /^\d{6}$/.test(hit.rawValue)) onCode(hit.rawValue);
          } catch { /* frame not ready */ }
        }, 350);
      } catch { setCamOk(false); }
    })();
    return () => { stopped = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      {camOk !== false && <video ref={video} playsInline muted className="aspect-square w-full rounded-3xl bg-black/50 object-cover" />}
      {camOk === false && <p className="rounded-2xl bg-white/5 p-3 text-sm text-white/80">Camera scan is not available here (needs https or a supported browser). Type the 6-digit code shown on the customer's phone.</p>}
      <input className="input text-center text-3xl tracking-[.4em]" inputMode="numeric" maxLength={6} placeholder="000000" value={manual} onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))} />
      <button className="btn-primary" disabled={busy || manual.length !== 6} onClick={() => onCode(manual)}>Verify code</button>
    </div>
  );
}
