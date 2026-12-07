import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ThemeToggle, ThemeIconToggle } from './ThemeContext.jsx';
import ChangePin from './ChangePin.jsx';
import { useStaff } from './StaffContext.jsx';
import { Aurora, OfflineBanner, Sheet } from './ui.jsx';

const NAV = {
  WAITER: [{ to: '/staff', end: true, icon: '🪑', label: 'Tables' }],
  MANAGER: [
    { to: '/admin/dashboard', icon: '📊', label: 'Dashboard' },
    { to: '/admin/waiters', icon: '🧑‍🍳', label: 'Waiters' },
    { to: '/admin/tables', icon: '🪑', label: 'Tables' },
    { to: '/admin/menu', icon: '🥘', label: 'Menu' },
    { to: '/admin/offers', icon: '🏷️', label: 'Offers' },
    { to: '/admin/sessions', icon: '🧾', label: 'Sessions' },
    { to: '/admin/billing', icon: '⚙️', label: 'Settings' },
    { to: '/admin/audit', icon: '🔍', label: 'Audit' },
  ],
};

const Brand = ({ small }) => (
  <div className={`grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 ${small ? 'h-9 w-9 text-lg' : 'h-11 w-11 text-2xl'}`}>🍸</div>
);

// App-like shell: bottom tab bar on phones/tablets, glass sidebar on desktop.
export default function StaffShell() {
  const { staff, online, logout, socket } = useStaff();
  const nav = useNavigate();
  const [billAlerts, setBillAlerts] = useState([]);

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
  const openAlert = (ev) => { setBillAlerts((a) => a.filter((x) => x.sessionId !== ev.sessionId)); nav(staff.role === 'MANAGER' ? '/admin/sessions' : `/staff/booking/${ev.bookingId}`); };
  const [pinOpen, setPinOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const mobileMain = new Set(['/admin/dashboard', '/admin/tables', '/admin/menu', '/admin/sessions']);
  const items = NAV[staff.role];
  const link = ({ isActive }) =>
    `flex min-w-0 flex-1 xl:flex-none flex-col xl:flex-row items-center justify-center xl:justify-start gap-1 xl:gap-3 rounded-2xl px-2 py-2 xl:px-4 xl:py-3 text-xs xl:text-base font-bold transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
      isActive
        ? 'bg-accent/10 text-accent border border-accent/35 shadow-sm'
        : 'text-content/80 hover:bg-tint/10 hover:text-content border border-transparent'
    }`;

  return (
    <div className="staff-shell min-h-screen xl:grid xl:grid-cols-[250px_1fr]">
      <Aurora />
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div className="space-y-3">
          <ThemeToggle />
          {items.filter((n) => !mobileMain.has(n.to)).map((n) => <NavLink key={n.to} to={n.to} onClick={() => setMoreOpen(false)} className="btn-ghost">{n.icon} {n.label}</NavLink>)}
          <button className="btn-ghost" onClick={() => { setMoreOpen(false); setPinOpen(true); }}>🔑 Change PIN</button>
          <button className="btn-danger" onClick={() => { setMoreOpen(false); logout(); }}>🚪 Logout</button>
        </div>
      </Sheet>
      <ChangePin open={pinOpen} onClose={() => setPinOpen(false)} />
      <aside className="staff-bottom-nav glass-strong fixed inset-x-3 bottom-[max(.75rem,var(--safe-b))] z-40 flex gap-2 rounded-3xl p-2 xl:static xl:m-4 xl:flex-col xl:gap-1 xl:rounded-4xl xl:p-4 xl:h-[calc(100vh-2rem)] xl:sticky xl:top-4">
        <div className="hidden xl:flex items-center gap-3 px-2 pb-6">
          <Brand />
          <div className="min-w-0">
            <div className="truncate font-semibold leading-tight">{staff.name}</div>
            <div className="text-xs uppercase tracking-wider text-content/70">{staff.role.toLowerCase()}</div>
          </div>
        </div>
        {items.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={(state) => `${link(state)} ${staff.role === 'MANAGER' && !mobileMain.has(n.to) ? 'hidden xl:flex' : ''}`}>
            <span className="text-xl xl:text-2xl">{n.icon}</span><span className="max-w-full truncate"><span className="xl:hidden">{n.label === 'Dashboard' ? 'Home' : n.label}</span><span className="hidden xl:inline">{n.label}</span></span>
          </NavLink>
        ))}
        {staff.role === 'MANAGER' && <button onClick={() => setMoreOpen(true)} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-2 text-[11px] font-semibold text-content/75 xl:hidden"><span className="text-xl">☰</span><span>More</span></button>}
        <div className="mt-auto hidden xl:block"><ThemeToggle /></div>
        <button onClick={() => setPinOpen(true)} className="hidden xl:flex items-center gap-3 rounded-2xl px-4 py-3 text-base font-semibold text-content/75 hover:text-content"><span className="text-2xl">🔑</span>Change PIN</button>
        <button
          onClick={logout}
          className={`${staff.role === 'MANAGER' ? 'hidden xl:flex' : 'flex'} min-w-0 flex-1 xl:flex-none flex-col xl:flex-row items-center justify-center xl:justify-start gap-1 xl:gap-3 rounded-2xl border border-rose-500/25 bg-rose-500/10 px-2 py-2 xl:px-4 xl:py-3 text-xs xl:text-base font-bold text-rose-600 dark:text-rose-300 transition-all duration-200 hover:bg-rose-500/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500`}
        >
          <span className="text-xl xl:text-2xl">🚪</span><span className="max-w-full truncate">Logout</span>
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
        <header className="sticky top-0 z-30 border-b border-line/10 bg-ink/80 backdrop-blur-xl pt-safe xl:hidden">
          <div className="staff-mobile-header mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
            <div className="flex shrink-0 items-center gap-2.5">
              <Brand small />
              <span className="font-display text-lg font-bold tracking-tight">Unwind</span>
            </div>
            <div className="flex min-w-0 items-center gap-2"><ThemeIconToggle /><button onClick={() => setPinOpen(true)} aria-label="Account: change PIN" className="flex min-w-0 items-center gap-2 rounded-full py-1 pl-2 active:scale-95">
              <div className="min-w-0 text-right leading-tight">
                <div className="max-w-[35vw] truncate text-sm font-semibold">{staff.name}</div>
                <div className="text-[11px] uppercase tracking-wider text-content/70">{staff.role.toLowerCase()}</div>
              </div>
              <div className="hidden h-9 w-9 shrink-0 place-items-center rounded-full sm:grid bg-gradient-to-br from-violet-500 to-cyan-400 text-sm font-bold">{staff.name[0]?.toUpperCase()}</div>
            </button></div>
          </div>
        </header>
        <div className="staff-page mx-auto max-w-6xl px-4 pt-5 xl:px-6 xl:pt-8">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
