import { STRINGS } from './i18n.jsx';

// Spoken + chime announcements for the customer page (Web Speech API + WebAudio, no files, works offline).
// Browsers only allow sound after the first tap, so the latest announcement waits until then.
const KEY = 'bt_voice';
export const voiceEnabled = () => localStorage.getItem(KEY) !== 'off';
export const setVoiceEnabled = (on) => localStorage.setItem(KEY, on ? 'on' : 'off');
export const markSelfClose = () => sessionStorage.setItem('bt_self_close', '1');

let ctx = null;
let unlocked = false;
let pending = null;

const audio = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());

export function chime(kind = 'info') {
  try {
    const a = audio();
    const notes = kind === 'warn' ? [880, 660, 880] : kind === 'alert' ? [784, 988] : [660];
    notes.forEach((f, i) => {
      const t0 = a.currentTime + i * 0.2;
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      o.connect(g).connect(a.destination);
      o.start(t0);
      o.stop(t0 + 0.2);
    });
  } catch { /* audio not available */ }
}

const pickVoice = (lang) => (window.speechSynthesis?.getVoices?.() || []).find((v) => v.lang?.toLowerCase().startsWith(lang));
export const hasVoice = (lang) => !!pickVoice(lang);

function speakNow(text, lang) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice(lang);
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
  u.rate = 0.95;
  synth.speak(u);
}

const fill = (str, vars = {}) => Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), str);

/** key = STRINGS key (v_*), kind = info | alert | warn. Tamil is spoken only when the phone has a Tamil voice. */
export function announce(key, vars, kind, lang) {
  if (!voiceEnabled()) return;
  const say = () => {
    chime(kind);
    setTimeout(() => {
      const ta = lang === 'ta' && hasVoice('ta');
      speakNow(fill(ta ? STRINGS.ta[key] : STRINGS.en[key], vars), ta ? 'ta' : 'en');
    }, 450);
  };
  if (!unlocked) { pending = say; return; }
  say();
}

export function unlockVoice() {
  if (unlocked) return;
  unlocked = true;
  try { audio().resume(); window.speechSynthesis?.getVoices(); } catch { /* ignore */ }
  const p = pending;
  pending = null;
  p?.();
}

// Staff-side alerts ("Table 1 wants the bill"): chime + English speech, same first-tap rule.
export function speakPlain(text, kind = 'alert') {
  if (!voiceEnabled()) return;
  const go = () => { chime(kind); setTimeout(() => speakNow(text, 'en'), 450); };
  if (!unlocked) { pending = go; return; }
  go();
}
