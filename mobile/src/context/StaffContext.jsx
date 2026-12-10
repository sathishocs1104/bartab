import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Vibration } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { io } from 'socket.io-client';
import { configureApi, DEFAULT_API_ORIGIN, getApiOrigin, parseBarSetupLink, resolveBarInput, staffApi } from '../lib/api';

const AUTH_KEY = 'bt_staff_auth';
const ORIGIN_KEY = 'bt_api_origin';
const LEGACY_RECENT_BARS_KEY = 'bt_recent_bars';
const DEFAULT_SITE = { name: 'Bar Easy', logo: '', platform: false, passwordLogin: false };

const StaffContext = createContext(null);

export function StaffProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [staff, setStaff] = useState(null);
  const [token, setToken] = useState(null);
  const [barSelected, setBarSelected] = useState(false);
  const [apiOrigin, setApiOriginState] = useState('');
  const [site, setSite] = useState(DEFAULT_SITE);
  const [siteError, setSiteError] = useState('');
  const [linkingBar, setLinkingBar] = useState(false);
  const [online, setOnline] = useState(false);
  const [socket, setSocket] = useState(null);
  const [billAlerts, setBillAlerts] = useState([]);
  const billAlertsRef = useRef([]);
  billAlertsRef.current = billAlerts;
  const apiOriginRef = useRef('');
  apiOriginRef.current = apiOrigin;
  const lastLinkRef = useRef({ url: '', at: 0 });

  const fetchSite = useCallback(async (originOverride) => {
    const base = (originOverride || getApiOrigin() || DEFAULT_API_ORIGIN).trim().replace(/\/+$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`${base}/api/site`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error || (res.status === 404 ? 'Bar not found. Check the bar name and try again.' : 'Unable to load this bar.'));
      }
      if (!body || typeof body !== 'object') {
        throw new Error('Unexpected response from server.');
      }
      if (body.platform) {
        throw new Error('This is the platform admin portal. Enter your bar name instead.');
      }
      return { ...DEFAULT_SITE, ...body };
    } catch (e) {
      if (e?.name === 'AbortError') {
        throw new Error('Connection timed out. Check your internet connection or bar name.');
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }, []);

  const loadSite = useCallback(async (originOverride) => {
    try {
      const nextSite = await fetchSite(originOverride);
      setSite(nextSite);
      setSiteError('');
      return nextSite;
    } catch {
      setSite(DEFAULT_SITE);
      setSiteError('');
      return null;
    }
  }, [fetchSite]);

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
        await AsyncStorage.removeItem(LEGACY_RECENT_BARS_KEY).catch(() => {});
        const [savedOrigin, savedAuth, initialUrl] = await Promise.all([
          AsyncStorage.getItem(ORIGIN_KEY),
          SecureStore.getItemAsync(AUTH_KEY),
          Linking.getInitialURL().catch(() => null),
        ]);

        let activeOrigin = (savedOrigin || DEFAULT_API_ORIGIN || '').trim().replace(/\/+$/, '');
        let allowSavedAuth = Boolean(savedOrigin && activeOrigin === savedOrigin);

        const linked = initialUrl ? parseBarSetupLink(initialUrl) : null;
        if (linked?.origin) {
          try {
            const linkedSite = await fetchSite(linked.origin);
            allowSavedAuth = Boolean(savedOrigin && savedOrigin === linked.origin);
            if (!allowSavedAuth) {
              await SecureStore.deleteItemAsync(AUTH_KEY).catch(() => {});
            }
            activeOrigin = linked.origin;
            setApiOriginState(activeOrigin);
            setBarSelected(true);
            configureApi({ origin: activeOrigin });
            setSite(linkedSite);
            setSiteError('');
            await AsyncStorage.setItem(ORIGIN_KEY, activeOrigin).catch(() => {});
          } catch (e) {
            setSiteError(e?.message || 'Unable to connect to this bar link.');
            if (activeOrigin) {
              setApiOriginState(activeOrigin);
              setBarSelected(true);
              configureApi({ origin: activeOrigin });
              loadSite(activeOrigin);
            }
          }
        } else if (activeOrigin) {
          setApiOriginState(activeOrigin);
          setBarSelected(true);
          configureApi({ origin: activeOrigin });
          loadSite(activeOrigin);
        }

        if (activeOrigin && allowSavedAuth && savedAuth) {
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
  }, [fetchSite, loadSite]);

  const login = useCallback(async ({ token: nextToken, staff: nextStaff }) => {
    configureApi({ token: nextToken });
    setToken(nextToken);
    setStaff(nextStaff);
    await SecureStore.setItemAsync(AUTH_KEY, JSON.stringify({ token: nextToken, staff: nextStaff })).catch(() => {});
  }, []);

  const connectBar = useCallback(async (rawInput) => {
    const resolved = resolveBarInput(rawInput);
    if (resolved.error) throw new Error(resolved.error);
    const nextSite = await fetchSite(resolved.origin);
    if (apiOriginRef.current && apiOriginRef.current !== resolved.origin) {
      await logout();
    }
    setApiOriginState(resolved.origin);
    configureApi({ origin: resolved.origin });
    setSite(nextSite);
    setSiteError('');
    setBarSelected(true);
    await AsyncStorage.setItem(ORIGIN_KEY, resolved.origin).catch(() => {});
    return nextSite;
  }, [fetchSite, logout]);

  useEffect(() => {
    const handleIncomingUrl = async (url) => {
      if (!url) return;
      const now = Date.now();
      if (lastLinkRef.current.url === url && now - lastLinkRef.current.at <= 1500) return;
      const linked = parseBarSetupLink(url);
      if (!linked?.origin) return;
      lastLinkRef.current = { url, at: now };
      setLinkingBar(true);
      setSiteError('');
      try {
        await connectBar(linked.origin);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } catch (e) {
        setSiteError(e?.message || 'Unable to connect to this bar link.');
      } finally {
        setLinkingBar(false);
      }
    };

    const sub = Linking.addEventListener('url', ({ url }) => {
      handleIncomingUrl(url);
    });
    return () => sub.remove();
  }, [connectBar]);

  const clearBar = useCallback(async () => {
    await logout();
    setBarSelected(false);
    setApiOriginState('');
    setSite(DEFAULT_SITE);
    setSiteError('');
    configureApi({ origin: '' });
    await AsyncStorage.removeItem(ORIGIN_KEY).catch(() => {});
  }, [logout]);

  const updateApiOrigin = useCallback(async (nextOrigin) => {
    const clean = (nextOrigin || DEFAULT_API_ORIGIN).trim().replace(/\/+$/, '');
    setApiOriginState(clean);
    setBarSelected(true);
    configureApi({ origin: clean });
    await AsyncStorage.setItem(ORIGIN_KEY, clean).catch(() => {});
    await loadSite(clean);
  }, [loadSite]);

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
        barSelected,
        apiOrigin,
        connectBar,
        clearBar,
        setApiOrigin: updateApiOrigin,
        site,
        siteError,
        linkingBar,
        refreshSite: loadSite,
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
