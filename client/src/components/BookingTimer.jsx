import { useEffect, useState } from 'react';
import { elapsedBooking } from '../lib/format.js';

export default function BookingTimer({ startedAt }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const interval = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', tick); };
  }, [startedAt]);
  const elapsed = elapsedBooking(startedAt, now);
  if (!elapsed) return null;
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent/10 px-2.5 py-1 text-xs font-bold tabular-nums text-accent"
    title={`Seated at ${new Date(startedAt).toLocaleString()}`}>
    <span aria-hidden="true">◷</span> Live · {elapsed}
  </span>;
}
