export const BAR_BASE_DOMAIN =
  process.env.EXPO_PUBLIC_BAR_BASE_DOMAIN?.replace(/^https?:\/\//, '').replace(/\/+$/, '') || 'bareasy.oclocksoftware.info';

export const DEFAULT_API_ORIGIN =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || '';

const RESERVED_SLUGS = new Set(['sass', 'saas', 'www', 'api', 'admin', 'original-bar']);
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

export function normalizeBarSlug(raw = '') {
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9-]/g, '');
}

export function resolveBarInput(raw = '') {
  const trimmed = String(raw).trim().replace(/\/+$/, '');
  if (!trimmed) return { error: 'Enter your bar name or server URL.' };

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      return { origin: u.origin, label: u.host, isCustomUrl: true };
    } catch {
      return { error: 'Enter a valid server URL.' };
    }
  }

  if (trimmed.includes('.') || trimmed.includes(':')) {
    try {
      const u = new URL(`https://${trimmed}`);
      return { origin: u.origin, label: u.host, isCustomUrl: true };
    } catch {
      return { error: 'Enter a valid bar domain or name.' };
    }
  }

  const slug = normalizeBarSlug(trimmed);
  if (!SLUG_RE.test(slug) || RESERVED_SLUGS.has(slug)) {
    return { error: 'Enter a valid bar name (letters, numbers, or hyphens).' };
  }
  const host = `${slug}.${BAR_BASE_DOMAIN}`;
  return { origin: `https://${host}`, slug, label: host, isCustomUrl: false };
}

function tryResolveUrlCandidate(candidate) {
  if (!candidate || typeof candidate !== 'string') return null;
  const resolved = resolveBarInput(candidate.trim());
  return resolved?.error ? null : resolved;
}

function readQueryParam(rawUrl, keys) {
  const qIndex = rawUrl.indexOf('?');
  if (qIndex === -1) return '';
  const query = rawUrl.slice(qIndex + 1).split('#')[0];
  for (const part of query.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const k = decodeURIComponent((eq === -1 ? part : part.slice(0, eq)).replace(/\+/g, ' '));
    if (keys.includes(k)) {
      return eq === -1 ? '' : decodeURIComponent(part.slice(eq + 1).replace(/\+/g, ' '));
    }
  }
  return '';
}

/**
 * Parse a QR payload or deep link URL (e.g. `bareasy://setup?origin=...` or
 * `https://<bar>.bareasy.oclocksoftware.info/app-setup`) into a resolved bar origin.
 */
export function parseBarSetupLink(raw = '', { allowBareSlug = false } = {}) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed);
      const candidate = obj?.origin || obj?.url || obj?.bar || obj?.slug;
      return tryResolveUrlCandidate(candidate);
    } catch {
      return null;
    }
  }

  const paramKeys = ['origin', 'url', 'bar', 'slug'];

  if (/^bareasy:/i.test(trimmed)) {
    const param = readQueryParam(trimmed, paramKeys);
    if (param) return tryResolveUrlCandidate(param);
    const withoutScheme = trimmed.replace(/^bareasy:\/\//i, '').replace(/^bareasy:/i, '').split(/[?#]/)[0];
    const pathSlug = withoutScheme.replace(/^\/+|\/+$/g, '').replace(/^setup\/?/i, '');
    if (pathSlug && pathSlug.toLowerCase() !== 'setup') {
      return tryResolveUrlCandidate(pathSlug);
    }
    return null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      const isSetupPath = /^\/(?:app-setup|staff\/login)(?:\/|$)/i.test(u.pathname || '');
      if (!allowBareSlug && !isSetupPath) return null;
      const param = readQueryParam(trimmed, paramKeys);
      if (param) return tryResolveUrlCandidate(param);
      return tryResolveUrlCandidate(u.origin);
    } catch {
      return null;
    }
  }

  if (allowBareSlug && !/\s/.test(trimmed) && (SLUG_RE.test(trimmed.toLowerCase()) || trimmed.includes('.'))) {
    return tryResolveUrlCandidate(trimmed);
  }
  return null;
}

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
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
  del: (path) => request('DELETE', path),
};
