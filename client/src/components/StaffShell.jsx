import { useSite } from './SiteContext.jsx';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ThemeToggle, ThemeIconToggle } from './ThemeContext.jsx';
import UnwindMark from './UnwindMark.jsx';
import ChangePin from './ChangePin.jsx';
import { useStaff } from './StaffContext.jsx';
import { staffApi } from '../lib/api.js';
import { Aurora, OfflineBanner, Sheet } from './ui.jsx';

const ChairSvg = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={`${className} fill-current`} aria-hidden="true">
    <path d="M7 11V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v6h1a1 1 0 0 1 1 1v3h-2v5h-2v-5H9v5H7v-5H5v-3a1 1 0 0 1 1-1h1zm2-6v6h6V5H9z" />
  </svg>
);

const LogoutSvg = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={`${className} fill-none stroke-current`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

const NAV = {
  WAITER: [{ to: '/staff', icon: <ChairSvg className="h-5 w-5 xl:h-6 xl:w-6" />, label: 'Tables' }],
  MANAGER: [
    { to: '/admin/dashboard', icon: '📊', label: 'Dashboard' },
    { to: '/admin/predictions', icon: '📈', label: 'Insights' },
    { to: '/admin/waiters', icon: '🧑‍🍳', label: 'Waiters' },
    { to: '/admin/tables', icon: '🪑', label: 'Tables' },
    { to: '/admin/menu', icon: '🥘', label: 'Menu' },
    { to: '/admin/offers', icon: '🏷️', label: 'Offers' },
    { to: '/admin/sessions', icon: '🧾', label: 'Sales' },
    { to: '/admin/billing', icon: '⚙️', label: 'Settings' },
    { to: '/admin/payment-info', icon: '💳', label: 'Subscription' },
  ],
};

// App-like shell: bottom tab bar on phones/tablets, glass sidebar on desktop.
export default function StaffShell() {
  const site = useSite();
  const { staff, online, logout, socket } = useStaff();
  const nav = useNavigate();
  const tableHome = useLocation().pathname === '/staff';
  const [billAlerts, setBillAlerts] = useState([]);
  const [billingAlert, setBillingAlert] = useState(null);
  const [alertDismissed, setAlertDismissed] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    staffApi.get('/staff/billing-alert').then(setBillingAlert).catch(() => {});
  }, [pathname]);

  // A customer asked for the bill -> vibration + a banner that stays until handled.
  useEffect(() => {
    if (!socket) return undefined;
    const onBill = (ev) => {
      setBillAlerts((a) => [...a.filter((x) => x.sessionId !== ev.sessionId), ev]);
      navigator.vibrate?.([300, 120, 300]); // visual banner + vibration, no sound
    };
    socket.on('bill:requested', onBill);
    return () => { socket.off('bill:requested', onBill); };
  }, [socket]);
  const openAlert = (ev) => { setBillAlerts((a) => a.filter((x) => x.sessionId !== ev.sessionId)); nav(staff.role === 'MANAGER' ? '/admin/sessions' : `/staff/booking/${ev.bookingId}`, { state: { collectPaymentSessionId: ev.sessionId } }); };
  const [pinOpen, setPinOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const mobileMain = new Set(['/admin/dashboard', '/admin/tables', '/admin/menu', '/admin/sessions']);
  const items = NAV[staff.role];
  const link = ({ isActive }) =>
    `flex min-w-0 flex-1 xl:flex-none flex-col xl:flex-row items-center justify-center xl:justify-start gap-1 xl:gap-3 rounded-[26px] xl:rounded-2xl px-2 py-2.5 xl:px-4 xl:py-3 text-xs xl:text-base font-bold transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
      isActive
        ? 'bg-[#f3efff] dark:bg-violet-500/15 text-[#6d28d9] dark:text-accent border-[1.5px] border-[#7c3aed] shadow-sm'
        : 'text-[#64748b] dark:text-content/75 hover:bg-tint/10 hover:text-content border border-transparent'
    }`;

  return (
    <div className={`staff-shell min-h-screen xl:grid xl:grid-cols-[250px_minmax(0,1fr)] ${tableHome ? 'table-dashboard-shell' : ''}`}>
      <Aurora />
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div className="space-y-3">
          <ThemeToggle />
          {items.filter((n) => !mobileMain.has(n.to)).map((n) => <NavLink key={n.to} to={n.to} onClick={() => setMoreOpen(false)} className="btn-ghost">{n.icon} {n.label}</NavLink>)}
          <button className="btn-ghost" onClick={() => { setMoreOpen(false); setPinOpen(true); }}>🔑 Change {site.passwordLogin && staff.role === 'MANAGER' ? 'password' : 'PIN'}</button>
          <button className="btn-danger" onClick={() => { setMoreOpen(false); logout(); }}>🚪 Logout</button>
        </div>
      </Sheet>
      <ChangePin open={pinOpen} onClose={() => setPinOpen(false)} />
      <aside className="staff-bottom-nav fixed inset-x-3 bottom-[max(.75rem,var(--safe-b))] z-40 flex gap-2 rounded-[32px] border border-white/80 dark:border-line/10 bg-white/95 dark:bg-ink/95 p-1.5 shadow-[0_10px_30px_rgba(20,20,50,0.10)] backdrop-blur-xl xl:static xl:m-4 xl:flex-col xl:gap-1 xl:overflow-y-auto xl:rounded-4xl xl:p-4 xl:h-[calc(100vh-2rem)] xl:sticky xl:top-4">
        <div className="hidden xl:flex items-center gap-2.5 px-2 pb-6">
          <UnwindMark />
          <span className="h-6 w-px shrink-0 bg-line/15" aria-hidden="true" />
          <span className="min-w-0 truncate font-display text-lg font-extrabold tracking-tight">{site.name}</span>
        </div>
        {items.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={(state) => `${link(state)} ${staff.role === 'MANAGER' && !mobileMain.has(n.to) ? 'hidden xl:flex' : ''}`}>
            <span className="text-xl xl:text-2xl">{n.icon}</span><span className="max-w-full truncate"><span className="xl:hidden">{n.label === 'Dashboard' ? 'Home' : n.label}</span><span className="hidden xl:inline">{n.label}</span></span>
          </NavLink>
        ))}
        {staff.role === 'MANAGER' && <button onClick={() => setMoreOpen(true)} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-2 text-[11px] font-semibold text-content/75 xl:hidden"><span className="text-xl">☰</span><span>More</span></button>}
        <div className="mt-auto hidden xl:block"><ThemeToggle /></div>
        <button onClick={() => setPinOpen(true)} className="hidden xl:flex items-center gap-3 rounded-2xl px-4 py-3 text-base font-semibold text-content/75 hover:text-content"><span className="text-2xl">🔑</span>Change {site.passwordLogin && staff.role === 'MANAGER' ? 'password' : 'PIN'}</button>
        <button
          onClick={logout}
          className={`${staff.role === 'MANAGER' ? 'hidden xl:flex' : 'flex'} min-w-0 flex-1 xl:flex-none flex-col xl:flex-row items-center justify-center xl:justify-start gap-1 xl:gap-3 rounded-[26px] xl:rounded-2xl border border-slate-200/70 dark:border-line/15 xl:border-rose-500/25 bg-[#f8f7fc] dark:bg-tint/[0.05] xl:bg-rose-500/10 px-2 py-2.5 xl:px-4 xl:py-3 text-xs xl:text-base font-bold text-[#64748b] dark:text-content/75 xl:text-rose-600 dark:xl:text-rose-300 transition-all duration-200 hover:bg-tint/10 xl:hover:bg-rose-500/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500`}
        >
          <LogoutSvg className="h-5 w-5 xl:h-6 xl:w-6" /><span className="max-w-full truncate">Logout</span>
        </button>
      </aside>

      <div className="min-w-0 pb-[calc(var(--safe-b)+8rem)] xl:pb-8">
        <div className="fixed inset-x-0 top-0 z-[90] mx-auto flex max-w-xl flex-col gap-2 px-3 pt-safe">
          {billAlerts.map((ev) => (
            <div key={ev.sessionId} className="glass-strong flex items-center gap-3 rounded-3xl border border-amber-glow/70 p-3 animate-rise animate-pulseGlow" role="alert">
              <div className="text-3xl">🧾</div>
              <div className="min-w-0 flex-1">
                <div className="font-extrabold leading-tight">{ev.table}{ev.seats.length ? ` · Seat ${ev.seats.join(', ')}` : ''} wants the bill</div>
                {ev.customerName && <div className="truncate text-sm text-content/80">{ev.customerName}</div>}
              </div>
              <button className="btn-green !min-h-[48px] !w-auto !px-4 !text-base" onClick={() => openAlert(ev)}>Open</button>
              <button aria-label="Dismiss" className="grid h-12 w-10 place-items-center text-xl text-content/80" onClick={() => setBillAlerts((a) => a.filter((x) => x.sessionId !== ev.sessionId))}>✕</button>
            </div>
          ))}
        </div>
        <OfflineBanner show={!online} text="Offline — reconnecting. Adding items is disabled." />
        <header className="sticky top-0 z-30 border-b border-line/10 bg-white/90 pt-safe shadow-[0_2px_10px_rgba(20,20,50,0.05)] backdrop-blur-xl dark:bg-ink/90 xl:hidden">
          <div className="staff-mobile-header mx-auto flex max-w-6xl items-center justify-between pr-4">
            <div className="flex shrink-0 items-center gap-2.5 rounded-br-[28px] bg-white/95 dark:bg-ink/90 px-5 py-2.5 shadow-[0_4px_18px_rgba(20,20,50,0.06)]">
              <UnwindMark />
              <span className="font-display text-lg font-extrabold tracking-tight">{site.name}</span>
            </div>
            <div className="flex min-w-0 items-center gap-2.5 py-2">
              <ThemeIconToggle />
              <span className="h-7 w-px bg-line/15" aria-hidden="true" />
              <button onClick={() => setPinOpen(true)} aria-label="Account: change PIN" className="flex min-w-0 items-center gap-2.5 rounded-full py-0.5 pl-1 active:scale-95">
                <div className="min-w-0 text-right leading-tight">
                  <div className="max-w-[30vw] truncate text-sm font-bold">{staff.name}</div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-content/60">{staff.role.toLowerCase()}</div>
                </div>
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-sm font-bold text-white shadow-md shadow-violet-500/25">{staff.name[0]?.toUpperCase()}</div>
              </button>
            </div>
          </div>
        </header>
        {!tableHome && <div className="mx-auto hidden max-w-6xl items-center justify-end gap-3 px-6 pt-4 xl:flex">
          <div className="flex items-center gap-2.5 rounded-full border border-white/80 bg-white/90 py-1.5 pl-2 pr-3.5 shadow-[0_4px_14px_rgba(20,20,50,0.06)] dark:border-line/15 dark:bg-ink/90">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-xs font-bold text-white shadow-sm shadow-violet-500/25">
              {staff.name[0]?.toUpperCase()}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="max-w-[160px] truncate text-sm font-bold text-content">{staff.name}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-content/60">{staff.role.toLowerCase()}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label="Logout"
            title="Logout"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-rose-200 bg-white text-rose-600 shadow-[0_6px_18px_rgba(244,63,94,0.16)] transition hover:scale-105 hover:border-rose-500 hover:bg-rose-500 hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-rose-500/35 dark:bg-ink/90 dark:text-rose-400 dark:hover:border-rose-500 dark:hover:bg-rose-500 dark:hover:text-white"
          >
            <LogoutSvg className="h-5 w-5" />
          </button>
        </div>}
        <div className="staff-page mx-auto max-w-6xl px-4 pt-5 xl:px-6 xl:pt-2">
          {billingAlert?.showAlert && !alertDismissed && (
            <div
              role="alert"
              className={`relative mb-5 flex flex-col gap-3 overflow-hidden rounded-2xl border px-4 py-3.5 text-white shadow-lg sm:flex-row sm:items-center sm:justify-between ${
                billingAlert.status === 'OVERDUE'
                  ? 'border-rose-400/50 bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 shadow-rose-600/25'
                  : 'border-amber-300/50 bg-gradient-to-r from-amber-500 via-orange-500 to-orange-600 shadow-orange-500/25'
              }`}
            >
              <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-72 rounded-full bg-white/10" aria-hidden="true" />
              <div className="relative flex min-w-0 flex-1 items-start gap-3 pr-9 sm:items-center sm:gap-3.5 sm:pr-0">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/20 backdrop-blur-sm sm:h-11 sm:w-11" aria-hidden="true">
                  <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2.5a1.5 1.5 0 0 1 1.3.75l8.5 14.75A1.5 1.5 0 0 1 20.5 20.25H3.5a1.5 1.5 0 0 1-1.3-2.25l8.5-14.75A1.5 1.5 0 0 1 12 2.5Zm0 6a1 1 0 0 0-1 1v4a1 1 0 1 0 2 0v-4a1 1 0 0 0-1-1Zm0 8.5a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3Z" />
                  </svg>
                </span>
                <span className="hidden h-8 w-px shrink-0 bg-white/25 sm:block" aria-hidden="true" />
                <div className="min-w-0 flex-1 space-y-1 sm:space-y-0.5">
                  {staff.role === 'MANAGER' ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <strong className="text-base font-extrabold tracking-tight">
                          {billingAlert.status === 'OVERDUE' ? 'Payment Overdue' : 'Payment Due'}
                        </strong>
                        <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-extrabold sm:text-xs ${
                          billingAlert.status === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-900'
                            : 'bg-amber-100 text-amber-950'
                        }`}>
                          {billingAlert.status === 'OVERDUE'
                            ? 'Action Required'
                            : `${billingAlert.graceDaysLeft}d left (7-day grace period)`}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-white/95 sm:text-sm">
                        Please pay via Bank Transfer or UPI to keep your bar active.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <strong className="text-base font-extrabold tracking-tight">Payment Reminder</strong>
                        {billingAlert.status === 'GRACE_PERIOD' && (
                          <span className="whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-950 sm:text-xs">
                            {billingAlert.graceDaysLeft}d left in grace period
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-white/95 sm:text-sm">
                        SmartSip subscription payment is due. Please inform your Manager.
                      </p>
                    </>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                {staff.role === 'MANAGER' && (
                  <NavLink
                    to="/admin/payment-info"
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-extrabold shadow-sm transition hover:scale-[1.02] sm:w-auto ${
                      billingAlert.status === 'OVERDUE' ? 'text-rose-700 hover:bg-rose-50' : 'text-violet-700 hover:bg-violet-50'
                    }`}
                  >
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="8" y1="13" x2="16" y2="13" />
                      <line x1="8" y1="17" x2="13" y2="17" />
                    </svg>
                    <span>View Billing →</span>
                  </NavLink>
                )}
                <button
                  type="button"
                  aria-label="Dismiss alert"
                  onClick={() => setAlertDismissed(true)}
                  className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/20 text-xs font-bold text-white transition hover:bg-white/30 sm:static"
                >
                  ✕
                </button>
              </div>
            </div>
          )}
          <Outlet />
        </div>
      </div>
    </div>
  );
}
