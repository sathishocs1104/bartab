import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Vibration } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { io } from 'socket.io-client';
import { configureApi, DEFAULT_API_ORIGIN, getApiOrigin, staffApi } from '../lib/api';

const AUTH_KEY = 'bt_staff_auth';
const ORIGIN_KEY = 'bt_api_origin';

const StaffContext = createContext(null);

export function StaffProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [staff, setStaff] = useState(null);
  const [token, setToken] = useState(null);
  const [apiOrigin, setApiOriginState] = useState(DEFAULT_API_ORIGIN);
  const [online, setOnline] = useState(false);
  const [socket, setSocket] = useState(null);
  const [billAlerts, setBillAlerts] = useState([]);
  const billAlertsRef = useRef([]);
  billAlertsRef.current = billAlerts;

  const logout = useCallback(async () => {
    configureApi({ token: null });
    setToken(null);
    setStaff(null);
    setBillAlerts([]);
    await SecureStore.deleteItemAsync(AUTH_KEY).catch(() => {});
  }, []);

  useEffect(() => {
    configureApi({ onUnauthorized: logout });
  }, [logout]);

  useEffect(() => {
    (async () => {
      try {
        const [savedOrigin, savedAuth] = await Promise.all([
          AsyncStorage.getItem(ORIGIN_KEY),
          SecureStore.getItemAsync(AUTH_KEY),
        ]);
        const resolvedOrigin = (savedOrigin || DEFAULT_API_ORIGIN).trim().replace(/\/+$/, '');
        setApiOriginState(resolvedOrigin);
        configureApi({ origin: resolvedOrigin });

        if (savedAuth) {
          const parsed = JSON.parse(savedAuth);
          if (parsed?.token && parsed?.staff) {
            configureApi({ token: parsed.token });
            setToken(parsed.token);
            setStaff(parsed.staff);
          }
        }
      } catch {
        // Ignore corrupted stored auth
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const login = useCallback(async ({ token: nextToken, staff: nextStaff }) => {
    configureApi({ token: nextToken });
    setToken(nextToken);
    setStaff(nextStaff);
    await SecureStore.setItemAsync(AUTH_KEY, JSON.stringify({ token: nextToken, staff: nextStaff })).catch(() => {});
  }, []);

  const updateApiOrigin = useCallback(async (nextOrigin) => {
    const clean = (nextOrigin || DEFAULT_API_ORIGIN).trim().replace(/\/+$/, '');
    setApiOriginState(clean);
    configureApi({ origin: clean });
    await AsyncStorage.setItem(ORIGIN_KEY, clean).catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) {
      setSocket(null);
      setOnline(false);
      return undefined;
    }

    const s = io(getApiOrigin(), {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });

    s.on('connect', () => setOnline(true));
    s.on('disconnect', () => setOnline(false));
    s.on('connect_error', (err) => {
      setOnline(false);
      if (err?.message === 'unauthorized') {
        logout();
      }
    });
    s.on('staff:revoked', () => {
      logout();
    });
    s.on('bill:requested', (ev) => {
      setBillAlerts((prev) => [...prev.filter((x) => x.sessionId !== ev.sessionId), ev]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      Vibration.vibrate([0, 280, 120, 280]);
    });

    setSocket(s);

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !s.connected) {
        s.connect();
      }
    });

    return () => {
      sub.remove();
      s.disconnect();
      setSocket(null);
      setOnline(false);
    };
  }, [token, apiOrigin, logout]);

  const dismissBillAlert = useCallback((sessionId, bookingId) => {
    setBillAlerts((prev) =>
      prev.filter((x) => (!sessionId || x.sessionId !== sessionId) && (!bookingId || x.bookingId !== bookingId))
    );
  }, []);

  const reconcileBillAlerts = useCallback((tables = []) => {
    if (!billAlertsRef.current.length || !Array.isArray(tables)) return;
    const activeBillingIds = new Set();
    for (const t of tables) {
      for (const b of t?.bookings || []) {
        if (b?.session?.status === 'BILLING' && b.session.id) {
          activeBillingIds.add(b.session.id);
        }
      }
    }
    setBillAlerts((prev) => {
      const next = prev.filter((x) => activeBillingIds.has(x.sessionId));
      return next.length === prev.length ? prev : next;
    });
  }, []);

  const syncBillAlerts = useCallback(async () => {
    if (!billAlertsRef.current.length) return;
    try {
      const r = await staffApi.get('/staff/tables');
      reconcileBillAlerts(r?.tables || []);
    } catch {
      // Ignore transient network errors; socket reconnect or focus reload will reconcile
    }
  }, [reconcileBillAlerts]);

  useEffect(() => {
    if (!socket) return undefined;
    const onTablesUpdate = () => {
      syncBillAlerts();
    };
    socket.on('tables:update', onTablesUpdate);
    socket.on('connect', onTablesUpdate);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncBillAlerts();
    });
    return () => {
      sub.remove();
      socket.off('tables:update', onTablesUpdate);
      socket.off('connect', onTablesUpdate);
    };
  }, [socket, syncBillAlerts]);

  useEffect(() => {
    if (!token || !billAlerts.length) return undefined;
    const id = setInterval(() => {
      syncBillAlerts();
    }, 15000);
    return () => clearInterval(id);
  }, [token, billAlerts.length, syncBillAlerts]);

  return (
    <StaffContext.Provider
      value={{
        ready,
        staff,
        token,
        apiOrigin,
        setApiOrigin: updateApiOrigin,
        online,
        socket,
        billAlerts,
        dismissBillAlert,
        reconcileBillAlerts,
        login,
        logout,
      }}
    >
      {children}
    </StaffContext.Provider>
  );
}

export function useStaff() {
  const ctx = useContext(StaffContext);
  if (!ctx) throw new Error('useStaff must be used inside StaffProvider');
  return ctx;
}

/**
 * Run `loader` on mount, whenever `event` fires over Socket.IO, and when socket reconnects.
 */
export function useLive(event, loader) {
  const { socket } = useStaff();
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    loaderRef.current?.();
  }, [loader]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loaderRef.current?.();
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!socket || !event) return undefined;
    const handler = () => loaderRef.current?.();
    socket.on(event, handler);
    socket.on('connect', handler);
    return () => {
      socket.off(event, handler);
      socket.off('connect', handler);
    };
  }, [socket, event]);
}
