import { useEffect, useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { PageHeader } from '../../components/ui.jsx';
export default function BillingSettings() {
  const [form, setForm] = useState(null), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [testingPrint, setTestingPrint] = useState(false);
  useEffect(() => { staffApi.get('/admin/billing-settings').then(setForm).catch((e) => setMessage(e.message)); }, []);
  const upiTrimmed = (form?.upiId ?? '').trim();
  const upiValid = upiTrimmed === '' || (upiTrimmed.includes('@') && !/\s/.test(upiTrimmed));
  const printerIpTrimmed = (form?.printerIp ?? '').trim();
  const printerIpValid = printerIpTrimmed === '' || /^(\d{1,3}\.){3}\d{1,3}$|^[a-zA-Z0-9.-]+$/.test(printerIpTrimmed);
  const printerPortNum = Number(form?.printerPort ?? 9100);
  const printerPortValid = Number.isInteger(printerPortNum) && printerPortNum >= 1 && printerPortNum <= 65535;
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
        printerIp: printerIpTrimmed,
        printerPort: printerPortNum,
        printerWidth: Number(form.printerWidth) === 58 ? 58 : 80,
      });
      setForm(saved);
      setMessage('Saved. Applies to new bills, payment UPI QR codes, and WiFi printing from now on.');
    } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  };
  const testPrint = async () => {
    setTestingPrint(true); setMessage('');
    try {
      const r = await staffApi.post('/admin/billing-settings/test-print', {
        printerIp: printerIpTrimmed,
        printerPort: printerPortNum,
        printerWidth: Number(form?.printerWidth) === 58 ? 58 : 80,
      });
      setMessage(`✓ Test print sent to ${r.ip}:${r.port} (${r.width}mm).`);
    } catch (e) { setMessage(e.message); } finally { setTestingPrint(false); }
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
          <div className="border-t border-line/15 pt-4 space-y-3">
            <div>
              <div className="text-lg font-bold">WiFi Thermal Printer (ESC/POS)</div>
              <p className="mt-1 text-sm text-content/75">Optional. Enter the thermal printer’s local IP address (port 9100) for 1-tap direct printing when the server is on the same WiFi/LAN.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-sm font-semibold sm:col-span-2">
                Printer IP Address
                <input
                  className="input mt-1.5 font-normal"
                  type="text"
                  placeholder="e.g. 192.168.1.100"
                  value={form.printerIp ?? ''}
                  onChange={(e) => setForm({ ...form, printerIp: e.target.value })}
                />
              </label>
              <label className="block text-sm font-semibold">
                Port
                <input
                  className="input mt-1.5 font-normal"
                  type="number"
                  min="1"
                  max="65535"
                  value={form.printerPort ?? 9100}
                  onChange={(e) => setForm({ ...form, printerPort: e.target.value })}
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">Paper width:</span>
                {[80, 58].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setForm({ ...form, printerWidth: w })}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      (Number(form.printerWidth) || 80) === w
                        ? 'border-violet-500 bg-violet-500/15 text-accent'
                        : 'border-line/20 bg-tint/5 text-content/75 hover:bg-tint/10'
                    }`}
                  >
                    {w} mm
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={testingPrint || busy || !printerIpTrimmed || !printerIpValid || !printerPortValid}
                onClick={testPrint}
                className="rounded-xl border border-indigo-400/40 bg-indigo-500/10 px-3.5 py-2 text-xs font-bold text-indigo-700 transition-colors hover:bg-indigo-500/20 disabled:opacity-45 dark:text-indigo-200"
              >
                {testingPrint ? 'Sending…' : '🖨 Test Print'}
              </button>
            </div>
            {!printerIpValid && <p className="text-sm font-semibold text-rose-glow">Enter a valid IP address (e.g. 192.168.1.100).</p>}
            {!printerPortValid && <p className="text-sm font-semibold text-rose-glow">Port must be between 1 and 65535.</p>}
          </div>
          <p className="text-sm text-content/75">Tax is added after the waiter’s bill discount. Grand total rounds to the nearest rupee. Enter the rates applicable to your business; both taxes start disabled.</p>
          <button
            className="btn-primary"
            disabled={busy || !upiValid || !printerIpValid || !printerPortValid || ['gstRate', 'vatRate'].some((k) => form[k] === '' || !Number.isFinite(Number(form[k])) || Number(form[k]) < 0 || Number(form[k]) > 100)}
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
