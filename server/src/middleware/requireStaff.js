import jwt from 'jsonwebtoken';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';

export function signStaffToken(staff) {
  return jwt.sign({ typ: 'staff', name: staff.name, role: staff.role, version: staff.tokenVersion ?? 0 }, config.jwtSecret, { subject: staff.id, expiresIn: '12h' });
}

export async function requireStaff(req, _res, next) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) {
    // A customer cookie on a staff route is a role violation, not just a missing login.
    return next(new HttpError(req.cookies?.deviceId ? 403 : 401, 'Staff login required'));
  }
  try {
    const p = jwt.verify(h.slice(7), config.jwtSecret);
    if (p.typ !== 'staff') throw new Error('bad type');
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
