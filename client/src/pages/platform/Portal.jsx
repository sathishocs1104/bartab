import BarQrSheet from '../../components/BarQrSheet.jsx';
import { QRCodeSVG } from 'qrcode.react';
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

const empty = { name: '', slug: '', logo: '', adminName: '', password: '', ownerPhone: '', ownerEmail: '', city: '', paymentEnabled: true, freeUntil: '', nextDueDate: '', planNote: '' };
const addMonthsIsoDate = (months) => {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const toDateInput = (iso) => (iso ? String(iso).slice(0, 10) : '');
const greenBtn = 'btn bg-gradient-to-r from-[#16A34A] to-[#15803D] text-white shadow-[0_4px_12px_rgba(21,128,61,0.24)] transition-all duration-[180ms] ease-out hover:from-[#15803D] hover:to-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-1';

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

const barOrigin = (hostname) => {
  const port = window.location.port ? `:${window.location.port}` : '';
  return `${window.location.protocol}//${hostname}${port}`;
};

export default function Portal() {
  const site = useSite();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState('bars'); // 'bars' | 'team'
  const [bars, setBars] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [credentials, setCredentials] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState(null);
  const [edit, setEdit] = useState(null);
  const [qrBar, setQrBar] = useState(null);
  const [pinReset, setPinReset] = useState(null); // { bar, pin }
  const [pwSheet, setPwSheet] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [adminSheet, setAdminSheet] = useState(null); // null | { mode: 'create' | 'reset', admin?, username, password }
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [toggle, setToggle] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [bankAccounts, setBankAccounts] = useState([]);
  const [upiIds, setUpiIds] = useState([]);
  const [plans, setPlans] = useState([]);
  const [paymentSettingsLoading, setPaymentSettingsLoading] = useState(false);
  const [pendingPayments, setPendingPayments] = useState([]);
  const [reviewDueDates, setReviewDueDates] = useState({});
  const [rejectTarget, setRejectTarget] = useState(null); // { payment, reason }
  const [proofPreview, setProofPreview] = useState('');
  const [bankSheet, setBankSheet] = useState(null);
  const [upiSheet, setUpiSheet] = useState(null);
  const [planSheet, setPlanSheet] = useState(null);
  const [paymentSheet, setPaymentSheet] = useState(null); // { bar, billingStatus, payments, amountRupees, method, paidAt, nextDueDate, reference, note }
  const inFlight = useRef(false);

  const load = async () => setBars((await api('/bars')).bars);
  const loadAdmins = async () => setAdmins((await api('/admins')).admins);
  const loadPendingPayments = async () => setPendingPayments((await api('/payments/pending')).payments || []);
  const loadPaymentSettings = async () => {
    setPaymentSettingsLoading(true);
    try {
      const r = await api('/payment-settings');
      setBankAccounts(r.bankAccounts || []);
      setUpiIds(r.upiIds || []);
      setPlans(r.plans || []);
    } finally {
      setPaymentSettingsLoading(false);
    }
  };
  const openBarPayments = async (bar) => {
    setError('');
    const r = await api(`/bars/${bar.id}/payments`);
    const bs = r.billingStatus || r.bar?.billingStatus || bar.billingStatus || {
      status: r.bar?.paymentEnabled === false ? 'FREE_TRIAL' : 'ACTIVE',
      dueDate: r.bar?.freeUntil || r.bar?.nextDueDate || null,
    };
    setPaymentSheet({
      mode: r.bar?.paymentEnabled === false ? 'free' : 'paid',
      bar: r.bar,
      billingStatus: bs,
      payments: r.payments || [],
      amountRupees: '',
      method: 'GPAY',
      paidAt: addMonthsIsoDate(0),
      nextDueDate: toDateInput(r.bar.nextDueDate) || addMonthsIsoDate(1),
      freeUntil: toDateInput(r.bar.freeUntil) || addMonthsIsoDate(1),
      freeNote: r.bar.planNote || '1 month free trial',
      reference: '',
      note: '',
    });
  };

  useEffect(() => {
    api('/me')
      .then(async (me) => {
        setUser(me);
        await Promise.all([load(), loadAdmins(), loadPaymentSettings(), loadPendingPayments()]);
      })
      .catch((e) => {
        if (e.status !== 401) setError(e.message);
      })
      .finally(() => setReady(true));
  }, []);

  const flashNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? '' : cur)), 3500);
  };

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? '' : cur)), 1800);
    } catch {
      setError('Could not copy to clipboard.');
    }
  };

  const run = async (fn) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
      if (e.status === 401 && !e.message.toLowerCase().includes('current password')) setUser(null);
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
    const browserTab = window.open('about:blank', '_blank');
    if (!browserTab) {
      setError('Allow pop-ups for this portal to open the bar in a new tab.');
      return;
    }
    browserTab.opener = null;
    run(async () => {
      try {
        const { url } = await api(`/bars/${bar.id}/access`, 'POST', {});
        browserTab.location.replace(url);
      } catch (e) {
        browserTab.close();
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

        {/* Top-right brochure & theme switcher */}
        <div className="fixed right-5 top-[max(1.25rem,var(--safe-t))] z-20 flex items-center gap-2.5 [&>button]:!h-11 [&>button]:!w-11 [&>button]:!bg-white/90 [&>button]:!shadow-md dark:[&>button]:!bg-ink/90">
          <a
            href="/brochure/SmartSip-Marketing-Video.html"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open product brochure"
            title="Product Brochure"
            className="grid h-11 w-11 place-items-center rounded-full border border-line/15 bg-white/90 text-content/80 shadow-md backdrop-blur-md transition hover:scale-105 hover:text-accent dark:bg-ink/90"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
          </a>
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
                  await Promise.all([load(), loadAdmins(), loadPaymentSettings(), loadPendingPayments()]);
                });
              }}
            >
              {/* Brand & Trust Header */}
              <div className="text-center">
                <div className="mx-auto inline-flex items-center gap-2.5 rounded-full border border-accent/20 bg-accent/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-widest text-accent">
                  <span className="h-2 w-2 rounded-full bg-mint" aria-hidden="true" />
                  SmartSip SaaS Platform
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
    `${bar.name} ${bar.hostname} ${bar.adminName} ${bar.city || ''} ${bar.ownerPhone || ''} ${bar.ownerEmail || ''}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  return (
    <div className="relative flex min-h-screen flex-col">
      {/* Subtle ambient background */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-28 -top-28 h-96 w-96 rounded-full bg-violet-400/10 blur-3xl dark:bg-violet-600/15" />
        <div className="absolute right-0 top-1/3 h-80 w-80 rounded-full bg-sky-400/10 blur-3xl dark:bg-sky-500/10" />
      </div>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-line/15 bg-ink/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <PlatformBrandMark className="h-10 w-10 shrink-0" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-accent">SmartSip · Superadmin</p>
              <h1 className="font-display text-lg font-extrabold leading-tight sm:text-xl">Platform Console</h1>
            </div>
          </div>

          {/* Navigation Tabs + Account Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-line/15 bg-tint/[0.05] p-1" role="tablist" aria-label="Superadmin sections">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'bars'}
                onClick={() => { setTab('bars'); setError(''); }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${tab === 'bars' ? 'theme-selected' : 'text-content/70 hover:text-content'}`}
              >
                Bars ({bars.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'payments'}
                onClick={() => {
                  setTab('payments');
                  setError('');
                  if (!paymentSettingsLoading && bankAccounts.length === 0 && upiIds.length === 0) {
                    loadPaymentSettings().catch((e) => setError(e.message || 'Could not load payment settings.'));
                  }
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${tab === 'payments' ? 'theme-selected' : 'text-content/70 hover:text-content'}`}
              >
                Payment Settings
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'team'}
                onClick={() => { setTab('team'); setError(''); }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${tab === 'team' ? 'theme-selected' : 'text-content/70 hover:text-content'}`}
              >
                Superadmins ({admins.length})
              </button>
            </div>

            <button
              type="button"
              className="btn-ghost !min-h-[40px] !w-auto !rounded-xl !px-3 !text-xs"
              onClick={() => { setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); setError(''); setPwSheet(true); }}
            >
              Change password
            </button>

            <ThemeIconToggle />

            <button
              type="button"
              aria-label="Sign out"
              title="Sign out"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-pink-200 bg-pink-100 text-rose-600 transition hover:bg-pink-200 active:scale-95 disabled:pointer-events-none disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api('/logout', 'POST', {});
                  setUser(null);
                  setBars([]);
                  setAdmins([]);
                })
              }
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
        {notice && (
          <div role="status" className="mb-5 rounded-2xl border border-mint/30 bg-mint/10 px-4 py-3 text-sm font-semibold text-mint">
            ✓ {notice}
          </div>
        )}

        {error && !form && !pinReset && !pwSheet && !adminSheet && (
          <p role="alert" className="mb-5 rounded-2xl border border-rose-glow/30 bg-rose-glow/10 px-4 py-3 text-sm font-semibold text-rose-glow">
            {error}
          </p>
        )}

        {tab === 'bars' ? (
          <>
            {/* Hero & Summary Metrics */}
            <section className="mb-7 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Your Bars</h2>
                <p className="mt-1 text-sm text-content/65">
                  Onboard venues, manage owner contacts, share links, and reset bar admin PINs.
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

            {/* Pending Payment Verifications Queue */}
            {pendingPayments.length > 0 && (
              <section className="glass mb-6 rounded-3xl border border-amber-500/35 bg-amber-500/5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-amber-900 dark:text-amber-200">
                      Pending Payment Verifications ({pendingPayments.length})
                    </h3>
                    <p className="text-xs text-content/70">
                      Bar owners submitted these UTR / payment details. Verify in your bank/UPI app and approve or reject.
                    </p>
                  </div>
                </div>
                <div className="mt-4 space-y-3">
                  {pendingPayments.map((p) => {
                    const selectedDue = reviewDueDates[p.id] ?? addMonthsIsoDate(1);
                    return (
                      <div key={p.id} className="flex flex-col gap-3 rounded-2xl border border-line/15 bg-surface/80 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-base font-extrabold">{p.bar?.name || 'Bar'}</span>
                            <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                              ₹{(p.amount / 100).toLocaleString('en-IN')} · {p.method.replace('_', ' ')}
                            </span>
                            {p.bar?.billingStatus?.status === 'FREE_TRIAL' && (
                              <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                Currently Free Trial
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-content/75">
                            <strong>UTR / Ref:</strong> <span className="font-mono font-bold text-accent">{p.reference || '—'}</span>
                            {' · '}Paid {new Date(p.paidAt).toLocaleDateString('en-GB')}
                            {p.note ? ` · ${p.note}` : ''}
                            {p.submittedBy ? ` · by ${p.submittedBy}` : ''}
                          </div>
                          {p.proofImage && (
                            <button
                              type="button"
                              onClick={() => setProofPreview(p.proofImage)}
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline"
                            >
                              View Payment Screenshot
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1 rounded-xl border border-line/15 bg-tint/[0.04] p-1">
                            {[
                              [1, '+1M'],
                              [3, '+3M'],
                              [12, '+1Y'],
                            ].map(([months, label]) => {
                              const d = addMonthsIsoDate(months);
                              const active = selectedDue === d;
                              return (
                                <button
                                  key={months}
                                  type="button"
                                  onClick={() => setReviewDueDates((cur) => ({ ...cur, [p.id]: d }))}
                                  className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                                    active ? 'bg-accent text-white' : 'text-content/70 hover:bg-tint/10'
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                            <input
                              type="date"
                              aria-label={`Next due date for ${p.bar?.name}`}
                              value={selectedDue}
                              onChange={(e) => setReviewDueDates((cur) => ({ ...cur, [p.id]: e.target.value }))}
                              className="rounded-lg bg-transparent px-1.5 py-0.5 text-[11px] font-semibold outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(async () => {
                              await api(`/bars/${p.barId}/payments/${p.id}`, 'PATCH', {
                                action: 'APPROVE',
                                nextDueDate: selectedDue || null,
                              });
                              await Promise.all([load(), loadPendingPayments()]);
                              if (paymentSheet?.bar?.id === p.barId) await openBarPayments(paymentSheet.bar);
                              flashNotice(`Approved payment for ${p.bar?.name || 'bar'}.`);
                            })}
                            className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setRejectTarget({ payment: p, reason: '' })}
                            className="rounded-xl border border-rose-glow/35 bg-rose-glow/10 px-3 py-2 text-xs font-bold text-rose-glow transition hover:bg-rose-glow/20 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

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
                  placeholder="Search by bar name, URL, city, phone, or admin…"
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
                className={`${greenBtn} !min-h-[50px] !rounded-2xl sm:!w-auto sm:!px-6`}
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

            {/* Bar Cards Grid */}
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((bar) => {
                const origin = barOrigin(bar.hostname);
                return (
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
                            className="h-14 w-14 shrink-0 rounded-2xl border border-line/15 bg-white/95 object-contain p-1"
                          />
                        ) : (
                          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-accent/20 bg-accent/10 font-display text-xl font-extrabold text-accent">
                            {bar.name[0]?.toUpperCase()}
                          </span>
                        )}

                        <div className="min-w-0 flex-1">
                          <h3 className="break-words font-display text-lg font-bold leading-snug">{bar.name}</h3>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                bar.enabled ? 'bg-mint/15 text-mint' : 'bg-rose-glow/15 text-rose-glow'
                              }`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${bar.enabled ? 'bg-mint' : 'bg-rose-glow'}`} aria-hidden="true" />
                              {bar.enabled ? 'Active' : 'Disabled'}
                            </span>
                            {(() => {
                              const bs = bar.billingStatus;
                              if (bs?.status === 'OVERDUE') {
                                return <span className="inline-flex items-center gap-1 rounded-full bg-rose-glow/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-glow">Overdue · {bs.daysOverdue}d</span>;
                              }
                              if (bs?.status === 'GRACE_PERIOD') {
                                return <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">Grace · {bs.graceDaysLeft}d left</span>;
                              }
                              if (bar.paymentEnabled === false) {
                                return <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">{`Free Trial${bar.freeUntil ? ` · till ${new Date(bar.freeUntil).toLocaleDateString('en-GB')}` : ''}`}</span>;
                              }
                              return <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-bold text-accent">{bar.nextDueDate ? `Due ${new Date(bar.nextDueDate).toLocaleDateString('en-GB')}` : 'Payment Enabled'}</span>;
                            })()}
                            {bar.pendingPaymentsCount > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                                {bar.pendingPaymentsCount} Pending UTR
                              </span>
                            )}
                            {bar.city && (
                              <span className="rounded-full border border-line/15 bg-tint/[0.05] px-2.5 py-0.5 text-[11px] font-semibold text-content/70">
                                {bar.city}
                              </span>
                            )}
                          </div>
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
                        {bar.ownerPhone && (
                          <div className="flex items-center gap-2 text-content/70">
                            <svg className="h-4 w-4 shrink-0 text-content/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                            </svg>
                            <span className="truncate">{bar.ownerPhone}</span>
                          </div>
                        )}
                        {bar.ownerEmail && (
                          <div className="flex items-center gap-2 text-content/70">
                            <svg className="h-4 w-4 shrink-0 text-content/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <rect width="20" height="16" x="2" y="4" rx="2" />
                              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                            </svg>
                            <span className="truncate">{bar.ownerEmail}</span>
                          </div>
                        )}
                      </div>

                      {/* Quick Copy URLs */}
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => copyText(`cust-${bar.id}`, origin)}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-line/15 bg-tint/[0.04] px-2.5 py-2 text-[11px] font-semibold text-content/80 transition hover:bg-tint/10"
                        >
                          {copiedKey === `cust-${bar.id}` ? '✓ Copied URL' : 'Copy Bar URL'}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText(`staff-${bar.id}`, `${origin}/staff/login`)}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-line/15 bg-tint/[0.04] px-2.5 py-2 text-[11px] font-semibold text-content/80 transition hover:bg-tint/10"
                        >
                          {copiedKey === `staff-${bar.id}` ? '✓ Copied Staff' : 'Copy Staff Login'}
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2">
                      <div className="col-span-3 grid grid-cols-2 gap-2">
                        <button type="button" className="btn-ghost !min-h-[44px] !rounded-xl !text-sm"
                          aria-label={`Show QR code for ${bar.name}`} onClick={() => setQrBar(bar)}>
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h-2zM21 15v6h-6M3 12h6M12 3v6M12 15v6" />
                          </svg>
                          QR Code
                        </button>
                        <button type="button" className="btn-ghost !min-h-[44px] !rounded-xl !text-sm"
                          disabled={busy} onClick={() => run(() => openBarPayments(bar))}>
                          💳 Payments
                        </button>
                      </div>
                      <button
                        disabled={busy || !bar.enabled}
                        className="btn-primary col-span-3 !min-h-[44px] !rounded-xl !text-sm"
                        onClick={() => access(bar)}
                      >
                        <span>Login as Bar Admin</span>
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M7 17 17 7" />
                          <path d="M7 7h10v10" />
                        </svg>
                      </button>
                      <button
                        className="btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs hover:!border-accent/40 hover:!bg-accent/10 hover:!text-accent"
                        disabled={busy}
                        onClick={() => {
                          setEdit(bar.id);
                          setForm({
                            ...empty,
                            ...bar,
                            paymentEnabled: bar.paymentEnabled !== false,
                            freeUntil: toDateInput(bar.freeUntil),
                            nextDueDate: toDateInput(bar.nextDueDate),
                            planNote: bar.planNote || '',
                          });
                          setError('');
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs hover:!border-amber-glow/40 hover:!bg-amber-glow/10 hover:!text-amber-glow"
                        disabled={busy}
                        onClick={() => {
                          setPinReset({ bar, pin: '' });
                          setError('');
                        }}
                      >
                        Reset PIN
                      </button>
                      <button
                        className={`btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs ${bar.enabled ? 'hover:!border-rose-glow/40 hover:!bg-rose-glow/10 hover:!text-rose-glow' : 'hover:!border-mint/40 hover:!bg-mint/10 hover:!text-mint'}`}
                        disabled={busy}
                        onClick={() => setToggle(bar)}
                      >
                        {bar.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </article>
                );
              })}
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
                  {bars.length ? 'Try a different bar name, city, phone, or URL.' : 'Onboard your first bar to create its dedicated workspace.'}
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
          </>
        ) : tab === 'payments' ? (
          <section className="space-y-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">SaaS Payment Settings</h2>
                <p className="mt-1 text-sm text-content/65">
                  Manage common bank accounts and UPI IDs shown to Bar Admins for subscription payments.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  className="btn-ghost !min-h-[44px] !w-auto !rounded-xl !border-amber-500/40 !bg-amber-500/10 !px-4 !text-sm !font-bold !text-amber-700 hover:!bg-amber-500/20 dark:!text-amber-300"
                  onClick={() => {
                    setError('');
                    setPlanSheet({ mode: 'create', name: 'Monthly', interval: 'MONTHLY', priceRupees: '999', gstRate: '18', highlight: '', active: true, sortOrder: plans.length });
                  }}
                >
                  + Add Plan
                </button>
                <button
                  type="button"
                  className={`${greenBtn} !min-h-[44px] !w-auto !px-4 !text-sm`}
                  onClick={() => {
                    setError('');
                    setBankSheet({ mode: 'create', accountHolder: '', bankName: '', accountNumber: '', ifsc: '', branch: '', accountType: 'Current', active: true });
                  }}
                >
                  + Add Bank Account
                </button>
                <button
                  type="button"
                  className="btn-primary !min-h-[44px] !w-auto !px-4 !text-sm"
                  onClick={() => {
                    setError('');
                    setUpiSheet({ mode: 'create', label: '', upiId: '', payeeName: '', active: true });
                  }}
                >
                  + Add UPI ID
                </button>
              </div>
            </div>

            {paymentSettingsLoading && bankAccounts.length === 0 && upiIds.length === 0 ? (
              <div className="glass flex items-center justify-center gap-3 rounded-3xl border border-line/15 p-12 text-sm font-semibold text-content/75">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden="true" />
                <span role="status">Loading payment settings…</span>
              </div>
            ) : (
            <div className="space-y-8">
            {/* Subscription Plans */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-widest text-content/60">
                  Subscription Plans ({plans.length})
                </h3>
              </div>
              {plans.length === 0 ? (
                <div className="glass rounded-3xl border border-line/15 p-6 text-center text-sm text-content/65">
                  No subscription plans added yet. Click <span className="font-semibold text-amber-600 dark:text-amber-300">+ Add Plan</span> to configure Monthly / Yearly pricing.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {plans.map((p) => {
                    const baseRupees = p.pricePaise / 100;
                    const gst = Number(p.gstRate || 0);
                    const totalRupees = baseRupees * (1 + gst / 100);
                    return (
                      <article key={p.id} className="glass flex flex-col justify-between rounded-3xl border border-line/15 p-5">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                  {p.name}
                                </span>
                                {p.highlight && (
                                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-200">
                                    {p.highlight}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-baseline gap-1.5">
                                <span className="font-display text-2xl font-extrabold">₹{baseRupees.toLocaleString('en-IN')}</span>
                                {gst > 0 && <span className="text-sm font-bold text-content/70">+ GST ({gst}%)</span>}
                              </div>
                              <p className="mt-1 text-sm font-bold text-content/85">
                                Total: ₹{totalRupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </p>
                              <p className="mt-0.5 text-xs text-content/60">
                                {p.interval === 'YEARLY' ? 'Billed Yearly (12 months)' : 'Billed Monthly (1 month)'}
                              </p>
                            </div>
                            <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${p.active ? 'bg-mint/15 text-mint' : 'bg-rose-glow/15 text-rose-glow'}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${p.active ? 'bg-mint' : 'bg-rose-glow'}`} aria-hidden="true" />
                              {p.active ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                        </div>
                        <div className="mt-4 grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            className={`btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs whitespace-nowrap ${
                              p.active
                                ? 'hover:!border-rose-glow/40 hover:!bg-rose-glow/10 hover:!text-rose-glow'
                                : 'hover:!border-emerald-500/40 hover:!bg-emerald-500/10 hover:!text-emerald-600 dark:hover:!text-emerald-300'
                            }`}
                            onClick={() => run(async () => {
                              await api(`/payment-settings/plans/${p.id}`, 'PATCH', { active: !p.active });
                              await loadPaymentSettings();
                              flashNotice(`${p.name} marked ${p.active ? 'inactive' : 'active'}.`);
                            })}
                          >
                            {p.active ? 'Set Inactive' : 'Set Active'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs"
                            onClick={() => {
                              setError('');
                              setPlanSheet({
                                mode: 'edit',
                                id: p.id,
                                name: p.name,
                                interval: p.interval,
                                priceRupees: String(p.pricePaise / 100),
                                gstRate: String(p.gstRate ?? 18),
                                highlight: p.highlight || '',
                                active: p.active,
                                sortOrder: p.sortOrder ?? 0,
                              });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs hover:!border-rose-glow/40 hover:!bg-rose-glow/10 hover:!text-rose-glow"
                            onClick={() => run(async () => {
                              await api(`/payment-settings/plans/${p.id}`, 'DELETE');
                              await loadPaymentSettings();
                              flashNotice('Plan removed.');
                            })}
                          >
                            Delete
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">
              {/* Bank Accounts */}
              <div className="flex flex-col space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-content/60">
                    Bank Accounts ({bankAccounts.length})
                  </h3>
                </div>
                {bankAccounts.length === 0 ? (
                  <div className="glass flex-1 rounded-3xl border border-line/15 p-8 text-center text-sm text-content/65">
                    No bank accounts added yet. Click <span className="font-semibold text-mint">+ Add Bank Account</span> to add one.
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col gap-4">
                    {bankAccounts.map((b) => (
                      <article key={b.id} className="glass flex flex-1 flex-col justify-between rounded-3xl border border-line/15 p-5">
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h4 className="font-display text-lg font-extrabold">{b.bankName}</h4>
                              <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">{b.accountHolder} · {b.accountType}</p>
                            </div>
                            <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${b.active ? 'bg-mint/15 text-mint' : 'bg-rose-glow/15 text-rose-glow'}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${b.active ? 'bg-mint' : 'bg-rose-glow'}`} aria-hidden="true" />
                              {b.active ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                          <div className="mt-4 divide-y divide-line/10 rounded-2xl border border-line/10 bg-tint/[0.03] px-3.5 text-xs">
                            <div className="flex items-center justify-between gap-3 py-2.5"><span className="text-content/60">Account Holder</span><strong className="text-right">{b.accountHolder}</strong></div>
                            <div className="flex items-center justify-between gap-3 py-2.5"><span className="text-content/60">Account No</span><strong className="font-mono">{b.accountNumber}</strong></div>
                            <div className="flex items-center justify-between gap-3 py-2.5"><span className="text-content/60">IFSC Code</span><strong className="font-mono">{b.ifsc}</strong></div>
                            {b.branch && <div className="flex items-center justify-between gap-3 py-2.5"><span className="text-content/60">Branch</span><strong className="text-right">{b.branch}</strong></div>}
                          </div>
                        </div>
                        <div className="mt-4 grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            className={`btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs whitespace-nowrap ${
                              b.active
                                ? 'hover:!border-rose-glow/40 hover:!bg-rose-glow/10 hover:!text-rose-glow'
                                : 'hover:!border-emerald-500/40 hover:!bg-emerald-500/10 hover:!text-emerald-600 dark:hover:!text-emerald-300'
                            }`}
                            onClick={() => run(async () => {
                              await api(`/payment-settings/banks/${b.id}`, 'PATCH', { active: !b.active });
                              await loadPaymentSettings();
                              flashNotice(`${b.bankName} marked ${b.active ? 'inactive' : 'active'}.`);
                            })}
                          >
                            {b.active ? 'Set Inactive' : 'Set Active'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs"
                            onClick={() => { setError(''); setBankSheet({ mode: 'edit', ...b }); }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs hover:!border-rose-glow/40 hover:!bg-rose-glow/10 hover:!text-rose-glow"
                            onClick={() => run(async () => {
                              await api(`/payment-settings/banks/${b.id}`, 'DELETE');
                              await loadPaymentSettings();
                              flashNotice('Bank account removed.');
                            })}
                          >
                            Delete
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {/* UPI IDs */}
              <div className="flex flex-col space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-content/60">
                    UPI IDs &amp; Scanner Codes ({upiIds.length})
                  </h3>
                </div>
                {upiIds.length === 0 ? (
                  <div className="glass flex-1 rounded-3xl border border-line/15 p-8 text-center text-sm text-content/65">
                    No UPI IDs added yet. Click <span className="font-semibold text-accent">+ Add UPI ID</span> to add one.
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col gap-4">
                    {upiIds.map((u) => {
                      const qrCenterName = u.payeeName || u.label || 'SmartSip';
                      return (
                      <article key={u.id} className="glass flex flex-1 flex-col justify-between rounded-3xl border border-line/15 p-5">
                        <div className="flex flex-1 flex-col justify-between gap-4 sm:flex-row sm:items-center">
                          {/* Left: UPI Info */}
                          <div className="min-w-0 flex-1 space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="truncate font-display text-lg font-extrabold">{u.label || 'Platform UPI'}</h4>
                              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${u.active ? 'bg-mint/15 text-mint' : 'bg-rose-glow/15 text-rose-glow'}`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${u.active ? 'bg-mint' : 'bg-rose-glow'}`} aria-hidden="true" />
                                {u.active ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            <div className="divide-y divide-line/10 rounded-2xl border border-line/10 bg-tint/[0.03] px-3.5 text-xs">
                              <div className="flex items-center justify-between gap-2 py-2.5">
                                <span className="text-content/60">UPI ID</span>
                                <strong className="truncate font-mono text-accent">{u.upiId}</strong>
                              </div>
                              {u.payeeName && (
                                <div className="flex items-center justify-between gap-2 py-2.5">
                                  <span className="text-content/60">Payee</span>
                                  <strong className="truncate text-right text-violet-700 dark:text-violet-300">{u.payeeName}</strong>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Right: QR Code with centered white round name badge */}
                          <div className="relative mx-auto shrink-0 rounded-2xl border border-line/10 bg-white p-3 shadow-sm sm:mx-0">
                            <QRCodeSVG
                              value={`upi://pay?pa=${encodeURIComponent(u.upiId)}&pn=${encodeURIComponent(qrCenterName)}&cu=INR`}
                              size={140}
                              level="H"
                            />
                            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-slate-900 shadow-md whitespace-nowrap max-w-[96px] truncate">
                              {qrCenterName}
                            </div>
                          </div>
                        </div>
                        <div className="mt-4 grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            className={`btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs whitespace-nowrap ${
                              u.active
                                ? 'hover:!border-rose-glow/40 hover:!bg-rose-glow/10 hover:!text-rose-glow'
                                : 'hover:!border-emerald-500/40 hover:!bg-emerald-500/10 hover:!text-emerald-600 dark:hover:!text-emerald-300'
                            }`}
                            onClick={() => run(async () => {
                              await api(`/payment-settings/upis/${u.id}`, 'PATCH', { active: !u.active });
                              await loadPaymentSettings();
                              flashNotice(`${u.upiId} marked ${u.active ? 'inactive' : 'active'}.`);
                            })}
                          >
                            {u.active ? 'Set Inactive' : 'Set Active'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs"
                            onClick={() => { setError(''); setUpiSheet({ mode: 'edit', ...u }); }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="btn-ghost !min-h-[40px] !rounded-xl !px-2 !text-xs hover:!border-rose-glow/40 hover:!bg-rose-glow/10 hover:!text-rose-glow"
                            onClick={() => run(async () => {
                              await api(`/payment-settings/upis/${u.id}`, 'DELETE');
                              await loadPaymentSettings();
                              flashNotice('UPI ID removed.');
                            })}
                          >
                            Delete
                          </button>
                        </div>
                      </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            </div>
            )}
          </section>
        ) : (
          /* Superadmin Team Tab */
          <section className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Superadmin Team</h2>
                <p className="mt-1 text-sm text-content/65">
                  Add team members who can onboard and manage bars on SmartSip.
                </p>
              </div>
              <button
                className={`${greenBtn} !min-h-[48px] !rounded-2xl sm:!w-auto sm:!px-6`}
                onClick={() => {
                  setError('');
                  setAdminSheet({ mode: 'create', username: '', password: '' });
                }}
              >
                ＋ Add superadmin
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {admins.map((a) => {
                const isSelf = a.id === user.id || a.username === user.username;
                return (
                  <article key={a.id} className="glass flex flex-col justify-between rounded-3xl border border-line/15 p-5">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-accent/20 bg-accent/10 font-display text-base font-extrabold text-accent">
                            {a.username[0]?.toUpperCase()}
                          </span>
                          <div>
                            <h3 className="font-display text-base font-bold">
                              {a.username} {isSelf && <span className="ml-1 text-xs font-semibold text-accent">(You)</span>}
                            </h3>
                            <span className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${a.active ? 'bg-mint/15 text-mint' : 'bg-rose-glow/15 text-rose-glow'}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${a.active ? 'bg-mint' : 'bg-rose-glow'}`} aria-hidden="true" />
                              {a.active ? 'Active' : 'Disabled'}
                            </span>
                          </div>
                        </div>
                      </div>
                      {a.createdAt && (
                        <p className="mt-3 text-xs text-content/55">
                          Added {new Date(a.createdAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        className="btn-ghost !min-h-[40px] !rounded-xl !text-xs"
                        onClick={() => {
                          setError('');
                          setAdminSheet({ mode: 'reset', admin: a, username: a.username, password: '' });
                        }}
                      >
                        Reset password
                      </button>
                      <button
                        type="button"
                        disabled={busy || isSelf}
                        className="btn-ghost !min-h-[40px] !rounded-xl !text-xs disabled:opacity-40"
                        onClick={() =>
                          run(async () => {
                            await api(`/admins/${a.id}`, 'PATCH', { active: !a.active });
                            await loadAdmins();
                            flashNotice(`${a.username} ${a.active ? 'disabled' : 'enabled'}.`);
                          })
                        }
                      >
                        {a.active ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {qrBar && <BarQrSheet key={qrBar.id} bar={qrBar} origin={barOrigin(qrBar.hostname)} onClose={() => setQrBar(null)} />}

        {/* Onboard / Edit Bar Sheet */}
        <Sheet
          open={!!form}
          onClose={() => { if (!busy) setForm(null); }}
          title={edit ? 'Edit bar details' : 'Onboard a new bar'}
          footer={
            <button
              type="submit"
              form="onboard-bar"
              className={edit ? 'btn-primary !min-h-[50px]' : `${greenBtn} !min-h-[50px]`}
              disabled={busy}
            >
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
                  const payload = edit
                    ? {
                        name: form.name,
                        logo: form.logo,
                        ownerPhone: form.ownerPhone || '',
                        ownerEmail: form.ownerEmail || '',
                        city: form.city || '',
                        paymentEnabled: form.paymentEnabled !== false,
                        freeUntil: form.paymentEnabled !== false ? null : (form.freeUntil || null),
                        nextDueDate: form.paymentEnabled !== false ? (form.nextDueDate || null) : null,
                        planNote: form.planNote || '',
                      }
                    : {
                        ...form,
                        paymentEnabled: form.paymentEnabled !== false,
                        freeUntil: form.paymentEnabled !== false ? null : (form.freeUntil || null),
                        nextDueDate: form.paymentEnabled !== false ? (form.nextDueDate || null) : null,
                        planNote: form.planNote || '',
                      };
                  await api(edit ? `/bars/${edit}` : '/bars', edit ? 'PATCH' : 'POST', payload);
                  setForm(null);
                  await load();
                  flashNotice(edit ? 'Bar details updated.' : 'New bar workspace created.');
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

              <div className="space-y-4 rounded-2xl border border-line/15 bg-tint/[0.03] p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-content/60">Contact (Optional)</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">
                    Contact Phone
                    <input
                      type="tel"
                      maxLength={30}
                      placeholder="e.g. +91 98765 43210"
                      className="input mt-1.5 !min-h-[46px] !text-sm"
                      value={form.ownerPhone}
                      onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    City / Location
                    <input
                      maxLength={80}
                      placeholder="e.g. Chennai"
                      className="input mt-1.5 !min-h-[46px] !text-sm"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </label>
                </div>
                <label className="block text-sm font-semibold">
                  Contact Email
                  <input
                    type="email"
                    maxLength={120}
                    placeholder="contact@barname.com"
                    className="input mt-1.5 !min-h-[46px] !text-sm"
                    value={form.ownerEmail}
                    onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-2xl border border-line/15 bg-tint/[0.03] p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-content/60">Billing &amp; Free Trial</h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, paymentEnabled: true, freeUntil: '' })}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${form.paymentEnabled !== false ? 'border-accent bg-accent/15 text-accent' : 'border-line/15 text-content/70'}`}
                  >
                    Payment Enabled
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, paymentEnabled: false, freeUntil: form.freeUntil || addMonthsIsoDate(1) })}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${form.paymentEnabled === false ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'border-line/15 text-content/70'}`}
                  >
                    Free Trial
                  </button>
                </div>
                {form.paymentEnabled !== false && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setForm({ ...form, nextDueDate: addMonthsIsoDate(1) })} className="rounded-lg border border-line/15 bg-tint/[0.05] px-2.5 py-1.5 text-xs font-semibold hover:bg-tint/10">Due in 1 Month</button>
                      <button type="button" onClick={() => setForm({ ...form, nextDueDate: addMonthsIsoDate(3) })} className="rounded-lg border border-line/15 bg-tint/[0.05] px-2.5 py-1.5 text-xs font-semibold hover:bg-tint/10">Due in 3 Months</button>
                      <button type="button" onClick={() => setForm({ ...form, nextDueDate: '' })} className="rounded-lg border border-line/15 bg-tint/[0.05] px-2.5 py-1.5 text-xs font-semibold hover:bg-tint/10">Clear Due Date</button>
                    </div>
                    <label className="block text-sm font-semibold">
                      Next Due Date (7-day grace after this date)
                      <input
                        type="date"
                        className="input mt-1.5 !min-h-[44px] !text-sm"
                        value={form.nextDueDate || ''}
                        onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })}
                      />
                    </label>
                  </div>
                )}
                {form.paymentEnabled === false && (
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setForm({ ...form, freeUntil: addMonthsIsoDate(1), planNote: form.planNote || '1 month free trial' })} className="rounded-lg border border-line/15 bg-tint/[0.05] px-2.5 py-1.5 text-xs font-semibold hover:bg-tint/10">+1 Month Free</button>
                      <button type="button" onClick={() => setForm({ ...form, freeUntil: addMonthsIsoDate(2), planNote: form.planNote || '2 months free trial' })} className="rounded-lg border border-line/15 bg-tint/[0.05] px-2.5 py-1.5 text-xs font-semibold hover:bg-tint/10">+2 Months Free</button>
                      <button type="button" onClick={() => setForm({ ...form, freeUntil: '' })} className="rounded-lg border border-line/15 bg-tint/[0.05] px-2.5 py-1.5 text-xs font-semibold hover:bg-tint/10">No Expiry</button>
                    </div>
                    <label className="block text-sm font-semibold">
                      Free Until (Optional)
                      <input
                        type="date"
                        className="input mt-1.5 !min-h-[44px] !text-sm"
                        value={form.freeUntil || ''}
                        onChange={(e) => setForm({ ...form, freeUntil: e.target.value })}
                      />
                    </label>
                  </div>
                )}
                <label className="block text-sm font-semibold">
                  Plan Note (Optional)
                  <input
                    maxLength={160}
                    placeholder="e.g. 2 months free testing"
                    className="input mt-1.5 !min-h-[44px] !text-sm"
                    value={form.planNote || ''}
                    onChange={(e) => setForm({ ...form, planNote: e.target.value })}
                  />
                </label>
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

        {/* Reset Bar Admin PIN Sheet */}
        <Sheet
          open={!!pinReset}
          onClose={() => { if (!busy) setPinReset(null); }}
          title={pinReset && `Reset PIN for ${pinReset.bar.name}`}
          footer={
            <button type="submit" form="reset-bar-pin" className="btn-primary !min-h-[50px]" disabled={busy || pinReset?.pin.length !== 4}>
              {busy ? 'Resetting…' : 'Update 4-digit PIN'}
            </button>
          }
        >
          {pinReset && (
            <form
              id="reset-bar-pin"
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await api(`/bars/${pinReset.bar.id}/reset-pin`, 'POST', { pin: pinReset.pin });
                  const barName = pinReset.bar.name;
                  setPinReset(null);
                  flashNotice(`Admin PIN reset for ${barName}.`);
                });
              }}
            >
              <p className="text-sm text-content/70">
                Set a new 4-digit PIN for bar admin <strong>{pinReset.bar.adminName}</strong>. Existing admin sessions for this user will be signed out.
              </p>
              <label className="block text-sm font-semibold">
                New 4-digit PIN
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
                  value={pinReset.pin}
                  onChange={(e) => setPinReset({ ...pinReset, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                />
              </label>
              {error && (
                <p role="alert" className="rounded-xl border border-rose-glow/30 bg-rose-glow/10 p-3 text-sm font-semibold text-rose-glow">
                  {error}
                </p>
              )}
            </form>
          )}
        </Sheet>

        {/* Change Own Superadmin Password Sheet */}
        <Sheet
          open={pwSheet}
          onClose={() => { if (!busy) setPwSheet(false); }}
          title="Change superadmin password"
          footer={
            <button type="submit" form="change-platform-pw" className="btn-primary !min-h-[50px]" disabled={busy}>
              {busy ? 'Updating…' : 'Update password'}
            </button>
          }
        >
          <form
            id="change-platform-pw"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (pwForm.newPassword !== pwForm.confirmPassword) {
                setError('New passwords do not match.');
                return;
              }
              run(async () => {
                await api('/change-password', 'POST', {
                  currentPassword: pwForm.currentPassword,
                  newPassword: pwForm.newPassword,
                });
                setPwSheet(false);
                flashNotice('Superadmin password updated.');
              });
            }}
          >
            <label className="block text-sm font-semibold">
              Current password
              <input
                required
                type="password"
                autoComplete="current-password"
                className="input mt-1.5 !min-h-[48px] !text-base"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              />
            </label>
            <label className="block text-sm font-semibold">
              New password
              <input
                required
                type="password"
                minLength={16}
                maxLength={72}
                autoComplete="new-password"
                className="input mt-1.5 !min-h-[48px] !text-base"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              />
              <span className="mt-1 block text-xs font-normal text-content/55">Minimum 16 characters (max 72 bytes).</span>
            </label>
            <label className="block text-sm font-semibold">
              Confirm new password
              <input
                required
                type="password"
                minLength={16}
                maxLength={72}
                autoComplete="new-password"
                className="input mt-1.5 !min-h-[48px] !text-base"
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
              />
            </label>
            {error && (
              <p role="alert" className="rounded-xl border border-rose-glow/30 bg-rose-glow/10 p-3 text-sm font-semibold text-rose-glow">
                {error}
              </p>
            )}
          </form>
        </Sheet>

        {/* Add / Reset Superadmin Team Member Sheet */}
        <Sheet
          open={!!adminSheet}
          onClose={() => { if (!busy) setAdminSheet(null); }}
          title={adminSheet?.mode === 'create' ? 'Add superadmin' : `Reset password for ${adminSheet?.username}`}
          footer={
            <button
              type="submit"
              form="platform-admin-form"
              className={adminSheet?.mode === 'create' ? `${greenBtn} !min-h-[50px]` : 'btn-primary !min-h-[50px]'}
              disabled={busy}
            >
              {busy ? 'Saving…' : adminSheet?.mode === 'create' ? 'Create superadmin' : 'Reset password'}
            </button>
          }
        >
          {adminSheet && (
            <form
              id="platform-admin-form"
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  if (adminSheet.mode === 'create') {
                    await api('/admins', 'POST', { username: adminSheet.username, password: adminSheet.password });
                    flashNotice(`Superadmin ${adminSheet.username} added.`);
                  } else {
                    await api(`/admins/${adminSheet.admin.id}`, 'PATCH', { password: adminSheet.password });
                    flashNotice(`Password reset for ${adminSheet.username}.`);
                  }
                  setAdminSheet(null);
                  await loadAdmins();
                });
              }}
            >
              {adminSheet.mode === 'create' && (
                <label className="block text-sm font-semibold">
                  Username
                  <input
                    required
                    maxLength={80}
                    autoComplete="off"
                    placeholder="e.g. ops-admin"
                    className="input mt-1.5 !min-h-[48px] !text-base"
                    value={adminSheet.username}
                    onChange={(e) => setAdminSheet({ ...adminSheet, username: e.target.value })}
                  />
                </label>
              )}
              <label className="block text-sm font-semibold">
                Password
                <input
                  required
                  type="password"
                  minLength={16}
                  maxLength={72}
                  autoComplete="new-password"
                  className="input mt-1.5 !min-h-[48px] !text-base"
                  value={adminSheet.password}
                  onChange={(e) => setAdminSheet({ ...adminSheet, password: e.target.value })}
                />
                <span className="mt-1 block text-xs font-normal text-content/55">Minimum 16 characters (max 72 bytes).</span>
              </label>
              {error && (
                <p role="alert" className="rounded-xl border border-rose-glow/30 bg-rose-glow/10 p-3 text-sm font-semibold text-rose-glow">
                  {error}
                </p>
              )}
            </form>
          )}
        </Sheet>

        {/* Subscription Plan Modal */}
        <Sheet
          open={!!planSheet}
          onClose={() => { if (!busy) setPlanSheet(null); }}
          title={planSheet?.mode === 'edit' ? 'Edit Subscription Plan' : 'Add Subscription Plan'}
          footer={
            <button type="submit" form="plan-form" className="btn-primary !min-h-[48px]" disabled={busy}>
              {busy ? 'Saving…' : 'Save Plan'}
            </button>
          }
        >
          {planSheet && (
            <form
              id="plan-form"
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const rupeesVal = Number(planSheet.priceRupees);
                const gstVal = Number(planSheet.gstRate || 0);
                if (!Number.isFinite(rupeesVal) || rupeesVal < 1) {
                  setError('Enter a valid base price in ₹.');
                  return;
                }
                run(async () => {
                  const payload = {
                    name: planSheet.name.trim(),
                    interval: planSheet.interval,
                    pricePaise: Math.round(rupeesVal * 100),
                    gstRate: Number.isFinite(gstVal) ? gstVal : 18,
                    highlight: (planSheet.highlight || '').trim(),
                    active: planSheet.active !== false,
                    sortOrder: Number(planSheet.sortOrder || 0),
                  };
                  if (planSheet.mode === 'edit') await api(`/payment-settings/plans/${planSheet.id}`, 'PATCH', payload);
                  else await api('/payment-settings/plans', 'POST', payload);
                  setPlanSheet(null);
                  await loadPaymentSettings();
                  flashNotice('Subscription plan saved.');
                });
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold">Plan Name
                  <input
                    required
                    className="input mt-1.5 !min-h-[46px]"
                    placeholder="e.g. Monthly"
                    value={planSheet.name}
                    onChange={(e) => setPlanSheet({ ...planSheet, name: e.target.value })}
                  />
                </label>
                <label className="block text-sm font-semibold">Billing Cycle
                  <select
                    className="input mt-1.5 !min-h-[46px]"
                    value={planSheet.interval}
                    onChange={(e) => setPlanSheet({ ...planSheet, interval: e.target.value })}
                  >
                    <option value="MONTHLY">Monthly (1 month)</option>
                    <option value="YEARLY">Yearly (12 months)</option>
                  </select>
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold">Base Price (₹)
                  <input
                    required
                    type="number"
                    min="1"
                    step="0.01"
                    className="input mt-1.5 !min-h-[46px]"
                    placeholder="e.g. 999"
                    value={planSheet.priceRupees}
                    onChange={(e) => setPlanSheet({ ...planSheet, priceRupees: e.target.value })}
                  />
                </label>
                <label className="block text-sm font-semibold">GST (%)
                  <input
                    required
                    type="number"
                    min="0"
                    max="50"
                    step="0.01"
                    className="input mt-1.5 !min-h-[46px]"
                    value={planSheet.gstRate}
                    onChange={(e) => setPlanSheet({ ...planSheet, gstRate: e.target.value })}
                  />
                </label>
              </div>
              <label className="block text-sm font-semibold">Benefit / Offer Badge (Optional)
                <input
                  maxLength={40}
                  className="input mt-1.5 !min-h-[46px]"
                  placeholder="e.g. 2 Months Free or Save ₹2,000"
                  value={planSheet.highlight || ''}
                  onChange={(e) => setPlanSheet({ ...planSheet, highlight: e.target.value })}
                />
              </label>
              {Number(planSheet.priceRupees) > 0 && (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-800 dark:text-emerald-200">
                  Total payable with {Number(planSheet.gstRate || 0)}% GST: ₹
                  {(Number(planSheet.priceRupees) * (1 + Number(planSheet.gstRate || 0) / 100)).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              )}
              <label className="flex items-center gap-2.5 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={planSheet.active !== false}
                  onChange={(e) => setPlanSheet({ ...planSheet, active: e.target.checked })}
                />
                Active (visible to Bar Admins)
              </label>
              {error && <p role="alert" className="rounded-xl border border-rose-glow/30 bg-rose-glow/10 p-3 text-sm font-semibold text-rose-glow">{error}</p>}
            </form>
          )}
        </Sheet>

        {/* Bank Account Modal */}
        <Sheet
          open={!!bankSheet}
          onClose={() => { if (!busy) setBankSheet(null); }}
          title={bankSheet?.mode === 'edit' ? 'Edit Bank Account' : 'Add Bank Account'}
          footer={
            <button type="submit" form="bank-form" className="btn-primary !min-h-[48px]" disabled={busy}>
              {busy ? 'Saving…' : 'Save Bank Account'}
            </button>
          }
        >
          {bankSheet && (
            <form
              id="bank-form"
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const payload = {
                    accountHolder: bankSheet.accountHolder,
                    bankName: bankSheet.bankName,
                    accountNumber: bankSheet.accountNumber,
                    ifsc: bankSheet.ifsc,
                    branch: bankSheet.branch || '',
                    accountType: bankSheet.accountType || 'Current',
                    active: bankSheet.active !== false,
                  };
                  await api(
                    bankSheet.mode === 'edit' ? `/payment-settings/banks/${bankSheet.id}` : '/payment-settings/banks',
                    bankSheet.mode === 'edit' ? 'PATCH' : 'POST',
                    payload
                  );
                  setBankSheet(null);
                  await loadPaymentSettings();
                  flashNotice('Bank account saved.');
                });
              }}
            >
              <label className="block text-sm font-semibold">Account Holder Name
                <input required className="input mt-1.5 !min-h-[46px]" value={bankSheet.accountHolder} onChange={(e) => setBankSheet({ ...bankSheet, accountHolder: e.target.value })} />
              </label>
              <label className="block text-sm font-semibold">Bank Name
                <input required className="input mt-1.5 !min-h-[46px]" placeholder="e.g. HDFC Bank" value={bankSheet.bankName} onChange={(e) => setBankSheet({ ...bankSheet, bankName: e.target.value })} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold">Account Number
                  <input required className="input mt-1.5 !min-h-[46px]" value={bankSheet.accountNumber} onChange={(e) => setBankSheet({ ...bankSheet, accountNumber: e.target.value })} />
                </label>
                <label className="block text-sm font-semibold">IFSC Code
                  <input required className="input mt-1.5 !min-h-[46px] uppercase" value={bankSheet.ifsc} onChange={(e) => setBankSheet({ ...bankSheet, ifsc: e.target.value.toUpperCase() })} />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold">Branch (Optional)
                  <input className="input mt-1.5 !min-h-[46px]" value={bankSheet.branch || ''} onChange={(e) => setBankSheet({ ...bankSheet, branch: e.target.value })} />
                </label>
                <label className="block text-sm font-semibold">Account Type
                  <select className="input mt-1.5 !min-h-[46px]" value={bankSheet.accountType || 'Current'} onChange={(e) => setBankSheet({ ...bankSheet, accountType: e.target.value })}>
                    <option value="Current">Current</option>
                    <option value="Savings">Savings</option>
                  </select>
                </label>
              </div>
              <label className="flex items-center gap-2.5 text-sm font-semibold">
                <input type="checkbox" checked={bankSheet.active !== false} onChange={(e) => setBankSheet({ ...bankSheet, active: e.target.checked })} />
                Active (visible to Bar Admins)
              </label>
              {error && <p role="alert" className="rounded-xl border border-rose-glow/30 bg-rose-glow/10 p-3 text-sm font-semibold text-rose-glow">{error}</p>}
            </form>
          )}
        </Sheet>

        {/* UPI ID Modal */}
        <Sheet
          open={!!upiSheet}
          onClose={() => { if (!busy) setUpiSheet(null); }}
          title={upiSheet?.mode === 'edit' ? 'Edit UPI ID' : 'Add UPI ID'}
          footer={
            <button type="submit" form="upi-form" className="btn-primary !min-h-[48px]" disabled={busy}>
              {busy ? 'Saving…' : 'Save UPI ID'}
            </button>
          }
        >
          {upiSheet && (
            <form
              id="upi-form"
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const payload = {
                    label: upiSheet.label || '',
                    upiId: upiSheet.upiId,
                    payeeName: upiSheet.payeeName || '',
                    active: upiSheet.active !== false,
                  };
                  await api(
                    upiSheet.mode === 'edit' ? `/payment-settings/upis/${upiSheet.id}` : '/payment-settings/upis',
                    upiSheet.mode === 'edit' ? 'PATCH' : 'POST',
                    payload
                  );
                  setUpiSheet(null);
                  await loadPaymentSettings();
                  flashNotice('UPI ID saved.');
                });
              }}
            >
              <label className="block text-sm font-semibold">Label (Optional)
                <input className="input mt-1.5 !min-h-[46px]" placeholder="e.g. Primary Business UPI" value={upiSheet.label || ''} onChange={(e) => setUpiSheet({ ...upiSheet, label: e.target.value })} />
              </label>
              <label className="block text-sm font-semibold">UPI ID
                <input required className="input mt-1.5 !min-h-[46px]" placeholder="e.g. oclock@okicici" value={upiSheet.upiId} onChange={(e) => setUpiSheet({ ...upiSheet, upiId: e.target.value })} />
              </label>
              <label className="block text-sm font-semibold">Payee / Company Name (Optional)
                <input className="input mt-1.5 !min-h-[46px]" placeholder="e.g. O Clock Software" value={upiSheet.payeeName || ''} onChange={(e) => setUpiSheet({ ...upiSheet, payeeName: e.target.value })} />
              </label>
              <label className="flex items-center gap-2.5 text-sm font-semibold">
                <input type="checkbox" checked={upiSheet.active !== false} onChange={(e) => setUpiSheet({ ...upiSheet, active: e.target.checked })} />
                Active (visible to Bar Admins)
              </label>
              {error && <p role="alert" className="rounded-xl border border-rose-glow/30 bg-rose-glow/10 p-3 text-sm font-semibold text-rose-glow">{error}</p>}
            </form>
          )}
        </Sheet>

        {/* Manual Bar Payment & Free Trial Sheet */}
        <Sheet
          open={!!paymentSheet}
          onClose={() => { if (!busy) setPaymentSheet(null); }}
          title={paymentSheet ? `Billing · ${paymentSheet.bar.name}` : 'Billing'}
        >
          {paymentSheet && (
            <div className="space-y-4">
              {/* Current Status Summary */}
              <div className="rounded-2xl border border-line/15 bg-tint/[0.04] p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold uppercase tracking-wider text-content/60">Status:</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                      paymentSheet.billingStatus?.status === 'OVERDUE'
                        ? 'bg-rose-glow/15 text-rose-glow'
                        : paymentSheet.billingStatus?.status === 'GRACE_PERIOD' || paymentSheet.billingStatus?.status === 'FREE_TRIAL'
                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          : 'bg-mint/15 text-mint'
                    }`}>
                      {paymentSheet.billingStatus?.status?.replace('_', ' ') || 'ACTIVE'}
                    </span>
                  </div>
                  {paymentSheet.billingStatus?.dueDate && (
                    <span>
                      {paymentSheet.billingStatus?.status === 'FREE_TRIAL' ? 'Free until:' : 'Due:'}{' '}
                      <strong>{new Date(paymentSheet.billingStatus.dueDate).toLocaleDateString('en-GB')}</strong>
                    </span>
                  )}
                </div>
                {paymentSheet.billingStatus?.status === 'GRACE_PERIOD' && (
                  <p className="mt-1.5 font-semibold text-amber-600 dark:text-amber-300">
                    7-day grace period active ({paymentSheet.billingStatus.graceDaysLeft} day(s) left).
                  </p>
                )}
              </div>

              {/* Mode Switcher: Paid Payment vs Free Trial */}
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-line/15 bg-tint/[0.03] p-1.5">
                <button
                  type="button"
                  onClick={() => { setError(''); setPaymentSheet({ ...paymentSheet, mode: 'paid' }); }}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                    paymentSheet.mode === 'paid'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-content/70 hover:text-content'
                  }`}
                >
                  💰 Record Payment
                </button>
                <button
                  type="button"
                  onClick={() => { setError(''); setPaymentSheet({ ...paymentSheet, mode: 'free' }); }}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                    paymentSheet.mode === 'free'
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'text-content/70 hover:text-content'
                  }`}
                >
                  🎁 Give Free Trial
                </button>
              </div>

              {paymentSheet.mode === 'paid' ? (
                <form
                  className="space-y-3 rounded-2xl border border-line/15 bg-tint/[0.03] p-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(async () => {
                      const rupeesVal = Number(paymentSheet.amountRupees);
                      if (!Number.isFinite(rupeesVal) || rupeesVal <= 0) {
                        throw new Error('Enter a valid amount in ₹');
                      }
                      await api(`/bars/${paymentSheet.bar.id}/payments`, 'POST', {
                        amount: Math.round(rupeesVal * 100),
                        method: paymentSheet.method,
                        paidAt: paymentSheet.paidAt,
                        nextDueDate: paymentSheet.nextDueDate || null,
                        reference: paymentSheet.reference || '',
                        note: paymentSheet.note || '',
                      });
                      await Promise.all([load(), loadPendingPayments(), openBarPayments(paymentSheet.bar)]);
                      flashNotice('Payment recorded.');
                    });
                  }}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold">Amount Received (₹)
                      <input
                        required
                        type="number"
                        min="1"
                        step="0.01"
                        placeholder="e.g. 2999"
                        className="input mt-1 !min-h-[42px] !text-sm"
                        value={paymentSheet.amountRupees}
                        onChange={(e) => setPaymentSheet({ ...paymentSheet, amountRupees: e.target.value })}
                      />
                    </label>
                    <label className="block text-xs font-semibold">Payment Method
                      <select
                        className="input mt-1 !min-h-[42px] !text-sm"
                        value={paymentSheet.method}
                        onChange={(e) => setPaymentSheet({ ...paymentSheet, method: e.target.value })}
                      >
                        <option value="GPAY">GPay / UPI</option>
                        <option value="BANK_TRANSFER">Bank Transfer</option>
                        <option value="CASH">Cash</option>
                      </select>
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold">Payment Date
                      <input
                        required
                        type="date"
                        className="input mt-1 !min-h-[42px] !text-sm"
                        value={paymentSheet.paidAt}
                        onChange={(e) => setPaymentSheet({ ...paymentSheet, paidAt: e.target.value })}
                      />
                    </label>
                    <label className="block text-xs font-semibold">Next Due Date
                      <input
                        type="date"
                        className="input mt-1 !min-h-[42px] !text-sm"
                        value={paymentSheet.nextDueDate || ''}
                        onChange={(e) => setPaymentSheet({ ...paymentSheet, nextDueDate: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      [1, '+1 Month', 'border-emerald-500/35 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/20', 'border-emerald-800 bg-emerald-700 text-white shadow-sm dark:border-emerald-400 dark:bg-emerald-600'],
                      [3, '+3 Months', 'border-violet-500/35 bg-violet-500/12 text-violet-800 dark:text-violet-200 hover:bg-violet-500/20', 'border-violet-800 bg-violet-700 text-white shadow-sm dark:border-violet-400 dark:bg-violet-600'],
                      [12, '+1 Year', 'border-indigo-500/35 bg-indigo-500/12 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-500/20', 'border-indigo-900 bg-indigo-800 text-white shadow-sm dark:border-indigo-400 dark:bg-indigo-600'],
                    ].map(([months, label, idleCls, activeCls]) => {
                      const targetDate = addMonthsIsoDate(months);
                      const selected = paymentSheet.nextDueDate === targetDate;
                      return (
                        <button
                          key={months}
                          type="button"
                          onClick={() => setPaymentSheet({ ...paymentSheet, nextDueDate: targetDate })}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${selected ? activeCls : idleCls}`}
                        >
                          {selected ? `✓ ${label}` : label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold">Reference / UTR (Optional)
                      <input
                        maxLength={120}
                        placeholder="e.g. UTR / GPay Ref"
                        className="input mt-1 !min-h-[42px] !text-sm"
                        value={paymentSheet.reference}
                        onChange={(e) => setPaymentSheet({ ...paymentSheet, reference: e.target.value })}
                      />
                    </label>
                    <label className="block text-xs font-semibold">Note (Optional)
                      <input
                        maxLength={240}
                        placeholder="e.g. Dec monthly fee"
                        className="input mt-1 !min-h-[42px] !text-sm"
                        value={paymentSheet.note}
                        onChange={(e) => setPaymentSheet({ ...paymentSheet, note: e.target.value })}
                      />
                    </label>
                  </div>
                  {error && <p role="alert" className="text-xs font-semibold text-rose-glow">{error}</p>}
                  <button type="submit" disabled={busy} className={`${greenBtn} !min-h-[44px] !text-sm`}>
                    {busy ? 'Saving…' : 'Record Paid Payment'}
                  </button>
                </form>
              ) : (
                <form
                  className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(async () => {
                      await api(`/bars/${paymentSheet.bar.id}`, 'PATCH', {
                        paymentEnabled: false,
                        freeUntil: paymentSheet.freeUntil || null,
                        nextDueDate: null,
                        planNote: paymentSheet.freeNote || 'Free trial',
                      });
                      await Promise.all([load(), loadPendingPayments(), openBarPayments(paymentSheet.bar)]);
                      flashNotice('Free trial activated for this bar.');
                    });
                  }}
                >
                  <p className="text-xs text-content/75">
                    Give this bar free access for testing (₹0). No payment alerts will be shown during the free period.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      [addMonthsIsoDate(1), '+1 Month Free', '1 month free trial', 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20', 'border-amber-800 bg-amber-700 text-white shadow-sm'],
                      [addMonthsIsoDate(2), '+2 Months Free', '2 months free trial', 'border-orange-500/35 bg-orange-500/12 text-orange-800 dark:text-orange-200 hover:bg-orange-500/20', 'border-orange-800 bg-orange-700 text-white shadow-sm'],
                      ['', 'No Expiry', 'Unlimited free access', 'border-slate-400/35 bg-slate-500/10 text-slate-700 dark:text-slate-200 hover:bg-slate-500/20', 'border-slate-900 bg-slate-800 text-white shadow-sm'],
                    ].map(([targetDate, label, note, idleCls, activeCls]) => {
                      const selected = (paymentSheet.freeUntil || '') === targetDate;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setPaymentSheet({ ...paymentSheet, freeUntil: targetDate, freeNote: note })}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${selected ? activeCls : idleCls}`}
                        >
                          {selected ? `✓ ${label}` : label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold">Free Until (Optional)
                      <input
                        type="date"
                        className="input mt-1 !min-h-[42px] !text-sm"
                        value={paymentSheet.freeUntil || ''}
                        onChange={(e) => setPaymentSheet({ ...paymentSheet, freeUntil: e.target.value })}
                      />
                    </label>
                    <label className="block text-xs font-semibold">Trial Note
                      <input
                        maxLength={160}
                        placeholder="e.g. 1 month free testing"
                        className="input mt-1 !min-h-[42px] !text-sm"
                        value={paymentSheet.freeNote || ''}
                        onChange={(e) => setPaymentSheet({ ...paymentSheet, freeNote: e.target.value })}
                      />
                    </label>
                  </div>
                  {error && <p role="alert" className="text-xs font-semibold text-rose-glow">{error}</p>}
                  <button type="submit" disabled={busy} className="btn !min-h-[44px] bg-amber-500 text-sm font-bold text-white hover:bg-amber-600">
                    {busy ? 'Saving…' : 'Activate Free Trial'}
                  </button>
                </form>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-content/60">
                  Payment History ({paymentSheet.payments.length})
                </h4>
                {paymentSheet.payments.length === 0 ? (
                  <p className="rounded-2xl border border-line/10 p-4 text-center text-xs text-content/60">No payments recorded yet.</p>
                ) : (
                  <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                    {paymentSheet.payments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line/10 bg-tint/[0.03] px-3.5 py-2.5 text-xs">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 font-bold">
                            <span>₹{(p.amount / 100).toLocaleString('en-IN')} · {p.method.replace('_', ' ')}</span>
                            {p.status === 'PENDING' && (
                              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200">Pending</span>
                            )}
                            {p.status === 'REJECTED' && (
                              <span className="rounded-full bg-rose-glow/20 px-2 py-0.5 text-[10px] font-bold text-rose-glow">Rejected</span>
                            )}
                          </div>
                          <div className="text-content/65">
                            {new Date(p.paidAt).toLocaleDateString('en-GB')}
                            {p.reference ? ` · Ref: ${p.reference}` : ''}
                            {p.note ? ` · ${p.note}` : ''}
                            {p.status === 'REJECTED' && p.rejectionReason ? ` · Reason: ${p.rejectionReason}` : ''}
                          </div>
                          {p.proofImage && (
                            <button
                              type="button"
                              onClick={() => setProofPreview(p.proofImage)}
                              className="mt-0.5 text-[11px] font-bold text-accent hover:underline"
                            >
                              View Screenshot
                            </button>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {p.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                className="rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                                onClick={() => run(async () => {
                                  await api(`/bars/${paymentSheet.bar.id}/payments/${p.id}`, 'PATCH', {
                                    action: 'APPROVE',
                                    nextDueDate: paymentSheet.nextDueDate || addMonthsIsoDate(1),
                                  });
                                  await Promise.all([load(), loadPendingPayments(), openBarPayments(paymentSheet.bar)]);
                                  flashNotice('Payment approved.');
                                })}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                className="rounded-lg bg-rose-glow/15 px-2 py-1 text-[11px] font-bold text-rose-glow hover:bg-rose-glow/25"
                                onClick={() => setRejectTarget({ payment: p, reason: '' })}
                              >
                                Reject
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-glow hover:bg-rose-glow/10"
                            onClick={() => run(async () => {
                              await api(`/bars/${paymentSheet.bar.id}/payments/${p.id}`, 'DELETE');
                              await Promise.all([load(), loadPendingPayments(), openBarPayments(paymentSheet.bar)]);
                              flashNotice('Payment entry deleted.');
                            })}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </Sheet>

        {/* Reject Payment Confirmation Sheet */}
        <Sheet
          open={!!rejectTarget}
          onClose={() => { if (!busy) setRejectTarget(null); }}
          title="Reject Payment Submission"
        >
          {rejectTarget && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const p = rejectTarget.payment;
                  await api(`/bars/${p.barId}/payments/${p.id}`, 'PATCH', {
                    action: 'REJECT',
                    rejectionReason: rejectTarget.reason.trim(),
                  });
                  setRejectTarget(null);
                  await Promise.all([load(), loadPendingPayments()]);
                  if (paymentSheet?.bar?.id === p.barId) await openBarPayments(paymentSheet.bar);
                  flashNotice('Payment rejected.');
                });
              }}
            >
              <p className="text-sm text-content/75">
                Rejecting <strong>₹{(rejectTarget.payment.amount / 100).toLocaleString('en-IN')}</strong> (Ref: <span className="font-mono">{rejectTarget.payment.reference}</span>). The bar&apos;s current plan / Free Trial will not be changed.
              </p>
              <label className="block text-xs font-semibold">
                Reason (shown to bar admin)
                <input
                  required
                  maxLength={240}
                  placeholder="e.g. UTR not found in bank statement"
                  className="input mt-1 !min-h-[42px] !text-sm"
                  value={rejectTarget.reason}
                  onChange={(e) => setRejectTarget({ ...rejectTarget, reason: e.target.value })}
                />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRejectTarget(null)} className="btn-ghost !min-h-[42px] px-4 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="btn-danger !min-h-[42px] px-5 text-sm">
                  {busy ? 'Rejecting…' : 'Confirm Reject'}
                </button>
              </div>
            </form>
          )}
        </Sheet>

        {/* Payment Proof Screenshot Preview Sheet */}
        <Sheet
          open={!!proofPreview}
          onClose={() => setProofPreview('')}
          title="Payment Screenshot"
        >
          {proofPreview && (
            <div className="flex flex-col items-center gap-3">
              <img src={proofPreview} alt="Submitted payment proof" className="max-h-[70vh] w-auto rounded-2xl border border-line/15 object-contain" />
            </div>
          )}
        </Sheet>

        {/* Enable / Disable Confirmation Sheet */}
        <Sheet
          open={!!toggle}
          onClose={() => { if (!busy) setToggle(null); }}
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
