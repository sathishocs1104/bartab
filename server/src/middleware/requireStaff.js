import { currentTenant, tenantId } from '../tenantContext.js';
import jwt from 'jsonwebtoken';
import { prisma, platformDb } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';

export function signStaffToken(staff, delegation = null) {
  return jwt.sign({ typ: 'staff', tenant: tenantId(), barVersion: currentTenant()?.bar?.accessVersion ?? 0, ...(delegation && { delegation }), name: staff.name, role: staff.role, version: staff.tokenVersion ?? 0 }, config.jwtSecret, { subject: staff.id, expiresIn: delegation ? '1h' : '12h' });
}

export async function requireStaff(req, _res, next) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) {
    // A customer cookie on a staff route is a role violation, not just a missing login.
    return next(new HttpError(req.cookies?.deviceId ? 403 : 401, 'Staff login required'));
  }
  try {
    const p = jwt.verify(h.slice(7), config.jwtSecret);
    if (p.typ !== 'staff' || (p.tenant || 'legacy') !== tenantId() || (p.barVersion ?? 0) !== (currentTenant()?.bar?.accessVersion ?? 0)) throw new Error('bad type');
    if (p.delegation) {
      const admin = await platformDb.platformAdmin.findUnique({ where: { id: p.delegation.adminId } });
      if (!admin?.active || admin.tokenVersion !== p.delegation.adminVersion) throw new Error('access revoked');
      currentTenant().delegated = true;
    }
    const staff = await prisma.staff.findUnique({ where: { id: p.sub } });
    if (!staff?.active || staff.tokenVersion !== (p.version ?? 0)) throw new Error('account unavailable');
    req.staff = { id: staff.id, name: staff.name, role: staff.role };
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired staff token'));
  }
}

const roleGate = (role) => (req, _res, next) =>
  req.staff.role === role ? next() : next(new HttpError(403, `${role} role required`));

export const requireWaiter = [requireStaff, roleGate('WAITER')];
export const requireManager = [requireStaff, roleGate('MANAGER')];
