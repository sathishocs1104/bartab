import { platformDb, tenantDb } from '../db.js';
import { tenantContext } from '../tenantContext.js';
import { HttpError } from '../errors.js';

export const platformHost = () => (process.env.SAAS_HOST || 'sass.bareasy.oclocksoftware.info').toLowerCase();
export const baseHost = () => (process.env.BAR_BASE_DOMAIN || 'bareasy.oclocksoftware.info').toLowerCase();
export const legacyHost = () => (process.env.LEGACY_BAR_HOST || baseHost()).toLowerCase();
export const hostOf = value => { try { return new URL(`http://${value}`).hostname.toLowerCase().replace(/^\[|\]$/g, ''); } catch { return ''; } };
export async function resolveHost(host) {
  if (host === platformHost() || (process.env.NODE_ENV !== 'production' && host === 'platform.localhost')) return { platform: true };
  const bar = await platformDb.bar.findUnique({ where: { hostname: host }, select: { id: true, name: true, schemaName: true, enabled: true, accessVersion: true, hostname: true } });
  if (bar) {
    if (!bar.enabled) throw new HttpError(403, 'This bar is disabled. Contact the platform administrator.');
    return { bar, db: tenantDb(bar.schemaName) };
  }
  if (host === legacyHost() || (process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1', '::1'].includes(host))) return { db: platformDb };
  throw new HttpError(404, 'Bar not found');
}
export async function resolveTenant(req, _res, next) {
  try {
    // Use Host, not a client-supplied tenant ID or X-Forwarded-Host.
    const context = await resolveHost(hostOf(req.headers.host));
    tenantContext.run(context, () => next());
  } catch (e) { next(e); }
}
export function barOnly(_req, _res, next) {
  next(tenantContext.getStore()?.platform ? new HttpError(404, 'Bar routes are not available on the platform domain') : undefined);
}
