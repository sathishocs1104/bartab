import { useEffect, useState } from 'react';
import { staffApi } from '../../lib/api.js';
import { PageHeader } from '../../components/ui.jsx';
export default function BillingSettings() {
  const [form,setForm] = useState(null), [message,setMessage] = useState(''), [busy,setBusy] = useState(false);
  useEffect(() => { staffApi.get('/admin/billing-settings').then(setForm).catch(e => setMessage(e.message)); }, []);
  const save = async () => {
    setBusy(true); setMessage('');
    try { await staffApi.patch('/admin/billing-settings', { ...form, gstRate: Number(form.gstRate), vatRate: Number(form.vatRate) }); setMessage('Saved. Applies to bills generated from now on.'); }
    catch(e) { setMessage(e.message); } finally { setBusy(false); }
  };
  return <div><PageHeader title="Billing settings" subtitle="Set taxes for new bills. Generated and paid bills keep their original rates." />
    {form && <div className="glass max-w-xl space-y-5 rounded-3xl p-5">{[['gst','GST','Food, Soft Drinks and Tobacco. Split equally into CGST and SGST.'],['vat','VAT','Bar items only.']].map(([key,label,hint]) => <div key={key}>
      <label className="flex items-center gap-3 text-lg font-bold"><input type="checkbox" checked={form[key+'Enabled']} onChange={e => setForm({...form,[key+'Enabled']:e.target.checked})} />Enable {label}</label>
      <p className="my-2 text-sm text-content/75">{hint}</p>
      <label>{label} rate (%)<input className="input mt-2" type="number" min="0" max="100" step="0.01" value={form[key+'Rate']} onChange={e => setForm({...form,[key+'Rate']:e.target.value})} /></label>
    </div>)}<p className="text-sm text-content/75">Tax is added after the waiter’s bill discount. Grand total rounds to the nearest rupee. Enter the rates applicable to your business; both taxes start disabled.</p>
    <button className="btn-primary" disabled={busy || ['gstRate','vatRate'].some(k => form[k] === '' || !Number.isFinite(Number(form[k])) || Number(form[k]) < 0 || Number(form[k]) > 100)} onClick={save}>{busy ? 'Saving…' : 'Save settings'}</button></div>}
    {message && <p role="status" className="mt-4">{message}</p>}</div>;
}
