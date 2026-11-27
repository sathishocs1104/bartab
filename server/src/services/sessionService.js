import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { audit } from './audit.js';


const ACTIVE = ['OPEN', 'BILLING'];

// Latest non-closed session this device belongs to (approved or not).
export function findMembership(deviceId, db = prisma) {
  return db.member.findFirst({
    where: { deviceId, session: { status: { in: ACTIVE } } },
    include: { session: true },
    orderBy: { id: 'desc' },
  });
}

export async function requireMembership(deviceId, { approved = true, owner = false } = {}) {
  const m = await findMembership(deviceId);
  if (!m) throw new HttpError(404, 'No active tab');
  if (approved && !m.approved) throw new HttpError(403, 'Waiting for owner approval');
  if (owner && !m.isOwner) throw new HttpError(403, 'Only the tab owner can do this');
  return m;
}

export async function approveMember(owner, memberId) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.member.findUnique({ where: { id: memberId } });
    // Never trust a client-supplied id: it must belong to the owner's own session.
    if (!target || target.sessionId !== owner.sessionId) throw new HttpError(404, 'Member not found');
    if (target.approved) return target;
    const updated = await tx.member.update({ where: { id: target.id }, data: { approved: true } });
    await audit(tx, { sessionId: owner.sessionId, actorType: 'CUSTOMER', actorId: owner.id, action: 'MEMBER_APPROVED', data: { memberId: target.id, name: target.name } });
    return updated;
  });
}

export async function requestBill(owner) {
  return prisma.$transaction(async (tx) => {
    const res = await tx.session.updateMany({ where: { id: owner.sessionId, status: 'OPEN' }, data: { status: 'BILLING' } });
    if (res.count === 0) throw new HttpError(409, 'Bill already requested');
    await audit(tx, { sessionId: owner.sessionId, actorType: 'CUSTOMER', actorId: owner.id, action: 'BILL_REQUESTED', data: {} });
  });
}

// Close = free the seats after payment. Allowed for the tab owner, the waiter or the manager (all audited),
// but never while anything is DISPUTED / VOID_REQUESTED, and only once the bill was requested.
// actor = { type: 'CUSTOMER'|'STAFF'|'MANAGER', id, label }; method = CASH | UPI | CARD (staff) | CUSTOMER_REPORTED
export async function closeSession(actor, sessionId, method) {
  return prisma.$transaction(async (tx) => {
    const s = await tx.session.findUnique({ where: { id: sessionId } });
    if (!s) throw new HttpError(404, 'Session not found');
    if (s.status !== 'BILLING') throw new HttpError(409, 'Request the bill first, then close the tab');
    const blockers = await tx.orderItem.count({ where: { sessionId, status: { in: ['DISPUTED', 'VOID_REQUESTED'] } } });
    if (blockers > 0) throw new HttpError(409, `${blockers} disputed or void-pending item(s) must be resolved first`);
    // Record the payment: amount is recomputed on the server from CONFIRMED items only (rule 10).
    const confirmed = await tx.orderItem.findMany({ where: { sessionId, status: 'CONFIRMED' } });
    const paidTotal = confirmed.reduce((n, i) => n + i.priceSnapshot * i.qty, 0);
    await tx.session.update({ where: { id: sessionId }, data: { status: 'CLOSED', closedAt: new Date(), paymentMethod: method, paidTotal } });
    if (s.bookingId) await tx.booking.update({ where: { id: s.bookingId }, data: { status: 'CLOSED' } });
    await audit(tx, { sessionId, actorType: actor.type, actorId: actor.id, action: 'SESSION_CLOSED', data: { by: actor.label, method, paidTotal } });
  });
}

// Manager: force-close a stuck session so the seats are free again. Items are kept (never deleted).
export async function resetSession(manager, sessionId, reason) {
  return prisma.$transaction(async (tx) => {
    const res = await tx.session.updateMany({ where: { id: sessionId, status: { in: ACTIVE } }, data: { status: 'CLOSED', closedAt: new Date() } });
    if (res.count === 0) throw new HttpError(409, 'Session is not active');
    const s = await tx.session.findUnique({ where: { id: sessionId } });
    if (s.bookingId) await tx.booking.update({ where: { id: s.bookingId }, data: { status: 'CLOSED' } });
    await audit(tx, { sessionId, actorType: 'MANAGER', actorId: manager.id, action: 'SESSION_RESET', data: { reason, by: manager.name } });
  });
}

// Customer left without paying. Waiter or manager can close the tab (any state, even with unresolved items) so the
// seats are free again. A reason is mandatory; what they owed (CONFIRMED items only, rule 10) is recorded as unpaid.
// actor = { type: 'STAFF'|'MANAGER', id, label }
export async function closeAsEscaped(actor, sessionId, reason) {
  return prisma.$transaction(async (tx) => {
    const s = await tx.session.findUnique({ where: { id: sessionId } });
    if (!s) throw new HttpError(404, 'Session not found');
    if (!ACTIVE.includes(s.status)) throw new HttpError(409, 'Session is already closed');
    const items = await tx.orderItem.findMany({ where: { sessionId } });
    const unpaidTotal = items.filter((i) => i.status === 'CONFIRMED').reduce((n, i) => n + i.priceSnapshot * i.qty, 0);
    await tx.session.update({ where: { id: sessionId }, data: { status: 'CLOSED', closedAt: new Date(), paymentMethod: 'ESCAPED', paidTotal: 0, unpaidTotal } });
    if (s.bookingId) await tx.booking.update({ where: { id: s.bookingId }, data: { status: 'CLOSED' } });
    await audit(tx, {
      sessionId, actorType: actor.type, actorId: actor.id, action: 'SESSION_ESCAPED',
      data: { reason, by: actor.label, unpaidTotal, pending: items.filter((i) => i.status === 'PENDING').length, unresolved: items.filter((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED').length },
    });
  });
}
