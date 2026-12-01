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
    // Sound policy: silent, EXCEPT when another person joins (or asks to join) this same tab.
    if (!t || t.pending) {
      sessionStorage.removeItem('bt_self_close');
      prev.current = { loaded: false, sessionId: null, status: null, acts: new Set(), items: new Set() };
      return;
    }
    const sid = t.session.id;
    if (p.loaded && p.sessionId === sid) {
      const found = [];
      for (const a of t.activity || []) {
        if (!p.acts.has(a.id) && !a.mine && a.type === 'JOINED') found.push(['v_joined', { by: a.by }]);
      }
      const waiting = t.pendingMembers?.length || 0;
      if (waiting > pendingN.current) found.push(['v_joinReq', { by: t.pendingMembers[waiting - 1].name }]);
      if (found[0]) say(found[0][0], found[0][1], 'warn');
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

  const refresh = useCallback(() => api.get('/session/current').then((r) => { setOnline(true); apply(r.tab); }).catch((e) => { if (e.status === 401) apply(null); else setOnline(false); }), [apply]);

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
