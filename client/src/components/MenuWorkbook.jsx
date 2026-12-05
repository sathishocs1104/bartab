import { useRef, useState } from 'react';
import { staffSession } from '../lib/api.js';

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
async function request(path, options = {}) {
  const response = await fetch(`/api/admin/menu/${path}`, {
    ...options, credentials: 'same-origin', headers: { Authorization: `Bearer ${staffSession.get()?.token || ''}`, ...options.headers },
  });
  if (response.status === 401) { staffSession.clear(); window.dispatchEvent(new Event('bt-staff-logout')); }
  return response;
}

export default function MenuWorkbook({ onImported }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const input = useRef(null);
  const working = useRef(false);
  const download = async (sample) => {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try {
      const response = await request(`workbook${sample ? '?sample=true' : ''}`);
      if (!response.ok) throw new Error((await response.json()).error || 'Download failed');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = `menu-${sample ? 'sample' : 'export'}.xlsx`;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(e.message); }
    finally { working.current = false; setBusy(false); }
  };
  const upload = async (file) => {
    if (!file || working.current) return;
    setResult(null); setError('');
    if (!/\.xlsx$/i.test(file.name) || file.size > 2 * 1024 * 1024 || !file.size) {
      setError('Choose a non-empty .xlsx file up to 2 MB.'); return;
    }
    working.current = true; setBusy(true);
    try {
      const response = await request('import', { method: 'POST', headers: { 'Content-Type': MIME }, body: file });
      const data = await response.json();
      if (data.total !== undefined) setResult(data);
      if (!response.ok) throw new Error(data.error || 'Import failed. No changes were saved.');
      await onImported();
    } catch (e) { setError(e.message); }
    finally { working.current = false; setBusy(false); }
  };
  return <section className="glass mb-5 rounded-2xl p-4" aria-label="Excel menu import and export">
    <h2 className="font-bold">Import / export menu (XLSX)</h2>
    <p className="mt-1 text-sm text-content/75">Download the sample or export your menu, edit the Menu sheet, then import it. Matching servings update; new servings are added. Invalid rows are skipped. Prices are in rupees.</p>
    <p className="mt-1 text-xs text-content/65">Type = Bar / Food / Beverages / Tobacco. Subcategory = Rum, Whisky, Starters, etc. Keep exported Item IDs when editing. Maximum 2 MB / 2000 rows.</p>
    <div className="mt-3 flex flex-wrap gap-2">
      <button className="btn-ghost !w-auto" disabled={busy} onClick={() => download(true)}>Sample XLSX</button>
      <button className="btn-ghost !w-auto" disabled={busy} onClick={() => download(false)}>Export menu</button>
      <button className="btn-primary !w-auto" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Processing…' : 'Import XLSX'}</button>
      <input ref={input} className="hidden" type="file" accept=".xlsx" aria-label="Import menu workbook" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; upload(file); }} />
    </div>
    {error && <p role="alert" className="mt-3 whitespace-pre-wrap text-rose-glow">{error}</p>}
    {result && <div className="mt-3" role="status">
      <p className="font-semibold">{result.total} rows · {result.created} added · {result.updated} updated · {result.skipped} skipped</p>
      {!!result.errors?.length && <div className="mt-2 max-h-80 overflow-auto rounded-xl border border-line/20 p-3">
        <p className="mb-2 text-sm">Correct these rows and re-import. Successfully imported rows will update when imported again.</p>
        <ul className="space-y-2 text-sm">{result.errors.map((entry) => <li key={entry.row}><b>Row {entry.row}{entry.name ? ` — ${entry.name}` : ''}</b><ul className="ml-4 list-disc">{entry.messages.map((message, index) => <li key={index}>{message}</li>)}</ul></li>)}</ul>
      </div>}
    </div>}
  </section>;
}
