import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { connectCustomer } from '../lib/socket.js';

const Ctx = createContext(null);
export const useTab = () => useContext(Ctx);

// Owns the live tab. The server pushes the FULL tab on every change; we just replace state.
export function CustomerProvider({ children }) {
  const [tab, setTab] = useState(undefined); // undefined = loading, null = no active tab
  const [online, setOnline] = useState(true);
  const seen = useRef(null);
  const pendingN = useRef(0);
  const apply = useCallback((t) => {
    if (t?.items) {
      const ids = new Set(t.items.map((i) => i.id));
      if (seen.current && [...ids].some((id) => !seen.current.has(id))) navigator.vibrate?.([140, 70, 140]);
      seen.current = ids;
    } else seen.current = null;
    const waiting = t?.pendingMembers?.length || 0; // owner: someone asks to join -> buzz
    if (waiting > pendingN.current) navigator.vibrate?.([200, 100, 200, 100, 200]);
    pendingN.current = waiting;
    setTab(t);
  }, []);

  const refresh = useCallback(() => api.get('/session/current').then((r) => { setOnline(true); apply(r.tab); }).catch((e) => { if (e.status === 401) apply(null); else setOnline(false); }), [apply]);

  useEffect(() => {
    refresh();
    const s = connectCustomer();
    s.on('tab:update', apply);
    s.on('connect', () => { setOnline(true); refresh(); }); // re-sync on every (re)connect
    s.on('disconnect', () => setOnline(false));
    const poll = setInterval(refresh, 30000); // safety net
    return () => { clearInterval(poll); s.disconnect(); };
  }, [apply, refresh]);

  return <Ctx.Provider value={{ tab, online, refresh }}>{children}</Ctx.Provider>;
}
