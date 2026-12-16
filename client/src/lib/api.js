const KEY = 'bt_staff';

export const staffSession = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  set(v) { localStorage.setItem(KEY, JSON.stringify(v)); },
  clear() { localStorage.removeItem(KEY); },
};

async function call(method, url, body, useStaff) {
  const headers = { 'Content-Type': 'application/json' };
  // Customer calls NEVER carry the staff JWT (the server rejects mixed credentials).
  if (useStaff) {
    const s = staffSession.get();
    if (s?.token) headers.Authorization = `Bearer ${s.token}`;
  }
  const res = await fetch(`/api${url}`, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (useStaff && res.status === 401) { staffSession.clear(); window.dispatchEvent(new Event('bt-staff-logout')); }
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = { get: (u) => call('GET', u), post: (u, b = {}) => call('POST', u, b) };
export const staffApi = { get: (u) => call('GET', u, undefined, true), post: (u, b = {}) => call('POST', u, b, true), put: (u, b = {}) => call('PUT', u, b, true), patch: (u, b = {}) => call('PATCH', u, b, true), del: (u) => call('DELETE', u, undefined, true) };
