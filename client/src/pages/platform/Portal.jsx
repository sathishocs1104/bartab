import { useSite } from '../../components/SiteContext.jsx';
import { useEffect, useRef, useState } from 'react';
import { Sheet } from '../../components/ui.jsx';
import { ThemeIconToggle } from '../../components/ThemeContext.jsx';

async function api(path, method = 'GET', body) {
  const response = await fetch(`/api/platform${path}`, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed');
    error.status = response.status;
    throw error;
  }
  return data;
}

const empty = { name: '', slug: '', logo: '', adminName: '', password: '' };

function PlatformBrandMark({ className = 'h-10 w-10' }) {
  return (
    <span className={`grid place-items-center rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#4F46E5] text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.45)] ${className}`} aria-hidden="true">
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 22h8" />
        <path d="M12 11v11" />
        <path d="m19 3-7 8-7-8Z" />
      </svg>
    </span>
  );
}

function PlatformFooter({ className = '' }) {
  return (
    <footer className={`relative z-10 w-full py-5 text-center text-xs text-slate-600 dark:text-slate-300 ${className}`}>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-2 gap-y-1 px-4">
        <span>Built &amp; powered by</span>
        <a
          href="https://www.oclocksoftware.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-bold text-[#5b21b6] underline-offset-4 transition hover:underline dark:text-violet-300"
        >
          O Clock Software Private Limited
          <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 17 17 7" />
            <path d="M7 7h10v10" />
          </svg>
        </a>
      </div>
    </footer>
  );
}

export default function Portal() {
  const site = useSite();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [bars, setBars] = useState([]);
  const [credentials, setCredentials] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [toggle, setToggle] = useState(null);
  const inFlight = useRef(false);

  const load = async () => setBars((await api('/bars')).bars);

  useEffect(() => {
    api('/me')
      .then(async (me) => {
        setUser(me);
        await load();
      })
      .catch((e) => {
        if (e.status !== 401) setError(e.message);
      })
      .finally(() => setReady(true));
  }, []);

  const run = async (fn) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
      if (e.status === 401) setUser(null);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const readLogo = async (file) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 250 * 1024) {
      setError('Choose a PNG, JPEG or WebP logo under 250 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((old) => old && { ...old, logo: reader.result });
    reader.onerror = () => setError('Could not read the logo. Try again.');
    reader.readAsDataURL(file);
  };

  const access = (bar) => {
    if (inFlight.current) return;
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      setError('Allow pop-ups for this portal to open the bar in a new tab.');
      return;
    }
    tab.opener = null;
    run(async () => {
      try {
        const { url } = await api(`/bars/${bar.id}/access`, 'POST', {});
        tab.location.replace(url);
      } catch (e) {
        tab.close();
        throw e;
      }
    });
  };

  if (!ready) {
    return (
      <div className="flex min-h-screen flex-col justify-between bg-ink">
        <main className="grid flex-1 place-items-center p-6">
          <div className="glass flex items-center gap-3 rounded-2xl px-6 py-4">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden="true" />
            <p className="text-sm font-semibold" role="status">Loading superadmin portal…</p>
          </div>
        </main>
        <PlatformFooter />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="relative flex min-h-screen flex-col overflow-x-hidden">
        {/* Very light, eye-friendly hospitality background conveying waiter & customer trust */}
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#f7f6fb] dark:bg-[#080914]" aria-hidden="true">
          <img
            src="/images/restaurant-lounge.webp"
            alt=""
            className="h-full w-full scale-105 object-cover object-center opacity-[0.18] blur-[1px] dark:opacity-[0.12]"
          />
          <div className="absolute inset-0 bg-[#f7f6fb]/75 dark:bg-[#080914]/82" />
          <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-violet-300/15 blur-3xl dark:bg-violet-600/15" />
          <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-sky-200/20 blur-3xl dark:bg-sky-500/10" />
        </div>

        {/* Top-right theme switcher */}
        <div className="fixed right-5 top-[max(1.25rem,var(--safe-t))] z-20 [&>button]:!h-11 [&>button]:!w-11 [&>button]:!bg-white/90 [&>button]:!shadow-md dark:[&>button]:!bg-ink/90">
          <ThemeIconToggle />
        </div>

        <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          <div className="w-full max-w-[440px] space-y-5">
            <form
              className="glass rounded-[28px] border border-[#e5def5] p-6 shadow-[0_24px_60px_-15px_rgba(109,40,217,0.16),0_4px_16px_rgba(20,20,50,0.05)] backdrop-blur-2xl dark:border-line/15 sm:p-8"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  setUser(await api('/login', 'POST', credentials));
                  setCredentials({ username: '', password: '' });
                  await load();
                });
              }}
            >
              {/* Brand & Trust Header */}
              <div className="text-center">
                <div className="mx-auto inline-flex items-center gap-2.5 rounded-full border border-accent/20 bg-accent/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-widest text-accent">
                  <span className="h-2 w-2 rounded-full bg-mint" aria-hidden="true" />
                  BarEasy SaaS Platform
                </div>

                <div className="mt-4 flex justify-center">
                  <PlatformBrandMark className="h-14 w-14" />
                </div>

                <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Superadmin Portal
                </h1>
                <p className="mt-1.5 text-sm text-content/65">
                  Reliable bar &amp; table software built for waiter speed and customer trust.
                </p>
              </div>

              {/* Trust Highlights */}
              <div className="mt-5 grid grid-cols-3 gap-2 text-center text-[11px] font-semibold text-content/70">
                <div className="rounded-xl border border-line/15 bg-tint/[0.04] px-2 py-2">
                  <span className="block text-sm text-accent" aria-hidden="true">✓</span>
                  Transparent Tabs
                </div>
                <div className="rounded-xl border border-line/15 bg-tint/[0.04] px-2 py-2">
                  <span className="block text-sm text-mint" aria-hidden="true">⚡</span>
                  Waiter Speed
                </div>
                <div className="rounded-xl border border-line/15 bg-tint/[0.04] px-2 py-2">
                  <span className="block text-sm text-sky-glow" aria-hidden="true">🛡</span>
                  Verified Bars
                </div>
              </div>

              {/* Credentials */}
              <div className="mt-6 space-y-4">
                <label className="block text-sm font-semibold">
                  Username
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-content/45" aria-hidden="true">
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </span>
                    <input
                      required
                      autoComplete="username"
                      maxLength={80}
                      placeholder="Enter superadmin username"
                      className="input !min-h-[50px] !pl-12 !text-base"
                      value={credentials.username}
                      onChange={(e) => setCredentials({ ...credentials, username: e.target.value })}
                    />
                  </div>
                </label>

                <label className="block text-sm font-semibold">
                  Password
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-content/45" aria-hidden="true">
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                    </span>
                    <input
                      required
                      autoComplete="current-password"
                      type={showPassword ? 'text' : 'password'}
                      maxLength={128}
                      placeholder="Enter password"
                      className="input !min-h-[50px] !pl-12 !pr-12 !text-base"
                      value={credentials.password}
                      onChange={(e) => setCredentials({ ...credentials, password: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-content/50 transition hover:bg-tint/10 hover:text-content"
                    >
                      {showPassword ? (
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
                </label>
              </div>

              {error && (
                <p role="alert" className="mt-4 rounded-xl border border-rose-glow/30 bg-rose-glow/10 px-4 py-2.5 text-center text-sm font-semibold text-rose-glow">
                  {error}
                </p>
              )}

              <button className="btn-primary mt-6 !min-h-[52px]" disabled={busy}>
                {busy ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  <>
                    <span>Sign in to Superadmin</span>
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </>
                )}
              </button>
            </form>
          </div>
        </main>

        <PlatformFooter />
      </div>
    );
  }

  const enabledCount = bars.filter((b) => b.enabled).length;
  const disabledCount = bars.length - enabledCount;
  const filtered = bars.filter((bar) =>
    `${bar.name} ${bar.hostname} ${bar.adminName}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="relative flex min-h-screen flex-col">
      {/* Subtle ambient background */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-28 -top-28 h-96 w-96 rounded-full bg-violet-400/10 blur-3xl dark:bg-violet-600/15" />
        <div className="absolute right-0 top-1/3 h-80 w-80 rounded-full bg-sky-400/10 blur-3xl dark:bg-sky-500/10" />
      </div>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-line/15 bg-ink/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <PlatformBrandMark className="h-10 w-10 shrink-0" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-accent">BarEasy · Superadmin</p>
              <h1 className="font-display text-lg font-extrabold leading-tight sm:text-xl">Platform Console</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeIconToggle />
            <button
              className="btn-ghost !min-h-[44px] !w-auto !rounded-xl !px-4 !text-sm"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api('/logout', 'POST', {});
                  setUser(null);
                  setBars([]);
                })
              }
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
        {/* Hero & Summary Metrics */}
        <section className="mb-7 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Your Bars</h2>
            <p className="mt-1 text-sm text-content/65">
              Onboard new venues, manage bar admins, and monitor active workspaces.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:w-auto">
            <div className="glass rounded-2xl border border-line/15 px-4 py-3 text-center sm:min-w-[110px]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-content/55">Total</p>
              <p className="mt-0.5 font-display text-2xl font-extrabold">{bars.length}</p>
            </div>
            <div className="glass rounded-2xl border border-mint/25 px-4 py-3 text-center sm:min-w-[110px]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-mint">Active</p>
              <p className="mt-0.5 font-display text-2xl font-extrabold text-mint">{enabledCount}</p>
            </div>
            <div className="glass rounded-2xl border border-line/15 px-4 py-3 text-center sm:min-w-[110px]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-content/55">Paused</p>
              <p className="mt-0.5 font-display text-2xl font-extrabold text-content/75">{disabledCount}</p>
            </div>
          </div>
        </section>

        {/* Search & Onboard Action Bar */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-content/45" aria-hidden="true">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </span>
            <input
              className="input !min-h-[50px] !pl-12 !pr-10 !text-base"
              aria-label="Search bars"
              placeholder="Search bars by name, URL, or admin…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-content/55 hover:bg-tint/10 hover:text-content"
              >
                ✕
              </button>
            )}
          </div>

          <button
            className="btn-primary !min-h-[50px] !rounded-2xl sm:!w-auto sm:!px-6"
            onClick={() => {
              setEdit(null);
              setForm({ ...empty });
              setError('');
            }}
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 5v14" />
              <path d="M5 12h14" />
            </svg>
            <span>Onboard a bar</span>
          </button>
        </div>

        {error && !form && (
          <p role="alert" className="mb-5 rounded-2xl border border-rose-glow/30 bg-rose-glow/10 px-4 py-3 text-sm font-semibold text-rose-glow">
            {error}
          </p>
        )}

        {/* Bar Cards Grid */}
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((bar) => (
            <article
              key={bar.id}
              className="glass group flex min-w-0 flex-col justify-between rounded-3xl border border-line/15 p-5 transition duration-200 hover:-translate-y-0.5 hover:border-accent/35"
            >
              <div>
                <div className="flex items-start gap-3.5">
                  {bar.logo ? (
                    <img
                      src={bar.logo}
                      alt=""
                      width="56"
                      height="56"
                      className="h-14 w-14 shrink-0 rounded-2xl border border-line/15 bg-white/80 object-contain p-1 dark:bg-ink/60"
                    />
                  ) : (
                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-accent/20 bg-accent/10 font-display text-xl font-extrabold text-accent">
                      {bar.name[0]?.toUpperCase()}
                    </span>
                  )}

                  <div className="min-w-0 flex-1">
                    <h3 className="break-words font-display text-lg font-bold leading-snug">{bar.name}</h3>
                    <span
                      className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        bar.enabled ? 'bg-mint/15 text-mint' : 'bg-rose-glow/15 text-rose-glow'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${bar.enabled ? 'bg-mint' : 'bg-rose-glow'}`} aria-hidden="true" />
                      {bar.enabled ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 space-y-2 rounded-2xl border border-line/10 bg-tint/[0.04] p-3 text-xs">
                  <div className="flex items-center gap-2 text-content/75">
                    <svg className="h-4 w-4 shrink-0 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M2 12h20" />
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                    </svg>
                    <span className="truncate font-medium">{bar.hostname}</span>
                  </div>
                  <div className="flex items-center gap-2 text-content/70">
                    <svg className="h-4 w-4 shrink-0 text-content/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    <span>Admin: <strong className="font-semibold text-content">{bar.adminName}</strong></span>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2">
                <button
                  disabled={busy || !bar.enabled}
                  className="btn-primary col-span-2 !min-h-[46px] !rounded-xl !text-sm"
                  onClick={() => access(bar)}
                >
                  <span>Open Bar Admin</span>
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M7 17 17 7" />
                    <path d="M7 7h10v10" />
                  </svg>
                </button>
                <button
                  className="btn-ghost !min-h-[42px] !rounded-xl !text-xs"
                  disabled={busy}
                  onClick={() => {
                    setEdit(bar.id);
                    setForm({ ...empty, ...bar });
                    setError('');
                  }}
                >
                  Edit details
                </button>
                <button
                  className={`!min-h-[42px] !rounded-xl !text-xs ${bar.enabled ? 'btn-ghost hover:!border-rose-glow/40 hover:!text-rose-glow' : 'btn-ghost hover:!border-mint/40 hover:!text-mint'}`}
                  disabled={busy}
                  onClick={() => setToggle(bar)}
                >
                  {bar.enabled ? 'Disable' : 'Enable'}
                </button>
              </div>
            </article>
          ))}
        </div>

        {!filtered.length && (
          <div className="glass rounded-3xl border border-line/15 p-12 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent/10 text-accent">
              <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M8 22h8" />
                <path d="M12 11v11" />
                <path d="m19 3-7 8-7-8Z" />
              </svg>
            </div>
            <h3 className="mt-4 font-display text-lg font-bold">
              {bars.length ? 'No matching bars found' : 'No bars onboarded yet'}
            </h3>
            <p className="mt-1 text-sm text-content/60">
              {bars.length ? 'Try a different bar name, URL, or admin username.' : 'Onboard your first bar to create its dedicated workspace.'}
            </p>
            {!bars.length ? (
              <button
                className="btn-primary mx-auto mt-5 !min-h-[46px] !w-auto !rounded-xl !px-6 !text-sm"
                onClick={() => {
                  setEdit(null);
                  setForm({ ...empty });
                  setError('');
                }}
              >
                ＋ Onboard your first bar
              </button>
            ) : (
              <button
                className="btn-ghost mx-auto mt-5 !min-h-[44px] !w-auto !rounded-xl !px-5 !text-sm"
                onClick={() => setQuery('')}
              >
                Clear search
              </button>
            )}
          </div>
        )}

        {/* Onboard / Edit Bar Sheet */}
        <Sheet
          open={!!form}
          onClose={() => {
            if (!busy) setForm(null);
          }}
          title={edit ? 'Edit bar details' : 'Onboard a new bar'}
          footer={
            <button type="submit" form="onboard-bar" className="btn-primary !min-h-[50px]" disabled={busy}>
              {busy ? 'Saving…' : edit ? 'Save changes' : 'Create bar workspace'}
            </button>
          }
        >
          {form && (
            <form
              id="onboard-bar"
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await api(
                    edit ? `/bars/${edit}` : '/bars',
                    edit ? 'PATCH' : 'POST',
                    edit ? { name: form.name, logo: form.logo } : form,
                  );
                  setForm(null);
                  await load();
                });
              }}
            >
              <div className="space-y-4 rounded-2xl border border-line/15 bg-tint/[0.03] p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-content/60">Venue Identity</h3>
                <label className="block text-sm font-bold">
                  Bar name
                  <input
                    required
                    maxLength={80}
                    placeholder="e.g. The Neighborhood Lounge"
                    className="input mt-2 !min-h-[48px] !text-base"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </label>

                <label className="block text-sm font-bold">
                  Logo
                  <input
                    className="mt-2 block w-full text-sm file:mr-3 file:min-h-[44px] file:rounded-xl file:border-0 file:bg-violet-100 file:px-3.5 file:font-semibold file:text-violet-800 hover:file:bg-violet-200 dark:file:bg-violet-500/20 dark:file:text-violet-200"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => readLogo(e.target.files[0])}
                  />
                  <span className="mt-1.5 block text-xs font-normal text-content/55">
                    PNG, JPEG or WebP · up to 250 KB
                  </span>
                </label>

                {form.logo && (
                  <div className="flex items-center gap-3 rounded-xl border border-line/15 bg-tint/[0.04] p-2.5">
                    <img
                      src={form.logo}
                      alt="Bar logo preview"
                      width="56"
                      height="56"
                      className="h-14 w-14 rounded-xl bg-white object-contain p-1"
                    />
                    <div className="flex-1 text-xs text-content/65">Logo ready</div>
                    <button
                      type="button"
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-glow hover:bg-rose-glow/10"
                      onClick={() => setForm({ ...form, logo: '' })}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {!edit && (
                <>
                  <div className="space-y-2 rounded-2xl border border-line/15 bg-tint/[0.03] p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-content/60">Workspace Address</h3>
                    <label className="block text-sm font-bold">
                      Bar URL slug
                      <input
                        required
                        pattern="[a-z0-9][a-z0-9-]*"
                        maxLength={40}
                        className="input mt-2 !min-h-[48px] !text-base"
                        placeholder="e.g. neighborhood"
                        value={form.slug}
                        onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })}
                      />
                    </label>
                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent">
                      <span>URL:</span>
                      <span>{form.slug || 'your-bar'}.{site.barBaseDomain}</span>
                    </div>
                  </div>

                  <div className="space-y-4 rounded-2xl border border-accent/25 bg-accent/5 p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-accent">Bar Admin Credentials</h3>
                    <label className="block text-sm font-semibold">
                      Username
                      <input
                        required
                        maxLength={40}
                        autoComplete="off"
                        placeholder="e.g. manager"
                        className="input mt-2 !min-h-[48px] !text-base"
                        value={form.adminName}
                        onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                      />
                    </label>
                    <label className="block text-sm font-semibold">
                      4-digit PIN
                      <input
                        required
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        minLength={4}
                        maxLength={4}
                        autoComplete="new-password"
                        placeholder="••••"
                        className="input mt-2 !min-h-[48px] !text-base tracking-[0.35em]"
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                      />
                      <span className="mt-1.5 block text-xs font-normal text-content/55">
                        Enter exactly 4 digits. The bar admin uses this PIN to sign in.
                      </span>
                    </label>
                  </div>
                </>
              )}

              {error && (
                <p role="alert" className="rounded-xl border border-rose-glow/30 bg-rose-glow/10 p-3 text-sm font-semibold text-rose-glow">
                  {error}
                </p>
              )}
            </form>
          )}
        </Sheet>

        {/* Enable / Disable Confirmation Sheet */}
        <Sheet
          open={!!toggle}
          onClose={() => {
            if (!busy) setToggle(null);
          }}
          title={toggle && `${toggle.enabled ? 'Disable' : 'Enable'} ${toggle.name}?`}
        >
          <p className="mb-5 text-sm leading-relaxed text-content/70">
            {toggle?.enabled
              ? 'Staff and customers will lose access to this bar immediately. All bar data and menus will be safely preserved.'
              : 'Staff and customers will be able to access this bar again after signing in.'}
          </p>
          <button
            className={toggle?.enabled ? 'btn-danger' : 'btn-primary'}
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api(`/bars/${toggle.id}`, 'PATCH', { enabled: !toggle.enabled });
                setToggle(null);
                await load();
              })
            }
          >
            Confirm {toggle?.enabled ? 'disable' : 'enable'}
          </button>
        </Sheet>
      </main>

      <PlatformFooter className="border-t border-line/10" />
    </div>
  );
}
