import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { staffSession } from '../lib/api.js';
import { connectStaff } from '../lib/socket.js';

const Ctx = createContext(null);
export const useStaff = () => useContext(Ctx);

export function StaffProvider({ children }) {
  const nav = useNavigate();
  const [session, setSession] = useState(() => staffSession.get());
  const [socket, setSocket] = useState(null);
  const [online, setOnline] = useState(false);

  const logout = useCallback(() => { staffSession.clear(); setSession(null); nav('/staff/login', { replace: true }); }, [nav]);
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
    s.on('disconnect', () => setOnline(false));
    s.on('connect_error', () => setOnline(false));
    setSocket(s);
    return () => { s.disconnect(); setSocket(null); setOnline(false); };
  }, [session?.token]);

  return <Ctx.Provider value={{ staff: session?.staff, token: session?.token, socket, online, login, logout }}>{children}</Ctx.Provider>;
}

export function RequireStaff({ role, children }) {
  const { staff } = useStaff();
  if (!staff) return <Navigate to="/staff/login" replace />;
  if (role && staff.role !== role) return <Navigate to={staff.role === 'MANAGER' ? '/admin/disputes' : '/staff'} replace />;
  return children;
}

// Re-run `fn` on a socket event (and once on mount).
export function useLive(event, fn) {
  const { socket } = useStaff();
  useEffect(() => {
    fn();
    if (!socket) return;
    socket.on(event, fn);
    socket.on('connect', fn);
    return () => { socket.off(event, fn); socket.off('connect', fn); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, event]);
}
