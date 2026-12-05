export const DEFAULT_API_ORIGIN =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || 'https://bareasy.oclocksoftware.info';

let currentOrigin = DEFAULT_API_ORIGIN;
let currentToken = null;
let unauthorizedHandler = null;

export function configureApi({ origin, token, onUnauthorized }) {
  if (origin !== undefined) {
    currentOrigin = (origin || DEFAULT_API_ORIGIN).trim().replace(/\/+$/, '');
  }
  if (token !== undefined) {
    currentToken = token;
  }
  if (onUnauthorized !== undefined) {
    unauthorizedHandler = onUnauthorized;
  }
}

export function getApiOrigin() {
  return currentOrigin;
}

export function getApiToken() {
  return currentToken;
}

export function triggerUnauthorized() {
  if (currentToken) unauthorizedHandler?.();
}

async function request(method, path, body, binaryContentType, options = {}) {
  const headers = { Accept: 'application/json' };
  if (binaryContentType) headers['Content-Type'] = binaryContentType;
  else if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (currentToken) headers.Authorization = `Bearer ${currentToken}`;

  const controller = options.timeoutMs ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), options.timeoutMs) : null;
  try {
    const res = await fetch(`${currentOrigin}/api${path}`, {
      method,
      headers,
      ...(controller ? { signal: controller.signal } : {}),
      ...(body !== undefined ? { body: binaryContentType ? body : JSON.stringify(body) } : {}),
    });

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }

    if (!res.ok) {
      if (res.status === 401 && currentToken && path !== '/staff/login') {
        unauthorizedHandler?.();
      }
      const err = new Error(data?.error || data?.message || `Request failed (${res.status}). Please try again.`);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const staffApi = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  postBinary: (path, contentType, body, options) => request('POST', path, body, contentType, options),
  patch: (path, body) => request('PATCH', path, body),
  del: (path) => request('DELETE', path),
};
