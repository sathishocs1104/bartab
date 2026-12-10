import { useEffect, useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { PageHeader } from '../../components/ui.jsx';
export default function BillingSettings() {
  const [form, setForm] = useState(null), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { staffApi.get('/admin/billing-settings').then(setForm).catch((e) => setMessage(e.message)); }, []);
  const upiTrimmed = (form?.upiId ?? '').trim();
  const upiValid = upiTrimmed === '' || (upiTrimmed.includes('@') && !/\s/.test(upiTrimmed));
  const save = async () => {
    setBusy(true); setMessage('');
    try {
      const saved = await staffApi.patch('/admin/billing-settings', {
        gstEnabled: !!form.gstEnabled,
        gstRate: Number(form.gstRate),
        vatEnabled: !!form.vatEnabled,
        vatRate: Number(form.vatRate),
        upiId: upiTrimmed,
        showPricesInCustomerApp: form.showPricesInCustomerApp !== false,
      });
      setForm(saved);
      setMessage('Saved. Applies to new bills and payment UPI QR codes from now on.');
    } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  };
  return (
    <div>
      <PageHeader title="Settings" subtitle="Configure UPI payment ID and taxes for new bills. Generated and paid bills keep their original tax rates." />
      {form && (
        <div className="glass max-w-xl space-y-5 rounded-3xl p-5">
          <div>
            <label className="block text-lg font-bold">
              UPI ID (for payment QR)
              <input
                className="input mt-2 font-normal"
                type="text"
                placeholder="e.g. business@okicici"
                value={form.upiId ?? ''}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              />
            </label>
            <p className="mt-2 text-sm text-content/75">Used to generate the UPI QR code on the waiter’s Collect payment screen.</p>
            {!upiValid && <p className="mt-1 text-sm font-semibold text-rose-glow">Enter a valid UPI ID (e.g. name@bank) with no spaces.</p>}
          </div>
          <div className="border-t border-line/15 pt-4 space-y-5">
            {[['gst', 'GST', 'Food, Soft Drinks and Tobacco. Split equally into CGST and SGST.'], ['vat', 'VAT', 'Bar items only.']].map(([key, label, hint]) => (
              <div key={key}>
                <label className="flex items-center gap-3 text-lg font-bold"><input type="checkbox" checked={form[key + 'Enabled']} onChange={(e) => setForm({ ...form, [key + 'Enabled']: e.target.checked })} />Enable {label}</label>
                <p className="my-2 text-sm text-content/75">{hint}</p>
                <label>{label} rate (%)<input className="input mt-2" type="number" min="0" max="100" step="0.01" value={form[key + 'Rate']} onChange={(e) => setForm({ ...form, [key + 'Rate']: e.target.value })} /></label>
              </div>
            ))}
          </div>
          <div className="border-t border-line/15 pt-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-lg font-bold">Show Prices for Customer to View</div>
                <p className="mt-1 text-sm text-content/75">When off, the customer QR view shows ordered items and quantities without prices or totals. Staff billing still shows amounts.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.showPricesInCustomerApp !== false}
                aria-label="Show Prices for Customer to View"
                onClick={() => setForm({ ...form, showPricesInCustomerApp: form.showPricesInCustomerApp === false })}
                className={`relative mt-1 inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${form.showPricesInCustomerApp !== false ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'}`}
              >
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${form.showPricesInCustomerApp !== false ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>
          <p className="text-sm text-content/75">Tax is added after the waiter’s bill discount. Grand total rounds to the nearest rupee. Enter the rates applicable to your business; both taxes start disabled.</p>
          <button
            className="btn-primary"
            disabled={busy || !upiValid || ['gstRate', 'vatRate'].some((k) => form[k] === '' || !Number.isFinite(Number(form[k])) || Number(form[k]) < 0 || Number(form[k]) > 100)}
            onClick={save}
          >
            {busy ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      )}
      {message && <p role="status" className="mt-4">{message}</p>}
    </div>
  );
}
