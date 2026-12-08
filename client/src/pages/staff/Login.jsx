import { useSite } from '../../components/SiteContext.jsx';
import UnwindMark from '../../components/UnwindMark.jsx';
import InstallApp from '../../components/InstallApp.jsx';
import { ThemeIconToggle } from '../../components/ThemeContext.jsx';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { useStaff } from '../../components/StaffContext.jsx';
import { Aurora } from '../../components/ui.jsx';

export default function Login() {
  const site = useSite();
  const { staff, login } = useStaff();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (staff) return <Navigate to={staff.role === 'MANAGER' ? '/admin/dashboard' : '/staff'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const r = await staffApi.post('/staff/login', { name: name.trim(), pin });
      login({ token: r.token, staff: r.staff });
      nav(r.staff.role === 'MANAGER' ? '/admin/dashboard' : '/staff', { replace: true });
    } catch (e2) {
      setErr(e2.message);
      setPin('');
    }
    setBusy(false);
  };

  return (
    <div className="login-page unwind-login relative flex items-center justify-center overflow-x-hidden px-5 py-10">
      <Aurora />

      {/* Subtle decorative lavender waves & ambient lounge silhouette (desktop/tablet) */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <svg className="absolute -left-16 -top-16 h-64 w-96 opacity-35 dark:opacity-15" viewBox="0 0 400 260" fill="none">
          <path d="M0 0H400C340 120 190 190 0 210V0Z" fill="url(#loginWaveTop)" />
          <defs>
            <linearGradient id="loginWaveTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="100%" stopColor="#DDD6FE" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
        <svg className="absolute bottom-0 right-0 h-56 w-full opacity-30 dark:opacity-15" viewBox="0 0 1200 220" preserveAspectRatio="none" fill="none">
          <path d="M0 190C340 120 740 210 1200 80V220H0V190Z" fill="url(#loginWaveBot)" />
          <defs>
            <linearGradient id="loginWaveBot" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#DDD6FE" stopOpacity="0" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Top-right 48x48 circular theme toggle */}
      <div className="fixed right-5 top-[max(1.25rem,var(--safe-t))] z-20 [&>button]:!h-12 [&>button]:!w-12 [&>button]:!bg-white/95 [&>button]:!shadow-md [[data-theme='dark']_&>button]:!bg-ink/90">
        <ThemeIconToggle />
      </div>

      <form
        onSubmit={submit}
        className="unwind-login-card relative z-10 w-full max-w-[420px] space-y-4 rounded-[28px] border border-[#E9E4F5] bg-white/95 p-6 shadow-[0_20px_60px_-15px_rgba(124,58,237,0.18),0_4px_16px_rgba(20,20,50,0.04)] backdrop-blur-xl animate-rise dark:border-line/15 dark:bg-ink/90 sm:p-7"
      >
        {/* Brand Section */}
        <div className="text-center">
          <UnwindMark className="login-brand" />
          <h1 className="mt-4 font-display text-[26px] font-extrabold tracking-tight text-[#141432] dark:text-white sm:text-[32px]">
            {site.name}{' '}
            <span className="bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] bg-clip-text !text-transparent dark:from-violet-300 dark:to-indigo-300">
              Staff
            </span>
          </h1>
          <p className="mt-1 text-sm text-content/70 sm:text-[15px]">Sign in with your username and password / PIN</p>
        </div>

        <div className="space-y-3">
          {/* Name Input */}
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </span>
            <input
              aria-label="Name"
              required
              enterKeyHint="next"
              className="h-[48px] w-full rounded-[14px] border-[1.5px] border-[#DDD6F2] bg-white pl-12 pr-4 text-[16px] font-medium text-[#141432] outline-none transition-all placeholder:text-slate-400 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 dark:border-line/20 dark:bg-tint/[0.06] dark:text-white dark:placeholder:text-content/45"
              placeholder="Enter your name"
              autoCapitalize="words"
              autoComplete="username"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {/* PIN Input */}
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </span>
            <input
              aria-label="Password or PIN"
              required
              enterKeyHint="go"
              className={`h-[48px] w-full rounded-[14px] border-[1.5px] border-[#DDD6F2] bg-white pl-12 pr-12 text-[16px] font-medium text-[#141432] outline-none transition-all placeholder:text-slate-400 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 dark:border-line/20 dark:bg-tint/[0.06] dark:text-white dark:placeholder:text-content/45 ${
                pin && !showPin && pin.length <= 4 ? 'tracking-[0.35em]' : ''
              }`}
              placeholder="Password or waiter PIN"
              type={showPin ? 'text' : 'password'}
              maxLength={128}
              autoComplete="current-password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPin((v) => !v)}
              aria-pressed={showPin}
              aria-label={showPin ? 'Hide password or PIN' : 'Show password or PIN'}
              className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] dark:hover:bg-white/10 dark:hover:text-white"
            >
              {showPin ? (
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              ) : (
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {err && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-center text-sm font-semibold text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-300">
            {err}
          </div>
        )}

        {/* Sign In Button */}
        <button
          type="submit"
          disabled={busy || !name.trim() || pin.length < 4}
          className="flex h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] text-[16px] font-bold text-white shadow-[0_8px_24px_-4px_rgba(124,58,237,0.42)] transition-all duration-[180ms] ease-out hover:from-[#6D28D9] hover:to-[#4C1D95] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none"
        >
          {busy ? (
            <>
              <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                <path className="opacity-85" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4z" />
              </svg>
              <span>Signing in…</span>
            </>
          ) : (
            <>
              <span>Sign in</span>
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </>
          )}
        </button>

        <InstallApp />
      </form>
    </div>
  );
}
