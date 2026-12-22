import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { staffApi } from '../../lib/api.js';
import { dateOf, rupees } from '../../lib/format.js';
import { PageHeader, Sheet } from '../../components/ui.jsx';

const METHOD_META = {
  GPAY: { label: 'GPay / UPI', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  BANK_TRANSFER: { label: 'Bank Transfer', cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
  CASH: { label: 'Cash', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  FREE: { label: 'Free / Trial', cls: 'bg-mint/15 text-emerald-700 dark:text-emerald-300' },
};

const STATUS_META = {
  PENDING: { label: 'Pending Verification', cls: 'bg-amber-500/20 text-amber-800 dark:text-amber-200' },
  REJECTED: { label: 'Rejected', cls: 'bg-rose-glow/20 text-rose-glow' },
};

const todayIso = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const nextPaymentDate = (baseIso, interval) => {
  const base = baseIso ? new Date(baseIso) : new Date();
  const d = Number.isNaN(base.getTime()) ? new Date() : new Date(base);
  if (interval === 'YEARLY') d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

function CopyPill({ id, text, copied, onCopy }) {
  const isDone = copied === id;
  return (
    <button
      type="button"
      onClick={() => onCopy(id, text)}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
        isDone
          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
          : 'bg-violet-500/12 text-violet-700 hover:bg-violet-500/20 dark:text-violet-300'
      }`}
    >
      {isDone ? (
        '✓ Copied'
      ) : (
        <>
          <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

export default function PaymentInfo() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState('');
  const [method, setMethod] = useState('GPAY');
  const [amountRupees, setAmountRupees] = useState('');
  const [paidAt, setPaidAt] = useState(todayIso);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState('');
  const [submitOk, setSubmitOk] = useState('');
  const [proofOpen, setProofOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState('');

  const loadBilling = () =>
    staffApi
      .get('/admin/platform-payment')
      .then(setData)
      .catch((e) => setErr(e.message || 'Could not load billing information.'));

  useEffect(() => {
    loadBilling();
  }, []);

  const handleProofFile = (e) => {
    setSubmitErr('');
    const file = e.target.files?.[0];
    if (!file) {
      setProofImage('');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setSubmitErr('Please upload a PNG, JPEG, or WebP screenshot.');
      return;
    }
    if (file.size > 1_000_000) {
      setSubmitErr('Screenshot must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setProofImage(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsDataURL(file);
  };

  const handleSubmitProof = async (e) => {
    e.preventDefault();
    setSubmitErr('');
    setSubmitOk('');
    const rupeesVal = Number(amountRupees);
    if (!Number.isFinite(rupeesVal) || rupeesVal < 1) {
      setSubmitErr('Enter a valid amount in ₹ (at least ₹1).');
      return;
    }
    if (reference.trim().length < 4) {
      setSubmitErr('Enter a valid UTR / Transaction Reference.');
      return;
    }
    setSubmitting(true);
    try {
      await staffApi.post('/admin/platform-payment', {
        amount: Math.round(rupeesVal * 100),
        method,
        paidAt,
        reference: reference.trim(),
        note: note.trim(),
        proofImage,
      });
      setAmountRupees('');
      setReference('');
      setNote('');
      setProofImage('');
      setProofOpen(false);
      setSubmitOk('Payment details submitted! SmartSip Support will verify your UTR and update your billing status shortly.');
      await loadBilling();
    } catch (ex) {
      setSubmitErr(ex.message || 'Could not submit payment details.');
    } finally {
      setSubmitting(false);
    }
  };

  const copy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((cur) => (cur === key ? '' : cur)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const plan = data?.plan;
  const payments = data?.payments || [];
  const lastPayment = payments.find((p) => !p.status || p.status === 'APPROVED') || null;
  const firstApprovedId = lastPayment?.id || null;
  const banks = data?.bankAccounts || [];
  const upis = data?.upiIds || [];
  const plans = data?.plans || [];
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0] || null;
  const selectedTotalRupees = selectedPlan
    ? Number(((selectedPlan.pricePaise / 100) * (1 + Number(selectedPlan.gstRate || 0) / 100)).toFixed(2))
    : null;

  const openProofModal = () => {
    setSubmitErr('');
    setSubmitOk('');
    if (selectedPlan && selectedTotalRupees) {
      setAmountRupees(selectedTotalRupees.toFixed(2));
      if (!note) setNote(`${selectedPlan.name} Plan`);
    }
    setProofOpen(true);
  };

  const statusBadge = () => {
    if (!plan) return null;
    if (plan.status === 'FREE_TRIAL') return { cls: 'bg-amber-500/20 text-amber-800 dark:text-amber-200', label: 'Free Trial Active' };
    if (plan.status === 'GRACE_PERIOD') return { cls: 'bg-amber-500/25 text-amber-900 dark:text-amber-200', label: `Grace Period · ${plan.graceDaysLeft} day(s) left` };
    if (plan.status === 'OVERDUE') return { cls: 'bg-rose-glow/20 text-rose-glow', label: `Payment Overdue (${plan.daysOverdue}d)` };
    return { cls: 'bg-mint/20 text-emerald-800 dark:text-emerald-200', label: 'Active · Paid' };
  };

  const badge = statusBadge();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription"
        subtitle="Subscription status, payment methods, and transparent payment history."
      >
        {data && (
          <button
            type="button"
            onClick={openProofModal}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-orange-500/25 transition hover:from-orange-600 hover:to-amber-600 active:scale-[0.99]"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <span>Already Paid?</span>
          </button>
        )}
      </PageHeader>

      {submitOk && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          ✓ {submitOk}
        </div>
      )}

      {err && (
        <div className="glass rounded-2xl border border-rose-glow/30 bg-rose-glow/10 p-4 text-sm font-semibold text-rose-glow">
          {err}
        </div>
      )}

      {!data && !err && (
        <div className="glass rounded-3xl p-8 text-center text-sm text-content/65">Loading billing details…</div>
      )}

      {/* Plan Status Banner + 3 Summary Cards */}
      {plan && (
        <section className="space-y-4">
          <div
            className={`relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-3xl border p-5 shadow-sm ${
              plan.status === 'OVERDUE'
                ? 'border-rose-300/70 bg-gradient-to-r from-rose-50 via-red-50 to-rose-100/80 dark:border-rose-500/35 dark:from-rose-500/15 dark:via-red-500/10 dark:to-rose-500/15'
                : plan.status === 'GRACE_PERIOD'
                  ? 'border-amber-300/70 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100/80 dark:border-amber-500/35 dark:from-amber-500/15 dark:via-orange-500/10 dark:to-amber-500/15'
                  : plan.status === 'FREE_TRIAL'
                    ? 'border-violet-300/60 bg-gradient-to-r from-violet-50 via-indigo-50 to-violet-100/70 dark:border-violet-500/30 dark:from-violet-500/15 dark:via-indigo-500/10 dark:to-violet-500/15'
                    : 'border-emerald-300/60 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-100/70 dark:border-emerald-500/30 dark:from-emerald-500/15 dark:via-teal-500/10 dark:to-emerald-500/15'
            }`}
          >
            <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-72 rounded-full bg-white/40 dark:bg-white/5" aria-hidden="true" />
            <div className="relative flex min-w-0 flex-1 items-center gap-4">
              <div
                className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-md ${
                  plan.status === 'OVERDUE'
                    ? 'bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-500/25'
                    : plan.status === 'GRACE_PERIOD'
                      ? 'bg-gradient-to-br from-orange-500 to-amber-500 shadow-orange-500/25'
                      : plan.status === 'FREE_TRIAL'
                        ? 'bg-gradient-to-br from-violet-600 to-indigo-600 shadow-violet-500/25'
                        : 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-500/25'
                }`}
                aria-hidden="true"
              >
                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2a7 7 0 0 0-7 7v4.3l-1.3 2.6A1 1 0 0 0 4.6 17.3h14.8a1 1 0 0 0 .9-1.4L19 13.3V9a7 7 0 0 0-7-7Zm0 20a3 3 0 0 0 2.83-2H9.17A3 3 0 0 0 12 22Z" />
                </svg>
              </div>
              <div className="min-w-0">
                {badge && (
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${badge.cls}`}>
                    {badge.label}
                  </span>
                )}
                <h2 className="mt-1.5 font-display text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
                  {plan.status === 'FREE_TRIAL'
                    ? 'Free Trial Plan'
                    : plan.status === 'GRACE_PERIOD'
                      ? 'Payment Due — 7-Day Grace Period Active'
                      : plan.status === 'OVERDUE'
                        ? 'Payment Overdue — Please Settle Soon'
                        : 'SmartSip Cloud Subscription'}
                </h2>
                {plan.planNote && (
                  <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-violet-500/25 bg-violet-500/15 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-violet-800 dark:text-violet-200">
                    {plan.planNote}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-3">
            {/* Next Due Date / Free Until */}
            <div
              className={`flex items-center gap-3.5 rounded-2xl border p-4 ${
                plan.status === 'OVERDUE'
                  ? 'border-rose-glow/35 bg-rose-glow/10'
                  : 'border-violet-500/25 bg-violet-500/10'
              }`}
            >
              <div
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
                  plan.status === 'OVERDUE'
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                    : 'bg-violet-500/15 text-violet-600 dark:text-violet-300'
                }`}
                aria-hidden="true"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className={`text-[11px] font-extrabold uppercase tracking-wider ${plan.status === 'OVERDUE' ? 'text-rose-glow' : 'text-violet-700 dark:text-violet-300'}`}>
                  {plan.status === 'FREE_TRIAL' ? 'Free Until' : 'Next Due Date'}
                </div>
                <div className={`mt-0.5 text-lg font-extrabold ${plan.status === 'OVERDUE' ? 'text-rose-glow' : 'text-violet-950 dark:text-violet-100'}`}>
                  {plan.dueDate ? dateOf(plan.dueDate) : '—'}
                </div>
              </div>
            </div>

            {/* Grace Period */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300" aria-hidden="true">
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 22h14" />
                    <path d="M5 2h14" />
                    <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" />
                    <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Grace Period (7 Days)
                  </div>
                  <div className="mt-0.5 text-lg font-extrabold text-amber-950 dark:text-amber-100">
                    {plan.graceEndDate
                      ? `Ends ${dateOf(plan.graceEndDate)}`
                      : plan.dueDate
                        ? `7 days after due ${dateOf(plan.dueDate)}`
                        : '7 days after due date'}
                  </div>
                </div>
              </div>
              {plan.status === 'GRACE_PERIOD' && (
                <span className="shrink-0 rounded-full bg-amber-500/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-900 dark:text-amber-200">
                  {plan.graceDaysLeft} day{plan.graceDaysLeft === 1 ? '' : 's'} left
                </span>
              )}
            </div>

            {/* Last Payment */}
            <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" aria-hidden="true">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="12 2 2 7 12 12 22 7 12 2" />
                  <polyline points="2 17 12 22 22 17" />
                  <polyline points="2 12 12 17 22 12" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Last Payment
                </div>
                <div className="mt-0.5 text-lg font-extrabold text-emerald-950 dark:text-emerald-100">
                  {lastPayment ? `${rupees(lastPayment.amount)} · ${dateOf(lastPayment.paidAt)}` : 'No payments yet'}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Selectable Subscription Plans */}
      {data && plans.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-content/65">
              Choose Subscription Plan
            </h2>
            {selectedPlan && selectedTotalRupees && (
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                Selected: {selectedPlan.name} · ₹{selectedTotalRupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((p) => {
              const baseRupees = p.pricePaise / 100;
              const gst = Number(p.gstRate || 0);
              const total = baseRupees * (1 + gst / 100);
              const isSelected = selectedPlan?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlanId(p.id)}
                  className={`glass flex flex-col items-start justify-between rounded-3xl border p-5 text-left transition ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-500/[0.06] ring-2 ring-emerald-500/25 shadow-md'
                      : 'border-line/15 hover:border-emerald-500/45'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                      {p.name}
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {p.highlight && (
                        <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800 dark:text-amber-200">
                          ★ {p.highlight}
                        </span>
                      )}
                      {isSelected && (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                          ✓ Selected
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                      ₹{baseRupees.toLocaleString('en-IN')}
                    </span>
                    {gst > 0 && (
                      <span className="text-xl font-extrabold text-slate-700 dark:text-slate-200">+ GST</span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-extrabold text-slate-800 dark:text-slate-200">
                    Total: ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="mt-2 text-xs font-medium text-content/65">
                    Next payment: {nextPaymentDate(plan?.dueDate, p.interval)}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Payment Methods: Equal-Height Aligned Bank Transfer + UPI Scanner */}
      {data && !plan?.isFreeActive && (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">
          <section className="flex flex-col">
            {banks.length === 0 ? (
              <div className="glass flex-1 rounded-3xl p-6 text-sm text-content/65">
                No active bank accounts configured yet. Contact platform support.
              </div>
            ) : (
              <div className="flex flex-1 flex-col gap-4">
                {banks.map((b) => (
                  <article key={b.id} className="glass flex flex-1 flex-col justify-between rounded-3xl border border-line/15 p-5 sm:p-6">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-300" aria-hidden="true">
                            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M3 21h18" />
                              <path d="M3 10h18" />
                              <path d="M5 6l7-3 7 3" />
                              <path d="M4 10v11" />
                              <path d="M20 10v11" />
                              <path d="M8 14v3" />
                              <path d="M12 14v3" />
                              <path d="M16 14v3" />
                            </svg>
                          </div>
                          <div>
                            <h3 className="font-display text-lg font-extrabold">Bank Transfer · {b.bankName}</h3>
                            <p className="text-xs text-content/65">Transfer the payment to the below bank account ({b.accountType}).</p>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          ✓ Active
                        </span>
                      </div>

                      <div className="mt-4 divide-y divide-line/10 rounded-2xl border border-line/10 bg-tint/[0.03] px-4 text-sm">
                        <div className="flex items-center justify-between gap-3 py-3">
                          <span className="flex items-center gap-2 text-content/65">
                            <svg className="h-4 w-4 text-content/45" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                            Account Holder
                          </span>
                          <div className="flex items-center gap-2.5">
                            <strong className="text-right">{b.accountHolder}</strong>
                            <CopyPill id={`holder-${b.id}`} text={b.accountHolder} copied={copied} onCopy={copy} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-3">
                          <span className="flex items-center gap-2 text-content/65">
                            <svg className="h-4 w-4 text-content/45" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>
                            Account Number
                          </span>
                          <div className="flex items-center gap-2.5">
                            <strong className="font-mono">{b.accountNumber}</strong>
                            <CopyPill id={`acc-${b.id}`} text={b.accountNumber} copied={copied} onCopy={copy} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-3">
                          <span className="flex items-center gap-2 text-content/65">
                            <svg className="h-4 w-4 text-content/45" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg>
                            IFSC Code
                          </span>
                          <div className="flex items-center gap-2.5">
                            <strong className="font-mono">{b.ifsc}</strong>
                            <CopyPill id={`ifsc-${b.id}`} text={b.ifsc} copied={copied} onCopy={copy} />
                          </div>
                        </div>
                        {b.branch && (
                          <div className="flex items-center justify-between gap-3 py-3">
                            <span className="flex items-center gap-2 text-content/65">
                              <svg className="h-4 w-4 text-content/45" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z" /><circle cx="12" cy="10" r="3" /></svg>
                              Branch
                            </span>
                            <div className="flex items-center gap-2.5">
                              <strong className="text-right">{b.branch}</strong>
                              <CopyPill id={`branch-${b.id}`} text={b.branch} copied={copied} onCopy={copy} />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-violet-500/15 bg-violet-500/[0.06] px-3.5 py-2.5 text-xs text-content/75">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-violet-500/40 text-[11px] font-bold text-violet-600 dark:text-violet-300">i</span>
                      <span>Transfer via NEFT, IMPS, or RTGS and share the UTR with SmartSip Support.</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col">
            {upis.length === 0 ? (
              <div className="glass flex-1 rounded-3xl p-6 text-sm text-content/65">
                No active UPI IDs configured yet. Contact platform support.
              </div>
            ) : (
              <div className="flex flex-1 flex-col gap-4">
                {upis.map((u) => (
                  <article key={u.id} className="glass flex flex-1 flex-col items-center justify-between rounded-3xl border border-line/15 p-5 text-center sm:p-6">
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="flex items-center gap-3 text-left">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-300" aria-hidden="true">
                          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                            <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                            <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                            <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                            <rect x="7" y="7" width="10" height="10" rx="1" />
                          </svg>
                        </div>
                        <div>
                          <h3 className="font-display text-lg font-extrabold">{u.label || 'Scanner Code (UPI / GPay)'}</h3>
                          <p className="text-xs text-content/65">Scan the QR code to make an instant payment.</p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        ✓ Active
                      </span>
                    </div>

                    <div className="relative my-4 flex items-center justify-center">
                      <div className="pointer-events-none absolute h-48 w-48 rounded-full bg-violet-500/10 blur-xl" aria-hidden="true" />
                      <div className="relative rounded-2xl border border-violet-200/80 bg-white p-3.5 shadow-md">
                        <QRCodeSVG
                          value={`upi://pay?pa=${encodeURIComponent(u.upiId)}&pn=${encodeURIComponent(u.payeeName || u.label || 'SmartSip')}${selectedTotalRupees ? `&am=${selectedTotalRupees.toFixed(2)}` : ''}&cu=INR`}
                          size={164}
                          level="H"
                        />
                        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-white px-3 py-0.5 text-[11px] font-extrabold text-violet-700 shadow-md whitespace-nowrap max-w-[116px] truncate">
                          {u.payeeName || u.label || 'SmartSip'}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="inline-flex items-center gap-2.5 rounded-xl border border-line/15 bg-tint/[0.04] px-3.5 py-2 text-sm">
                        <span className="font-mono font-bold text-violet-700 dark:text-violet-300">{u.upiId}</span>
                        <CopyPill id={`upi-${u.id}`} text={u.upiId} copied={copied} onCopy={copy} />
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-content/65">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">GPay</span>
                        <span>·</span>
                        <span className="font-bold text-violet-600 dark:text-violet-400">PhonePe</span>
                        <span>·</span>
                        <span className="font-bold text-sky-600 dark:text-sky-400">Paytm</span>
                        <span className="text-content/35">|</span>
                        <span>or any UPI app.</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Submit Payment Proof / UTR Modal Popup */}
      <Sheet
        open={proofOpen}
        onClose={() => !submitting && setProofOpen(false)}
        title="Already Paid? Inform SmartSip Support"
        wide
      >
        <div className="flex items-start gap-3 rounded-2xl border border-violet-500/20 bg-violet-500/[0.08] px-4 py-3 text-xs leading-relaxed text-content/80">
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-violet-500/50 text-[11px] font-extrabold text-violet-700 dark:text-violet-300" aria-hidden="true">
            i
          </span>
          <span>
            After completing your UPI or Bank Transfer, fill in the details below and submit your UTR / Transaction Reference so SmartSip Support can verify and extend your plan.
          </span>
        </div>

        <form id="payment-proof-form" onSubmit={handleSubmitProof} className="mt-4 space-y-4 pb-2">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block text-xs font-bold">
              <span className="inline-flex items-center gap-1.5">
                <svg className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>
                <span>Payment Method <span className="text-rose-500">*</span></span>
              </span>
              <select
                className="input mt-1.5 !min-h-[44px] !text-sm"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                <option value="GPAY">UPI / GPay</option>
                <option value="BANK_TRANSFER">Bank Transfer (NEFT/IMPS/RTGS)</option>
              </select>
            </label>
            <label className="block text-xs font-bold">
              <span className="inline-flex items-center gap-1.5">
                <svg className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14a9 3 0 0 0 18 0V5" /><path d="M3 12a9 3 0 0 0 18 0" /></svg>
                <span>Amount Paid (₹) <span className="text-rose-500">*</span></span>
              </span>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                placeholder="e.g. 1178.82"
                className="input mt-1.5 !min-h-[44px] !text-sm font-semibold"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
              />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block text-xs font-bold">
              <span className="inline-flex items-center gap-1.5">
                <svg className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                <span>Payment Date <span className="text-rose-500">*</span></span>
              </span>
              <input
                required
                type="date"
                className="input mt-1.5 !min-h-[44px] !text-sm"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
              />
            </label>
            <label className="block text-xs font-bold">
              <span className="inline-flex items-center gap-1.5">
                <svg className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="4" y1="9" x2="20" y2="9" /><line x1="4" y1="15" x2="20" y2="15" /><line x1="10" y1="3" x2="8" y2="21" /><line x1="16" y1="3" x2="14" y2="21" /></svg>
                <span>UTR / Transaction Reference <span className="text-rose-500">*</span></span>
              </span>
              <input
                required
                minLength={4}
                maxLength={120}
                placeholder="e.g. 435612345678"
                className="input mt-1.5 !min-h-[44px] !text-sm font-mono"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </label>
          </div>

          <label className="block text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <svg className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
              <span>Note <span className="font-medium text-content/55">(Optional)</span></span>
            </span>
            <input
              maxLength={240}
              placeholder="e.g. Monthly subscription"
              className="input mt-1.5 !min-h-[44px] !text-sm"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <svg className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
              <span>Payment Screenshot <span className="font-medium text-content/55">(Optional)</span></span>
            </div>
            <p className="mt-0.5 text-[11px] text-content/60">
              Upload a screenshot of your payment (PNG, JPG, JPEG, or WebP, max 1 MB).
            </p>

            {proofImage ? (
              <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.06] p-3">
                <div className="flex items-center gap-3">
                  <img src={proofImage} alt="Payment proof preview" className="h-14 w-14 rounded-xl border border-line/15 object-cover shadow-sm" />
                  <div>
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">✓ Screenshot attached</p>
                    <p className="text-[11px] text-content/60">Ready to submit with your UTR</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProofImage('')}
                  className="rounded-xl bg-rose-glow/10 px-3 py-1.5 text-xs font-bold text-rose-glow transition hover:bg-rose-glow/20"
                >
                  Remove
                </button>
              </div>
            ) : (
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer?.files?.[0];
                  if (file) handleProofFile({ target: { files: [file] } });
                }}
                className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-violet-400/50 bg-violet-500/[0.03] px-4 py-5 text-center transition hover:border-violet-500 hover:bg-violet-500/[0.07]"
              >
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleProofFile}
                  className="sr-only"
                />
                <div className="flex items-center gap-2 text-sm font-bold">
                  <svg className="h-5 w-5 text-violet-600 dark:text-violet-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <span className="text-violet-700 dark:text-violet-300">Choose File</span>
                  <span className="font-medium text-content/65">or Drag &amp; Drop</span>
                </div>
                <span className="mt-1 text-[11px] text-content/55">PNG, JPG, JPEG, WebP · Max 1 MB</span>
              </label>
            )}
          </div>

          {submitErr && (
            <div role="alert" className="rounded-xl border border-rose-glow/30 bg-rose-glow/10 px-3.5 py-2.5 text-xs font-semibold text-rose-glow">
              {submitErr}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-600 px-6 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-500 hover:to-green-500 disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
            <span>{submitting ? 'Submitting…' : 'Submit Payment Details'}</span>
          </button>
        </form>
      </Sheet>

      {/* Pretty Billing History Table */}
      {data && (
        <section className="glass rounded-3xl border border-line/15 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-extrabold">Billing History</h2>
              <p className="mt-0.5 text-xs text-content/65">All manual payments recorded by SmartSip Support (GPay, Bank Transfer, or Cash).</p>
            </div>
            <span className="rounded-full border border-line/15 bg-tint/[0.04] px-3 py-1 text-xs font-bold text-content/75">
              {payments.length} Record{payments.length === 1 ? '' : 's'}
            </span>
          </div>

          {payments.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-line/10 p-6 text-center text-sm text-content/65">
              No payment records yet.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-2xl border border-line/10">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-tint/[0.04]">
                  <tr className="border-b border-line/10 text-[11px] font-extrabold uppercase tracking-wider text-content/60">
                    <th className="px-4 py-3">Payment Date</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Reference / Note</th>
                    <th className="px-4 py-3">Valid Until</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/10">
                  {payments.map((p) => {
                    const meta = METHOD_META[p.method] || { label: p.method, cls: 'bg-tint/10 text-content' };
                    const isApproved = !p.status || p.status === 'APPROVED';
                    const validUntil = isApproved ? (p.periodEnd || (p.id === firstApprovedId ? plan?.dueDate : null)) : null;
                    const statusMeta = STATUS_META[p.status];
                    return (
                      <tr key={p.id} className="transition hover:bg-tint/[0.03]">
                        <td className="px-4 py-3.5 font-semibold whitespace-nowrap">{dateOf(p.paidAt)}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-content/80">
                          <div>{[p.reference && `Ref: ${p.reference}`, p.note].filter(Boolean).join(' · ') || '—'}</div>
                          {p.status === 'REJECTED' && p.rejectionReason && (
                            <div className="mt-0.5 text-xs font-semibold text-rose-glow">Reason: {p.rejectionReason}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-semibold whitespace-nowrap text-content/85">
                          {validUntil ? dateOf(validUntil) : '—'}
                        </td>
                        <td className="px-4 py-3.5 font-extrabold tabular-nums whitespace-nowrap">{rupees(p.amount)}</td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {statusMeta ? (
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.cls}`}>
                              {statusMeta.label}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-mint/15 px-2.5 py-0.5 text-xs font-bold text-mint">
                              {p.method === 'FREE' ? 'Free' : 'Paid'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
