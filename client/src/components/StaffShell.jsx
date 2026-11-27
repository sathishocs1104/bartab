import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import ChangePin from './ChangePin.jsx';
import { useStaff } from './StaffContext.jsx';
import { Aurora, OfflineBanner } from './ui.jsx';

const NAV = {
  WAITER: [{ to: '/staff', end: true, icon: '🪑', label: 'Tables' }],
  MANAGER: [
    { to: '/admin/disputes', icon: '⚖️', label: 'Disputes' },
    { to: '/admin/tables', icon: '🪑', label: 'Tables' },
    { to: '/admin/menu', icon: '🍽️', label: 'Menu' },
    { to: '/admin/sessions', icon: '🧾', label: 'Sessions' },
    { to: '/admin/audit', icon: '🔍', label: 'Audit' },
  ],
};

const Brand = ({ small }) => (
  <div className={`grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 ${small ? 'h-9 w-9 text-lg' : 'h-11 w-11 text-2xl'}`}>🍸</div>
);

// App-like shell: bottom tab bar on phones/tablets, glass sidebar on desktop.
export default function StaffShell() {
  const { staff, online, logout } = useStaff();
  const [pinOpen, setPinOpen] = useState(false);
  const items = NAV[staff.role];
  const link = ({ isActive }) =>
    `flex min-w-0 flex-1 lg:flex-none flex-col lg:flex-row items-center justify-center lg:justify-start gap-0.5 lg:gap-3 rounded-2xl px-1 py-2 lg:px-4 lg:py-3 text-[11px] lg:text-base font-semibold transition ${isActive ? 'bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.12)]' : 'text-white/75 hover:text-white'}`;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      <Aurora />
      <ChangePin open={pinOpen} onClose={() => setPinOpen(false)} />
      <aside className="glass-strong fixed inset-x-2 bottom-3 z-40 flex gap-0.5 rounded-3xl p-1.5 lg:static lg:m-4 lg:flex-col lg:gap-1 lg:rounded-4xl lg:p-4 lg:h-[calc(100vh-2rem)] lg:sticky lg:top-4" style={{ paddingBottom: 'calc(var(--safe-b) * .5 + .375rem)' }}>
        <div className="hidden lg:flex items-center gap-3 px-2 pb-6">
          <Brand />
          <div className="min-w-0">
            <div className="truncate font-semibold leading-tight">{staff.name}</div>
            <div className="text-xs uppercase tracking-wider text-white/70">{staff.role.toLowerCase()}</div>
          </div>
        </div>
        {items.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={link}>
            <span className="text-xl lg:text-2xl">{n.icon}</span><span className="max-w-full truncate">{n.label}</span>
          </NavLink>
        ))}
        <button onClick={() => setPinOpen(true)} className="hidden lg:flex lg:mt-auto items-center gap-3 rounded-2xl px-4 py-3 text-base font-semibold text-white/75 hover:text-white"><span className="text-2xl">🔑</span>Change PIN</button>
        <button onClick={logout} className="flex min-w-0 flex-1 lg:flex-none flex-col lg:flex-row items-center justify-center lg:justify-start gap-0.5 lg:gap-3 rounded-2xl px-1 py-2 lg:px-4 lg:py-3 text-[11px] lg:text-base font-semibold text-white/75 hover:text-rose-glow">
          <span className="text-xl lg:text-2xl">🚪</span><span className="max-w-full truncate">Logout</span>
        </button>
      </aside>

      <div className="min-w-0 pb-32 lg:pb-8">
        <OfflineBanner show={!online} text="Offline — reconnecting. Adding items is disabled." />
        <header className="sticky top-0 z-30 border-b border-white/10 bg-ink/80 backdrop-blur-xl pt-safe lg:hidden">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
            <div className="flex items-center gap-2.5">
              <Brand small />
              <span className="font-display text-lg font-bold tracking-tight">Easy Bar</span>
            </div>
            <button onClick={() => setPinOpen(true)} aria-label="Account: change PIN" className="flex items-center gap-2.5 rounded-full py-1 pl-2 active:scale-95">
              <div className="text-right leading-tight">
                <div className="text-sm font-semibold">{staff.name}</div>
                <div className="text-[11px] uppercase tracking-wider text-white/70">{staff.role.toLowerCase()}</div>
              </div>
              <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 text-sm font-bold">{staff.name[0]?.toUpperCase()}</div>
            </button>
          </div>
        </header>
        <div className="mx-auto max-w-6xl px-4 pt-5 lg:px-6 lg:pt-8">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
