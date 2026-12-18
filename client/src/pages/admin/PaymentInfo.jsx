import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { staffApi } from '../../lib/api.js';
import { dateOf, rupees } from '../../lib/format.js';
import { PageHeader } from '../../components/ui.jsx';

const METHOD_LABEL = {
  GPAY: 'GPay / UPI',
  BANK_TRANSFER: 'Bank Transfer',
  CASH: 'Cash',
};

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
        title="Billing & Payment"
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

      {/* Claude-style Plan & Summary Card */}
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
                      : 'BarEasy Cloud Subscription'}
              </h2>
              {plan.planNote && <p className="mt-1 text-sm text-content/70">{plan.planNote}</p>}
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-line/10 bg-tint/[0.03] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-content/55">
                {plan.status === 'FREE_TRIAL' ? 'Free Until' : 'Next Due Date'}
              </div>
              <div className="mt-1 text-base font-extrabold">
                {plan.dueDate ? dateOf(plan.dueDate) : '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-line/10 bg-tint/[0.03] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-content/55">Grace Period (7 Days)</div>
              <div className="mt-1 text-base font-extrabold">
                {plan.graceEndDate ? `Ends ${dateOf(plan.graceEndDate)}` : '7 days after due date'}
              </div>
            </div>
            <div className="rounded-2xl border border-line/10 bg-tint/[0.03] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-content/55">Last Payment</div>
              <div className="mt-1 text-base font-extrabold">
                {lastPayment ? `${rupees(lastPayment.amount)} · ${dateOf(lastPayment.paidAt)}` : 'No payments yet'}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Payment Methods (Bank Transfer + UPI Scanner) */}
      {data && !plan?.isFreeActive && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-content/65">
              Bank Transfer
            </h2>
            {banks.length === 0 ? (
              <div className="glass rounded-3xl p-6 text-sm text-content/65">
                No active bank accounts configured yet. Contact platform support.
              </div>
            ) : (
              banks.map((b) => (
                <article key={b.id} className="glass space-y-3 rounded-3xl border border-line/15 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-extrabold">{b.bankName}</h3>
                      <p className="text-xs text-content/65">{b.accountHolder} · {b.accountType}</p>
                    </div>
                    <span className="rounded-full bg-mint/15 px-2.5 py-0.5 text-[11px] font-bold text-mint">Active</span>
                  </div>
                  <div className="space-y-2 rounded-2xl border border-line/10 bg-tint/[0.03] p-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-content/65">Account Holder</span>
                      <strong className="text-right">{b.accountHolder}</strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-content/65">Account Number</span>
                      <div className="flex items-center gap-2">
                        <strong className="font-mono">{b.accountNumber}</strong>
                        <button
                          type="button"
                          onClick={() => copy(`acc-${b.id}`, b.accountNumber)}
                          className="rounded-lg border border-line/15 px-2 py-0.5 text-[11px] font-semibold hover:bg-tint/10"
                        >
                          {copied === `acc-${b.id}` ? '✓ Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-content/65">IFSC Code</span>
                      <div className="flex items-center gap-2">
                        <strong className="font-mono">{b.ifsc}</strong>
                        <button
                          type="button"
                          onClick={() => copy(`ifsc-${b.id}`, b.ifsc)}
                          className="rounded-lg border border-line/15 px-2 py-0.5 text-[11px] font-semibold hover:bg-tint/10"
                        >
                          {copied === `ifsc-${b.id}` ? '✓ Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                    {b.branch && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-content/65">Branch</span>
                        <strong className="text-right">{b.branch}</strong>
                      </div>
                    )}
                  </div>
                </article>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-content/65">
              Scanner Code (UPI / GPay)
            </h2>
            {upis.length === 0 ? (
              <div className="glass rounded-3xl p-6 text-sm text-content/65">
                No active UPI IDs configured yet. Contact platform support.
              </div>
            ) : (
              upis.map((u) => (
                <article key={u.id} className="glass flex flex-col items-center rounded-3xl border border-line/15 p-5 text-center">
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="text-left">
                      <h3 className="font-display text-lg font-extrabold">{u.label || 'UPI Payment'}</h3>
                      {u.payeeName && <p className="text-xs text-content/65">{u.payeeName}</p>}
                    </div>
                    <span className="rounded-full bg-mint/15 px-2.5 py-0.5 text-[11px] font-bold text-mint">Active</span>
                  </div>
                  <div className="my-4 rounded-2xl bg-white p-4 shadow-sm">
                    <QRCodeSVG
                      value={`upi://pay?pa=${encodeURIComponent(u.upiId)}&pn=${encodeURIComponent(u.payeeName || u.label || 'BarEasy')}&cu=INR`}
                      size={180}
                    />
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-line/15 bg-tint/[0.04] px-3 py-2 text-sm">
                    <span className="font-mono font-bold text-accent">{u.upiId}</span>
                    <button
                      type="button"
                      onClick={() => copy(`upi-${u.id}`, u.upiId)}
                      className="rounded-lg border border-line/15 px-2 py-0.5 text-[11px] font-semibold hover:bg-tint/10"
                    >
                      {copied === `upi-${u.id}` ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-content/65">
                    Scan with Google Pay, PhonePe, Paytm, or any UPI app.
                  </p>
                </article>
              ))
            )}
          </section>
        </div>
      )}

      {/* Claude-style Billing History Table */}
      {data && (
        <section className="glass rounded-3xl border border-line/15 p-5 sm:p-6">
          <h2 className="font-display text-lg font-extrabold">Billing History</h2>
          <p className="mt-0.5 text-xs text-content/65">All manual payments recorded by BarEasy Support (GPay, Bank Transfer, or Cash).</p>
          {payments.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-line/10 p-6 text-center text-sm text-content/65">
              No payment records yet.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line/10 text-xs font-bold uppercase tracking-wider text-content/55">
                    <th className="pb-2.5 pr-4">Payment Date</th>
                    <th className="pb-2.5 pr-4">Method</th>
                    <th className="pb-2.5 pr-4">Reference / Note</th>
                    <th className="pb-2.5 pr-4">Amount</th>
                    <th className="pb-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/10">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4 font-semibold">{dateOf(p.paidAt)}</td>
                      <td className="py-3 pr-4">{METHOD_LABEL[p.method] || p.method}</td>
                      <td className="py-3 pr-4 text-content/75">
                        {[p.reference && `Ref: ${p.reference}`, p.note].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="py-3 pr-4 font-bold tabular-nums">{rupees(p.amount)}</td>
                      <td className="py-3 text-right">
                        <span className="inline-flex rounded-full bg-mint/15 px-2.5 py-0.5 text-xs font-bold text-mint">
                          Paid
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
