import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi } from '../../lib/api.js';
import { PageHeader } from '../../components/ui.jsx';

const EMPTY_PRINTER = { name: '', ipAddress: '', port: '9100', paperWidth: 80, isActive: true };

function isValidIpv4(value) {
  const s = String(value || '').trim();
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!match) return false;
  return match.slice(1).every((octet) => {
    const n = Number(octet);
    return n >= 0 && n <= 255 && String(n) === octet;
  });
}

export default function BillingSettings() {
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [printers, setPrinters] = useState([]);
  const [printersLoading, setPrintersLoading] = useState(true);
  const [printerMsg, setPrinterMsg] = useState('');
  const [printerErr, setPrinterErr] = useState('');
  const [editingId, setEditingId] = useState(null); // null | 'new' | printer.id
  const [draft, setDraft] = useState(EMPTY_PRINTER);
  const [printerBusy, setPrinterBusy] = useState(false);
  const [testingId, setTestingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    staffApi.get('/admin/billing-settings').then(setForm).catch((e) => setMessage(e.message));
    staffApi
      .get('/printers')
      .then((res) => setPrinters(res?.printers || []))
      .catch((e) => setPrinterErr(e.message))
      .finally(() => setPrintersLoading(false));
  }, []);

  const upiTrimmed = (form?.upiId ?? '').trim();
  const upiValid = upiTrimmed === '' || (upiTrimmed.includes('@') && !/\s/.test(upiTrimmed));

  const save = async () => {
    setBusy(true);
    setMessage('');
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
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  };

  const draftName = draft.name.trim();
  const draftIp = draft.ipAddress.trim();
  const draftPortNum = Number(draft.port);
  const draftIpValid = draftIp !== '' && isValidIpv4(draftIp);
  const draftPortValid = Number.isInteger(draftPortNum) && draftPortNum >= 1 && draftPortNum <= 65535;
  const draftDuplicate = printers.some(
    (p) => p.id !== editingId && p.ipAddress === draftIp && Number(p.port) === draftPortNum
  );
  const draftValid = !!draftName && draftIpValid && draftPortValid && !draftDuplicate;

  const openAdd = () => {
    setEditingId('new');
    setDraft(EMPTY_PRINTER);
    setPrinterErr('');
    setPrinterMsg('');
    setConfirmDeleteId(null);
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setDraft({
      name: p.name,
      ipAddress: p.ipAddress,
      port: String(p.port ?? 9100),
      paperWidth: Number(p.paperWidth) === 58 ? 58 : 80,
      isActive: p.isActive !== false,
    });
    setPrinterErr('');
    setPrinterMsg('');
    setConfirmDeleteId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(EMPTY_PRINTER);
  };

  const savePrinter = async () => {
    if (!draftValid || printerBusy) return;
    setPrinterBusy(true);
    setPrinterErr('');
    setPrinterMsg('');
    const payload = {
      name: draftName,
      ipAddress: draftIp,
      port: draftPortNum,
      paperWidth: Number(draft.paperWidth) === 58 ? 58 : 80,
      isActive: !!draft.isActive,
    };
    try {
      if (editingId === 'new') {
        const res = await staffApi.post('/printers', payload);
        setPrinters((prev) => [...prev, res.printer]);
        setPrinterMsg(`✓ Added "${res.printer.name}" (${res.printer.ipAddress}:${res.printer.port}).`);
      } else {
        const res = await staffApi.put(`/printers/${editingId}`, payload);
        setPrinters((prev) => prev.map((p) => (p.id === editingId ? res.printer : p)));
        setPrinterMsg(`✓ Updated "${res.printer.name}".`);
      }
      setEditingId(null);
      setDraft(EMPTY_PRINTER);
    } catch (e) {
      setPrinterErr(e.message);
    } finally {
      setPrinterBusy(false);
    }
  };

  const toggleActive = async (p) => {
    if (printerBusy) return;
    setPrinterErr('');
    setPrinterMsg('');
    try {
      const res = await staffApi.put(`/printers/${p.id}`, { isActive: !p.isActive });
      setPrinters((prev) => prev.map((item) => (item.id === p.id ? res.printer : item)));
      setPrinterMsg(`✓ "${res.printer.name}" is now ${res.printer.isActive ? 'active' : 'inactive'}.`);
    } catch (e) {
      setPrinterErr(e.message);
    }
  };

  const deletePrinter = async (p) => {
    if (printerBusy) return;
    setPrinterBusy(true);
    setPrinterErr('');
    setPrinterMsg('');
    try {
      await staffApi.del(`/printers/${p.id}`);
      setPrinters((prev) => prev.filter((item) => item.id !== p.id));
      setConfirmDeleteId(null);
      if (editingId === p.id) setEditingId(null);
      setPrinterMsg(`✓ Deleted "${p.name}".`);
    } catch (e) {
      setPrinterErr(e.message);
    } finally {
      setPrinterBusy(false);
    }
  };

  const testPrint = async (p) => {
    if (testingId) return;
    setTestingId(p.id);
    setPrinterErr('');
    setPrinterMsg('');
    try {
      const r = await staffApi.post(`/printers/${p.id}/test`, {});
      const pr = r.printer || p;
      setPrinterMsg(`✓ Test print sent to ${pr.name} (${pr.ipAddress}:${pr.port}, ${pr.paperWidth}mm).`);
    } catch (e) {
      setPrinterErr(`${p.name}: ${e.message}`);
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle="Configure UPI payment ID, taxes, and WiFi thermal printers for your bar.">
        <Link
          to="/admin/audit"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border border-violet-500/25 bg-violet-500/10 px-4 py-2 text-sm font-bold text-accent shadow-sm transition hover:bg-violet-500/20 active:scale-95"
        >
          <span aria-hidden="true">🔍</span>
          <span>Audit Log</span>
          <span aria-hidden="true">→</span>
        </Link>
      </PageHeader>
      {form && (
        <div className="glass max-w-3xl space-y-5 rounded-3xl p-5">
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-lg font-bold">WiFi Thermal Printers (ESC/POS)</div>
                <p className="mt-1 text-sm text-content/75">Configure one or more local network thermal printers (port 9100) for direct bill printing.</p>
              </div>
              <button
                type="button"
                onClick={openAdd}
                className="rounded-xl border border-violet-500/40 bg-violet-500/15 px-3.5 py-2 text-xs font-bold text-accent transition-colors hover:bg-violet-500/25"
              >
                + Add Printer
              </button>
            </div>

            {printerErr && (
              <p role="alert" className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-glow">
                {printerErr}
              </p>
            )}
            {printerMsg && (
              <p role="status" className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                {printerMsg}
              </p>
            )}

            {editingId !== null && (
              <div className="rounded-2xl border border-violet-500/35 bg-violet-500/5 p-4 space-y-3">
                <div className="text-sm font-bold text-accent">
                  {editingId === 'new' ? 'Add Thermal Printer' : 'Edit Thermal Printer'}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <label className="block text-xs font-semibold sm:col-span-2">
                    Printer Name *
                    <input
                      className="input mt-1 font-normal"
                      type="text"
                      placeholder="e.g. Kitchen Printer"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    />
                  </label>
                  <label className="block text-xs font-semibold sm:col-span-1">
                    IP Address *
                    <input
                      className="input mt-1 font-normal"
                      type="text"
                      placeholder="192.168.1.204"
                      value={draft.ipAddress}
                      onChange={(e) => setDraft({ ...draft, ipAddress: e.target.value })}
                    />
                  </label>
                  <label className="block text-xs font-semibold sm:col-span-1">
                    Port *
                    <input
                      className="input mt-1 font-normal"
                      type="number"
                      min="1"
                      max="65535"
                      value={draft.port}
                      onChange={(e) => setDraft({ ...draft, port: e.target.value })}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold">Paper Width:</span>
                    {[80, 58].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setDraft({ ...draft, paperWidth: w })}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                          Number(draft.paperWidth) === w
                            ? 'border-violet-500 bg-violet-500/15 text-accent'
                            : 'border-line/20 bg-tint/5 text-content/75 hover:bg-tint/10'
                        }`}
                      >
                        {w}mm
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!draft.isActive}
                      onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                    />
                    Active
                  </label>
                </div>

                {draftIp !== '' && !draftIpValid && (
                  <p className="text-xs font-semibold text-rose-glow">Enter a valid IPv4 address (e.g. 192.168.1.204).</p>
                )}
                {!draftPortValid && (
                  <p className="text-xs font-semibold text-rose-glow">Port must be between 1 and 65535.</p>
                )}
                {draftIpValid && draftPortValid && draftDuplicate && (
                  <p className="text-xs font-semibold text-rose-glow">A printer with this IP address and port already exists.</p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!draftValid || printerBusy}
                    onClick={savePrinter}
                    className="btn-primary !min-h-[38px] !px-4 !py-1.5 text-xs"
                  >
                    {printerBusy ? 'Saving…' : editingId === 'new' ? 'Save Printer' : 'Update Printer'}
                  </button>
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="rounded-xl border border-line/20 px-3.5 py-2 text-xs font-bold text-content/75 hover:bg-tint/10"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {printersLoading ? (
              <p className="text-sm text-content/60">Loading printers…</p>
            ) : printers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line/25 p-4 text-center text-sm text-content/70">
                No WiFi thermal printers configured yet. Click <span className="font-semibold text-accent">+ Add Printer</span> to add one.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-line/15">
                <table className="w-full text-left text-sm">
                  <thead className="bg-tint/5 text-xs uppercase text-content/65">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Printer Name</th>
                      <th className="px-3 py-2.5 font-semibold">IP Address</th>
                      <th className="px-3 py-2.5 font-semibold">Port</th>
                      <th className="px-3 py-2.5 font-semibold">Paper Width</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/10">
                    {printers.map((p) => (
                      <tr key={p.id} className={!p.isActive ? 'opacity-65' : ''}>
                        <td className="px-3 py-2.5 font-bold">{p.name}</td>
                        <td className="px-3 py-2.5 font-mono text-xs">{p.ipAddress}</td>
                        <td className="px-3 py-2.5 font-mono text-xs">{p.port}</td>
                        <td className="px-3 py-2.5">
                          <span className="rounded-lg border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-xs font-bold text-accent">
                            {p.paperWidth}mm
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={!!p.isActive}
                            aria-label={`Toggle ${p.name} active`}
                            onClick={() => toggleActive(p)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold transition-colors ${
                              p.isActive
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-500/15 text-content/65'
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${p.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                            {p.isActive ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {confirmDeleteId === p.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-rose-glow">Delete?</span>
                              <button
                                type="button"
                                disabled={printerBusy}
                                onClick={() => deletePrinter(p)}
                                className="rounded-lg bg-rose-600 px-2 py-1 text-xs font-bold text-white hover:bg-rose-700"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-line/20 px-2 py-1 text-xs font-bold text-content/75"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!!testingId || !p.isActive}
                                onClick={() => testPrint(p)}
                                className="rounded-lg border border-indigo-400/40 bg-indigo-500/10 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-500/20 disabled:opacity-45 dark:text-indigo-200"
                              >
                                {testingId === p.id ? 'Sending…' : 'Test'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(p)}
                                className="rounded-lg border border-line/20 px-2.5 py-1 text-xs font-bold text-content/80 hover:bg-tint/10"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(p.id)}
                                className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-xs font-bold text-rose-glow hover:bg-rose-500/20"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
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
