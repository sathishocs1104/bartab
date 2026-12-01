import crypto from 'node:crypto';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { audit } from './audit.js';

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const active = ['OPEN', 'BILLING'];
// Grants live durably in the audit log; only hashes are persisted. No schema reset is needed.
export async function createRecovery(staff, bookingId, phone) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${bookingId}))`;
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: { session: true } });
    if (!booking?.session || booking.status !== 'ACTIVE' || !active.includes(booking.session.status)) throw new HttpError(409, 'No active customer session to restore');
    const normalize = (v) => String(v || '').replace(/[\s-]/g, '');
    if (!booking.customerPhone || normalize(phone) !== normalize(booking.customerPhone)) throw new HttpError(400, 'Mobile number does not match this booking');
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    await audit(tx, { sessionId: booking.session.id, actorType: 'STAFF', actorId: staff.id, action: 'ACCESS_RECOVERY_CREATED', data: { tokenHash: hash(token), expiresAt } });
    return { token, expiresAt };
  });
}

export async function claimRecovery(token, deviceId) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new HttpError(404, 'Invalid recovery QR');
  return prisma.$transaction(async (tx) => {
    const grant = await tx.auditLog.findFirst({ where: { action: 'ACCESS_RECOVERY_CREATED', data: { path: ['tokenHash'], equals: hash(token) } } });
    if (!grant) throw new HttpError(404, 'Invalid recovery QR');
    const found = await tx.session.findUnique({ where: { id: grant.sessionId } });
    if (!found?.bookingId) throw new HttpError(410, 'This session cannot be restored');
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${found.bookingId}))`;
    const session = await tx.session.findUnique({ where: { id: found.id } });
    const latest = await tx.auditLog.findFirst({ where: { sessionId: found.id, action: 'ACCESS_RECOVERY_CREATED' }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
    const used = await tx.auditLog.findFirst({ where: { sessionId: found.id, action: 'ACCESS_RECOVERED', data: { path: ['grantId'], equals: grant.id } } });
    if (!active.includes(session.status) || latest?.id !== grant.id || used || Date.parse(grant.data.expiresAt) <= Date.now()) throw new HttpError(410, 'Recovery QR expired or already used. Ask the waiter for a new one.');
    const other = await tx.member.findFirst({ where: { deviceId, sessionId: { not: session.id }, session: { status: { in: active } } } });
    if (other) throw new HttpError(409, 'This phone already belongs to another active table');
    const changed = await tx.session.updateMany({ where: { id: session.id, status: { in: active } }, data: { ownerDeviceId: deviceId, inviteToken: null, inviteExpiresAt: null } });
    if (!changed.count) throw new HttpError(410, 'Session is closed');
    const oldOwner = await tx.member.findFirst({ where: { sessionId: session.id, isOwner: true } });
    await tx.member.updateMany({ where: { sessionId: session.id, isOwner: true }, data: { isOwner: false, approved: false } });
    const member = await tx.member.upsert({ where: { sessionId_deviceId: { sessionId: session.id, deviceId } }, create: { sessionId: session.id, deviceId, name: oldOwner?.name || 'Owner', isOwner: true, approved: true }, update: { isOwner: true, approved: true } });
    await audit(tx, { sessionId: session.id, actorType: 'CUSTOMER', actorId: member.id, action: 'ACCESS_RECOVERED', data: { grantId: grant.id, previousOwnerId: oldOwner?.id, issuedBy: grant.actorId } });
    return { sessionId: session.id, previousDeviceId: session.ownerDeviceId };
  });
}
