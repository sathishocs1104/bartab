import { useSite } from './SiteContext.jsx';
export default function UnwindMark({ className = '' }) {
  const site = useSite();
  if (site.logo) {
    return (
      <span className={`unwind-mark unwind-mark--logo ${className}`}>
        <img src={site.logo} alt="" />
      </span>
    );
  }
  return <span className={`unwind-mark ${className}`} aria-hidden="true">
    <svg viewBox="0 0 64 64" fill="none">
      <path d="M12 17h40L32 38 12 17Z" stroke="white" strokeWidth="3" strokeLinejoin="round" />
      <path d="M19 23h26L32 36 19 23Z" fill="#ddd6fe" />
      <path d="M32 38v16m-10 3c0-4 20-4 20 0H22Z" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m35 27 15-17" stroke="#fcd34d" strokeWidth="3" strokeLinecap="round" />
      <circle cx="35" cy="27" r="5" fill="#84cc16" /><circle cx="35" cy="27" r="2" fill="#f97316" />
      <path d="M15 13c8-2 26-2 34 0" stroke="white" strokeOpacity=".6" strokeWidth="2" strokeLinecap="round" />
    </svg>
  </span>;
}
