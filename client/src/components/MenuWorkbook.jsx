import { useEffect, useRef, useState } from 'react';
import { staffSession } from '../lib/api.js';
import { Sheet } from './ui.jsx';

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function request(path, options = {}) {
  if (!navigator.onLine) throw new Error('You are offline. Connect to the internet and try again.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(`/api/admin/menu/${path}`, {
      ...options, signal: controller.signal, credentials: 'same-origin', cache: 'no-store',
      headers: { Authorization: `Bearer ${staffSession.get()?.token || ''}`, ...options.headers },
    });
    if (response.status === 401) {
      staffSession.clear(); window.dispatchEvent(new Event('bt-staff-logout'));
      throw new Error('Your session expired. Sign in again to continue.');
    }
    const isJson = response.headers.get('content-type')?.includes('application/json');
    const data = isJson ? await response.json() : null;
    if (!response.ok) {
      const error = new Error(data?.error || `Request failed (${response.status}). Please try again.`);
      error.report = data?.total !== undefined ? data : null;
      throw error;
    }
    if (options.method === 'POST') {
      if (!data || !Array.isArray(data.rows)) throw new Error('The server returned an unexpected result. Refresh the menu before trying again.');
      return data;
    }
    if (!response.headers.get('content-type')?.includes(MIME)) throw new Error('The server did not return an XLSX file. Please try again.');
    const blob = await response.blob();
    if (!blob.size) throw new Error('The downloaded file was empty. Please try again.');
    return blob;
  } catch (error) {
    if (error.name === 'AbortError' || error instanceof TypeError) {
      throw new Error(options.method === 'POST'
        ? 'Connection lost or request timed out. The import result could not be confirmed. Refresh or export the menu to check before importing again.'
        : 'Download interrupted or timed out. Check your connection and try again.');
    }
    throw error;
  } finally { clearTimeout(timeout); }
}

export default function MenuWorkbook({ onImported }) {
  const [busy, setBusy] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [result, setResult] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const input = useRef(null);
  const working = useRef(false);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  const showReport = (data, file) => {
    setResult({ ...data, file, time: new Date().toISOString() });
    setFilter('ALL'); setReportOpen(true);
  };
  const download = async (sample) => {
    if (working.current) return;
    working.current = true; setBusy(sample ? 'sample' : 'export'); setError(''); setSuccess('');
    try {
      const blob = await request(`workbook${sample ? '?sample=true' : ''}`);
      saveFile(blob, `menu-${sample ? 'sample' : 'export'}.xlsx`);
      setSuccess(`${sample ? 'Sample' : 'Menu export'} is ready. Download started.`);
    } catch (e) { setError(e.message); }
    finally { working.current = false; setBusy(''); }
  };
  const upload = async (file) => {
    if (!file || working.current) return;
    setError(''); setSuccess('');
    if (!/\.xlsx$/i.test(file.name) || file.size > 2 * 1024 * 1024 || !file.size) {
      const message = 'Choose a non-empty .xlsx file up to 2 MB.';
      setError(message);
      showReport({ rows: [{ status: 'ERROR', messages: [message] }] }, file.name);
      return;
    }
    working.current = true; setBusy('import');
    try {
      const data = await request('import', { method: 'POST', headers: { 'Content-Type': MIME }, body: file });
      showReport(data, file.name);
      setSuccess(`Import complete: ${data.created} inserted, ${data.updated} updated, ${data.skipped} skipped, ${data.errorCount} errors.`);
      try { await onImported(); }
      catch { setError('Import saved, but the menu view could not refresh. Reload the page to see the changes.'); }
    } catch (e) {
      setError(e.message);
      showReport(e.report || { rows: [{ status: 'ERROR', messages: [e.message] }] }, file.name);
    } finally { working.current = false; setBusy(''); }
  };
  const reportRows = result?.rows || [];
  const visibleRows = reportRows.filter(row => filter === 'ALL' || (filter === 'IMPORTED' ? ['CREATED', 'UPDATED'].includes(row.status) : row.status === filter));
  const downloadReport = () => {
    const cell = value => '"' + String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g, '""') + '"';
    const rows = [['File', 'Time (UTC)', 'Total rows', 'Inserted count', 'Updated count', 'Skipped count', 'Error count', 'Excel row', 'Item ID', 'Item', 'Type', 'Subcategory', 'Size', 'Status', 'Details'], ...visibleRows.map(row => [result.file, result.time, result.total, result.created, result.updated, result.skipped, result.errorCount, row.row, row.itemId, row.name, row.type, row.category, row.size, row.status, row.messages.join('; ')])];
    saveFile(new Blob(['\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `menu-import-report-${filter.toLowerCase()}.csv`);
  };
  return <section className="glass mb-5 rounded-2xl p-4" aria-label="Excel menu import and export">
    <h2 className="font-bold">Import / export menu (XLSX)</h2>
    <p className="mt-1 text-sm text-content/75">Download the sample or export your menu, edit the Menu sheet, then import it. Matching servings update; new servings are added. Repeated items update in row order; the last valid row wins. Invalid or conflicting rows are reported. Prices are in rupees.</p>
    <p className="mt-1 text-xs text-content/65">Type = Bar / Food / Beverages / Tobacco. Subcategory = Rum, Whisky, Starters, etc. Keep exported Item IDs when editing. Maximum 2 MB / 2000 rows.</p>
    <p className="mt-3 text-sm font-medium text-content/80">Sample includes: 30 ml · 60 ml · Bottle · Beer · Food · Soft drinks · Tobacco</p>
    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:max-w-2xl">
      <button type="button" className="btn !rounded-xl !text-sm bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-[0_6px_16px_-6px_rgba(217,119,6,0.45)] hover:from-amber-600 hover:to-orange-700" disabled={!!busy || !online} onClick={() => download(true)}>
        <svg aria-hidden="true" className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></svg>
        {busy === 'sample' ? 'Preparing sample…' : 'Sample XLSX'}
      </button>
      <button type="button" className="btn !rounded-xl !text-sm bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-[0_6px_16px_-6px_rgba(2,132,199,0.45)] hover:from-sky-600 hover:to-blue-700" disabled={!!busy || !online} onClick={() => download(false)}>
        <svg aria-hidden="true" className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4" /></svg>
        {busy === 'export' ? 'Exporting…' : 'Export menu'}
      </button>
      <button type="button" className="btn !rounded-xl !text-sm bg-gradient-to-r from-[#16A34A] to-[#15803D] text-white shadow-[0_6px_16px_-6px_rgba(21,128,61,0.45)] hover:from-[#15803D] hover:to-[#166534]" disabled={!!busy || !online} onClick={() => input.current?.click()}>
        <svg aria-hidden="true" className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3m-5 5 5-5 5 5M5 16v4h14v-4" /></svg>
        {busy === 'import' ? 'Importing…' : 'Import XLSX'}
      </button>
      <input ref={input} className="hidden" type="file" accept=".xlsx" aria-label="Import menu workbook" disabled={!!busy || !online} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; upload(file); }} />
    </div>
    {!online && <p role="status" className="mt-3 rounded-xl border border-rose-glow/30 bg-rose-glow/10 p-3 text-sm text-rose-glow">You are offline. Reconnect to import or export your menu.</p>}
    {busy && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-accent"><span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />{busy === 'import' ? 'Uploading and checking menu rows. Please keep this page open…' : 'Preparing your XLSX download…'}</p>}
    {success && <p role="status" className="mt-3 rounded-xl border border-mint/30 bg-mint/10 p-3 text-sm text-mint">{success}</p>}
    {error && <p role="alert" className="mt-3 rounded-xl border border-rose-glow/30 bg-rose-glow/10 p-3 text-sm text-rose-glow">{error}</p>}
    {result && <button type="button" className="btn-ghost mt-3 !w-auto !text-sm" onClick={() => setReportOpen(true)}>View last import report</button>}
    <Sheet open={reportOpen} onClose={() => setReportOpen(false)} title="Menu import report">
      <p className="break-all text-sm text-content/70">{result?.file}</p>
      {result?.total !== undefined && <div className="my-3 rounded-xl border border-line/20 bg-tint/5 p-3 text-sm font-semibold">{result.total} rows · {result.created} inserted · {result.updated} updated · {result.skipped} skipped · {result.errorCount} errors</div>}
      <p className="mt-2 text-xs text-content/65">Errors are invalid rows; skipped rows have conflicts. Neither is imported. Correct the details below before re-importing.</p>
      <div className="my-3 flex flex-wrap gap-2" aria-label="Filter import results">
        {[['ALL', 'All'], ['IMPORTED', 'Imported'], ['SKIPPED', 'Skipped'], ['ERROR', 'Errors']].map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`${filter === value ? 'btn-primary' : 'btn-ghost'} !min-h-[40px] !w-auto !rounded-xl !px-3 !text-xs`}>{label} ({reportRows.filter(row => value === 'ALL' || (value === 'IMPORTED' ? ['CREATED', 'UPDATED'].includes(row.status) : row.status === value)).length})</button>)}
      </div>
      <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl border border-line/20 p-2">
        {visibleRows.map((row, index) => <div key={`${row.row}-${index}`} className="rounded-lg bg-tint/5 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><b>{row.row ? `Row ${row.row}` : 'File'}{row.name ? ` · ${row.name}` : ''}{row.size ? ` · ${row.size}` : ''}</b><span className={`text-xs font-bold ${['CREATED', 'UPDATED'].includes(row.status) ? 'text-mint' : 'text-rose-glow'}`}>{row.status}</span></div>
          <p className="mt-1 break-words text-content/75">{row.messages.join('; ')}</p>
        </div>)}
        {!visibleRows.length && <p className="p-4 text-center text-sm text-content/60">No rows in this category.</p>}
      </div>
      <button type="button" className="btn-primary mt-4" disabled={!visibleRows.length} onClick={downloadReport}>Download {filter === 'ALL' ? 'full' : filter.toLowerCase()} report (CSV)</button>
    </Sheet>
  </section>;
}
