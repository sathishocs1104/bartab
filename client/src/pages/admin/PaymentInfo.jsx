import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { staffApi } from '../../lib/api.js';
import { dateOf, rupees } from '../../lib/format.js';
import { PageHeader } from '../../components/ui.jsx';

const METHOD_META = {
  GPAY: { label: 'GPay / UPI', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  BANK_TRANSFER: { label: 'Bank Transfer', cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
  CASH: { label: 'Cash', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  FREE: { label: 'Free / Trial', cls: 'bg-mint/15 text-emerald-700 dark:text-emerald-300' },
};

function CopyPill({ id, text, copied, onCopy }) {
  const isDone = copied === id;
  return (
    <button
      type="button"
      onClick={() => onCopy(id, text)}
      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
        isDone
          ? 'bg-mint/20 text-emerald-700 dark:text-emerald-300'
          : 'bg-accent/10 text-accent hover:bg-accent/20'
      }`}
    >
      {isDone ? '✓ Copied' : 'Copy'}
    </button>
  );
}

export default function PaymentInfo() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    staffApi
      .get('/admin/platform-payment')
      .then(setData)
      .catch((e) => setErr(e.message || 'Could not load billing information.'));
  }, []);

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
  const lastPayment = payments[0] || null;
  const banks = data?.bankAccounts || [];
  const upis = data?.upiIds || [];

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
        title="Payments"
        subtitle="Subscription status, payment methods, and transparent payment history."
      />

      {err && (
        <div className="glass rounded-2xl border border-rose-glow/30 bg-rose-glow/10 p-4 text-sm font-semibold text-rose-glow">
          {err}
        </div>
      )}

      {!data && !err && (
        <div className="glass rounded-3xl p-8 text-center text-sm text-content/65">Loading billing details…</div>
      )}

      {/* Claude-style Plan & Color-Coded Summary Cards */}
      {plan && (
        <section className="glass rounded-3xl border border-line/15 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line/10 pb-4">
            <div>
              {badge && (
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${badge.cls}`}>
                  {badge.label}
                </span>
              )}
              <h2 className="mt-2 font-display text-xl font-extrabold">
                {plan.status === 'FREE_TRIAL'
                  ? 'Free Trial Plan'
                  : plan.status === 'GRACE_PERIOD'
                    ? 'Payment Due — 7-Day Grace Period Active'
                    : plan.status === 'OVERDUE'
                      ? 'Payment Overdue — Please Settle Soon'
                      : 'SmartSip Cloud Subscription'}
              </h2>
              {plan.planNote && <p className="mt-1 text-sm text-content/70">{plan.planNote}</p>}
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {/* Next Due Date — Violet/Indigo (or Rose if Overdue) */}
            <div
              className={`rounded-2xl border p-4 ${
                plan.status === 'OVERDUE'
                  ? 'border-rose-glow/35 bg-rose-glow/10'
                  : 'border-violet-500/25 bg-violet-500/10'
              }`}
            >
              <div className={`text-[11px] font-extrabold uppercase tracking-wider ${plan.status === 'OVERDUE' ? 'text-rose-glow' : 'text-violet-700 dark:text-violet-300'}`}>
                {plan.status === 'FREE_TRIAL' ? 'Free Until' : 'Next Due Date'}
              </div>
              <div className={`mt-1 text-lg font-extrabold ${plan.status === 'OVERDUE' ? 'text-rose-glow' : 'text-violet-950 dark:text-violet-100'}`}>
                {plan.dueDate ? dateOf(plan.dueDate) : '—'}
              </div>
            </div>

            {/* Grace Period — Amber */}
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Grace Period (7 Days)
              </div>
              <div className="mt-1 text-lg font-extrabold text-amber-950 dark:text-amber-100">
                {plan.graceEndDate ? `Ends ${dateOf(plan.graceEndDate)}` : '7 days after due date'}
              </div>
            </div>

            {/* Last Payment — Emerald/Mint */}
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Last Payment
              </div>
              <div className="mt-1 text-lg font-extrabold text-emerald-950 dark:text-emerald-100">
                {lastPayment ? `${rupees(lastPayment.amount)} · ${dateOf(lastPayment.paidAt)}` : 'No payments yet'}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Payment Methods: Equal-Height Aligned Bank Transfer + UPI Scanner */}
      {data && !plan?.isFreeActive && (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">
          <section className="flex flex-col space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-content/65">
              Bank Transfer
            </h2>
            {banks.length === 0 ? (
              <div className="glass flex-1 rounded-3xl p-6 text-sm text-content/65">
                No active bank accounts configured yet. Contact platform support.
              </div>
            ) : (
              <div className="flex flex-1 flex-col gap-4">
                {banks.map((b) => (
                  <article key={b.id} className="glass flex flex-1 flex-col justify-between rounded-3xl border border-line/15 p-5">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-lg font-extrabold">{b.bankName}</h3>
                          <p className="text-xs text-content/65">{b.accountHolder} · {b.accountType}</p>
                        </div>
                        <span className="rounded-full bg-mint/15 px-2.5 py-0.5 text-[11px] font-bold text-mint">Active</span>
                      </div>
                      <div className="mt-4 divide-y divide-line/10 rounded-2xl border border-line/10 bg-tint/[0.03] px-4 text-sm">
                        <div className="flex items-center justify-between gap-3 py-3">
                          <span className="text-content/65">Account Holder</span>
                          <div className="flex items-center gap-2.5">
                            <strong className="text-right">{b.accountHolder}</strong>
                            <CopyPill id={`holder-${b.id}`} text={b.accountHolder} copied={copied} onCopy={copy} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-3">
                          <span className="text-content/65">Account Number</span>
                          <div className="flex items-center gap-2.5">
                            <strong className="font-mono">{b.accountNumber}</strong>
                            <CopyPill id={`acc-${b.id}`} text={b.accountNumber} copied={copied} onCopy={copy} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-3">
                          <span className="text-content/65">IFSC Code</span>
                          <div className="flex items-center gap-2.5">
                            <strong className="font-mono">{b.ifsc}</strong>
                            <CopyPill id={`ifsc-${b.id}`} text={b.ifsc} copied={copied} onCopy={copy} />
                          </div>
                        </div>
                        {b.branch && (
                          <div className="flex items-center justify-between gap-3 py-3">
                            <span className="text-content/65">Branch</span>
                            <div className="flex items-center gap-2.5">
                              <strong className="text-right">{b.branch}</strong>
                              <CopyPill id={`branch-${b.id}`} text={b.branch} copied={copied} onCopy={copy} />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <p className="mt-4 text-xs text-content/60">
                      Transfer via NEFT, IMPS, or RTGS and share the UTR with SmartSip Support.
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-content/65">
              Scanner Code (UPI / GPay)
            </h2>
            {upis.length === 0 ? (
              <div className="glass flex-1 rounded-3xl p-6 text-sm text-content/65">
                No active UPI IDs configured yet. Contact platform support.
              </div>
            ) : (
              <div className="flex flex-1 flex-col gap-4">
                {upis.map((u) => (
                  <article key={u.id} className="glass flex flex-1 flex-col items-center justify-between rounded-3xl border border-line/15 p-5 text-center">
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="text-left">
                        <h3 className="font-display text-lg font-extrabold">{u.label || 'UPI Payment'}</h3>
                        <p className="text-xs text-content/65">{u.payeeName || 'SmartSip Platform'}</p>
                      </div>
                      <span className="rounded-full bg-mint/15 px-2.5 py-0.5 text-[11px] font-bold text-mint">Active</span>
                    </div>
                    <div className="my-3 rounded-2xl border border-line/10 bg-white p-3.5 shadow-sm">
                      <QRCodeSVG
                        value={`upi://pay?pa=${encodeURIComponent(u.upiId)}&pn=${encodeURIComponent(u.payeeName || u.label || 'SmartSip')}&cu=INR`}
                        size={164}
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="inline-flex items-center gap-2.5 rounded-xl border border-line/15 bg-tint/[0.04] px-3.5 py-2 text-sm">
                        <span className="font-mono font-bold text-accent">{u.upiId}</span>
                        <CopyPill id={`upi-${u.id}`} text={u.upiId} copied={copied} onCopy={copy} />
                      </div>
                      <p className="text-xs text-content/60">
                        Scan with Google Pay, PhonePe, Paytm, or any UPI app.
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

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
                  {payments.map((p, idx) => {
                    const meta = METHOD_META[p.method] || { label: p.method, cls: 'bg-tint/10 text-content' };
                    const validUntil = p.periodEnd || (idx === 0 ? plan?.dueDate : null);
                    return (
                      <tr key={p.id} className="transition hover:bg-tint/[0.03]">
                        <td className="px-4 py-3.5 font-semibold whitespace-nowrap">{dateOf(p.paidAt)}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-content/80">
                          {[p.reference && `Ref: ${p.reference}`, p.note].filter(Boolean).join(' · ') || '—'}
                        </td>
                        <td className="px-4 py-3.5 font-semibold whitespace-nowrap text-content/85">
                          {validUntil ? dateOf(validUntil) : '—'}
                        </td>
                        <td className="px-4 py-3.5 font-extrabold tabular-nums whitespace-nowrap">{rupees(p.amount)}</td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <span className="inline-flex rounded-full bg-mint/15 px-2.5 py-0.5 text-xs font-bold text-mint">
                            {p.method === 'FREE' ? 'Free' : 'Paid'}
                          </span>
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
