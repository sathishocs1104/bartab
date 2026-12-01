import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { staffSession } from '../lib/api.js';
import { connectStaff } from '../lib/socket.js';

const Ctx = createContext(null);
export const useStaff = () => useContext(Ctx);

export function StaffProvider({ children }) {
  const nav = useNavigate();
  // BrowserRouter navigation changes identity across routes; keep logout stable
  // so navigating between staff pages does not reconnect the authenticated socket.
  const navRef = useRef(nav);
  navRef.current = nav;
  const [session, setSession] = useState(() => staffSession.get());
  const [socket, setSocket] = useState(null);
  const [online, setOnline] = useState(false);

  const logout = useCallback(() => { staffSession.clear(); setSession(null); navRef.current('/staff/login', { replace: true }); }, []);
  const login = useCallback((s) => { staffSession.set(s); setSession(s); }, []);

  useEffect(() => {
    const h = () => { setSession(null); };
    window.addEventListener('bt-staff-logout', h);
    return () => window.removeEventListener('bt-staff-logout', h);
  }, []);

  useEffect(() => {
    if (!session?.token) return;
    const s = connectStaff(session.token);
    s.on('connect', () => setOnline(true));
    s.on('staff:revoked', logout);
    s.on('disconnect', () => setOnline(false));
    s.on('connect_error', () => setOnline(false));
    setSocket(s);
    return () => { s.disconnect(); setSocket(null); setOnline(false); };
  }, [session?.token, logout]);

  return <Ctx.Provider value={{ staff: session?.staff, token: session?.token, socket, online, login, logout }}>{children}</Ctx.Provider>;
}

export function RequireStaff({ role, children }) {
  const { staff } = useStaff();
  if (!staff) return <Navigate to="/staff/login" replace />;
  if (role && staff.role !== role) return <Navigate to={staff.role === 'MANAGER' ? '/admin/dashboard' : '/staff'} replace />;
  return children;
}

// Re-run `fn` on a socket event (and once on mount).
export function useLive(event, fn) {
  const { socket } = useStaff();
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    const refresh = () => latest.current();
    refresh();
    if (!socket) return;
    socket.on(event, refresh);
    socket.on('connect', refresh);
    return () => { socket.off(event, refresh); socket.off('connect', refresh); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, event]);
}
