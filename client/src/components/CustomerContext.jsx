import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { connectCustomer } from '../lib/socket.js';
import { announce, setVoiceEnabled, unlockVoice, voiceEnabled } from '../lib/voice.js';
import { useT } from '../lib/i18n.jsx';
import { rupees } from '../lib/format.js';

const Ctx = createContext(null);
export const useTab = () => useContext(Ctx);

// Owns the live tab. The server pushes the FULL tab on every change; we just replace state.
export function CustomerProvider({ children }) {
  const [tab, setTab] = useState(undefined); // undefined = loading, null = no active tab
  const [online, setOnline] = useState(true);
  const seen = useRef(null);
  const pendingN = useRef(0);
  const { lang } = useT();
  const langRef = useRef(lang);
  langRef.current = lang;
  const [voiceOn, setVoiceOn] = useState(voiceEnabled());
  const prev = useRef({ loaded: false, sessionId: null, status: null, acts: new Set(), items: new Set() });
  const toggleVoice = useCallback(() => { const next = !voiceEnabled(); setVoiceEnabled(next); setVoiceOn(next); unlockVoice(); }, []);

  // Turn what changed on the tab into ONE spoken message (most important first), so nothing overlaps.
  const announceChanges = useCallback((t) => {
    const p = prev.current;
    const say = (key, vars, kind) => announce(key, vars, kind, langRef.current);
    if (!t || t.pending) {
      if (p.sessionId && !sessionStorage.getItem('bt_self_close')) say('v_closed', {}, 'warn'); // tab ended and it was not me
      sessionStorage.removeItem('bt_self_close');
      prev.current = { loaded: false, sessionId: null, status: null, acts: new Set(), items: new Set() };
      return;
    }
    const sid = t.session.id;
    if (t.session.status === 'CLOSED' && p.status !== 'CLOSED' && p.sessionId === sid) {
      if (!sessionStorage.getItem('bt_self_close')) say('v_closed', {}, 'warn');
      sessionStorage.removeItem('bt_self_close');
    } else if (!p.loaded || p.sessionId !== sid) {
      if (!localStorage.getItem(`bt_welcomed_${sid}`)) { localStorage.setItem(`bt_welcomed_${sid}`, '1'); say('v_welcome', {}, 'info'); }
    } else {
      const found = [];
      for (const a of t.activity || []) {
        if (p.acts.has(a.id) || a.mine) continue;
        if (a.type === 'JOINED') found.push([3, 'v_joined', { by: a.by }, 'warn']);
        else if (a.type === 'VOID_ASK') found.push([2, 'v_void', { name: a.name }, 'alert']);
        else if (a.type === 'BILL') found.push([1, 'v_bill', { by: a.by }, 'info']);
      }
      const fresh = t.items.filter((i) => !p.items.has(i.id) && i.status === 'PENDING');
      if (fresh.length) {
        const big = fresh.some((i) => i.qty >= 6 || i.price * i.qty >= 200000);
        found.push([2, big ? 'v_batchBig' : 'v_batch', { by: fresh[0].waiter, n: fresh.reduce((n, i) => n + i.qty, 0), amount: fresh.reduce((n, i) => n + i.price * i.qty, 0) / 100 }, big ? 'warn' : 'alert']);
      }
      const waiting = t.pendingMembers?.length || 0;
      if (waiting > pendingN.current) found.push([3, 'v_joinReq', { by: t.pendingMembers[waiting - 1].name }, 'warn']);
      found.sort((a, b) => b[0] - a[0]);
      if (found[0]) say(found[0][1], found[0][2], found[0][3]);
    }
    prev.current = { loaded: true, sessionId: sid, status: t.session.status, acts: new Set((t.activity || []).map((a) => a.id)), items: new Set(t.items.map((i) => i.id)) };
  }, []);

  const apply = useCallback((t) => {
    if (t?.items) {
      const ids = new Set(t.items.map((i) => i.id));
      if (seen.current && [...ids].some((id) => !seen.current.has(id))) navigator.vibrate?.([140, 70, 140]);
      seen.current = ids;
    } else seen.current = null;
    announceChanges(t); // voice + chime
    const waiting = t?.pendingMembers?.length || 0; // owner: someone asks to join -> buzz
    if (waiting > pendingN.current) navigator.vibrate?.([200, 100, 200, 100, 200]);
    pendingN.current = waiting;
    setTab(t);
  }, [announceChanges]);

  const refresh = useCallback(() => api.get('/session/current').then((r) => apply(r.tab)).catch(() => apply(null)), [apply]);

  useEffect(() => {
    // Browsers allow sound only after a tap: unlock on the first one (a waiting announcement then plays).
    const unlock = () => unlockVoice();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    refresh();
    const s = connectCustomer();
    s.on('tab:update', apply);
    s.on('connect', () => { setOnline(true); refresh(); }); // re-sync on every (re)connect
    s.on('disconnect', () => setOnline(false));
    const poll = setInterval(refresh, 30000); // safety net
    return () => { clearInterval(poll); s.disconnect(); };
  }, [apply, refresh]);

  return <Ctx.Provider value={{ tab, online, refresh, voiceOn, toggleVoice }}>{children}</Ctx.Provider>;
}
