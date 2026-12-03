import crypto from 'node:crypto';
import { computeBill, buildPrintableBill } from './billService.js';
import { getBillingSettings } from './billingSettings.js';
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

// Read-only customer landing state. Closed sessions never authorize mutations.
export async function findCustomerViewMembership(deviceId) {
  const active = await findMembership(deviceId);
  if (active) return active;
  return prisma.member.findFirst({
    where: { deviceId, approved: true, session: { status: 'CLOSED' } },
    include: { session: true },
    orderBy: [{ session: { closedAt: 'desc' } }, { id: 'desc' }],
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

// Denial removes only a pending membership, never the shared session or its orders.
export async function denyMember(owner, memberId) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.member.findUnique({ where: { id: memberId } });
    if (!target || target.sessionId !== owner.sessionId) throw new HttpError(404, 'Member not found');
    const removed = await tx.member.deleteMany({ where: { id: target.id, sessionId: owner.sessionId, approved: false, isOwner: false } });
    if (!removed.count) throw new HttpError(409, 'Only pending join requests can be denied');
    await audit(tx, { sessionId: owner.sessionId, actorType: 'CUSTOMER', actorId: owner.id, action: 'MEMBER_DENIED', data: { memberId: target.id, name: target.name } });
    return target;
  });
}

// The same booking lock as send/claim prevents a new round racing bill generation.
async function requireVerifiedRounds(tx, sessionId) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${sessionId}))`;
  const session = await tx.session.findUnique({ where: { id: sessionId } });
  if (!session) throw new HttpError(409, 'No active session');
  if (session.bookingId) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${session.bookingId}))`;
  const unverified = await tx.round.count({ where: {
    OR: [{ sessionId, status: 'CLAIMED', ackedAt: null }, ...(session.bookingId ? [{ bookingId: session.bookingId, status: 'SENT' }] : [])],
  } });
  if (unverified) throw new HttpError(409, 'Waiter verification is pending for one or more rounds');
}

// Customer (owner) or staff (customer asked the waiter for the bill) turns an OPEN tab into BILLING.
// actor = { sessionId, type: 'CUSTOMER'|'STAFF', id }
export async function requestBill(actor) {
  return prisma.$transaction(async (tx) => {
    await requireVerifiedRounds(tx, actor.sessionId);
    const legacy = await tx.orderItem.findMany({ where: { sessionId: actor.sessionId, typeSnapshot: null } });
    for (const item of legacy) {
      const menu = await tx.menuItem.findUnique({ where: { id: item.menuItemId } });
      if (menu) await tx.orderItem.update({ where: { id: item.id }, data: { typeSnapshot: menu.type } });
    }
    const settings = await getBillingSettings(tx);
    if ((settings.gstEnabled || settings.vatEnabled) && await tx.orderItem.count({ where: { sessionId: actor.sessionId, typeSnapshot: null, status: { not: 'VOIDED' } } })) throw new HttpError(409, 'An older order has no tax category. Ask the manager to disable taxes before generating this legacy bill.');
    const res = await tx.session.updateMany({ where: { id: actor.sessionId, status: 'OPEN' }, data: { status: 'BILLING', billingSettings: settings, billingGeneratedAt: new Date() } });
    if (res.count === 0) throw new HttpError(409, 'Bill already requested');
    await audit(tx, { sessionId: actor.sessionId, actorType: actor.type, actorId: actor.id, action: 'BILL_REQUESTED', data: {} });
  });
}

// Close = free the seats after payment. Allowed for the tab owner, the waiter or the manager (all audited),
// but never while anything is DISPUTED / VOID_REQUESTED, and only once the bill was requested.
// actor = { type: 'CUSTOMER'|'STAFF'|'MANAGER', id, label }; method = CASH | UPI | CARD (staff) | CUSTOMER_REPORTED
export async function closeSession(actor, sessionId, method, expectedTotal) {
  return prisma.$transaction(async (tx) => {
    await requireVerifiedRounds(tx, sessionId);
    const s = await tx.session.findUnique({ where: { id: sessionId } });
    if (!s) throw new HttpError(404, 'Session not found');
    if (s.status !== 'BILLING') throw new HttpError(409, 'Request the bill first, then close the tab');
    const blockers = await tx.orderItem.count({ where: { sessionId, status: { in: ['DISPUTED', 'VOID_REQUESTED'] } } });
    if (blockers > 0) throw new HttpError(409, `${blockers} disputed or void-pending item(s) must be resolved first`);
    // Record the payment: amount is recomputed on the server from CONFIRMED items only (rule 10).
    const confirmed = await tx.orderItem.findMany({ where: { sessionId, status: 'CONFIRMED' } });
    const paidTotal = computeBill(confirmed, 1, s).total;
    if (expectedTotal !== undefined && expectedTotal !== paidTotal) throw new HttpError(409, 'Bill amount changed. Reopen payment and check the updated total.');
    await tx.session.update({ where: { id: sessionId }, data: { status: 'CLOSED', closedAt: new Date(), paymentMethod: method, paidTotal } });
    const receipt = await buildPrintableBill(sessionId, tx);
    receipt.cashier = actor.label;
    await tx.session.update({ where: { id: sessionId }, data: { receiptSnapshot: JSON.parse(JSON.stringify(receipt)) } });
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
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${sessionId}))`;
    const s = await tx.session.findUnique({ where: { id: sessionId } });
    if (!s) throw new HttpError(404, 'Session not found');
    if (!ACTIVE.includes(s.status)) throw new HttpError(409, 'Session is already closed');
    const items = await tx.orderItem.findMany({ where: { sessionId } });
    const unpaidTotal = computeBill(items, 1, s).total;
    await tx.session.update({ where: { id: sessionId }, data: { status: 'CLOSED', closedAt: new Date(), paymentMethod: 'ESCAPED', paidTotal: 0, unpaidTotal } });
    if (s.bookingId) await tx.booking.update({ where: { id: s.bookingId }, data: { status: 'CLOSED' } });
    await audit(tx, {
      sessionId, actorType: actor.type, actorId: actor.id, action: 'SESSION_ESCAPED',
      data: { reason, by: actor.label, unpaidTotal, pending: items.filter((i) => i.status === 'PENDING').length, unresolved: items.filter((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED').length },
    });
  });
}

const INVITE_TTL_MS = 10 * 60 * 1000;
const INVITE_MAX_USES = 5;

// The owner shows this QR to friends at the table. Scanning it requests approval from the owner.
export async function createInvite(owner) {
  return prisma.$transaction(async (tx) => {
    const token = crypto.randomBytes(12).toString('base64url');
    const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS);
    const res = await tx.session.updateMany({ where: { id: owner.sessionId, status: { in: ACTIVE } }, data: { inviteToken: token, inviteExpiresAt, inviteUses: 0 } });
    if (res.count === 0) throw new HttpError(409, 'Tab is closed');
    await audit(tx, { sessionId: owner.sessionId, actorType: 'CUSTOMER', actorId: owner.id, action: 'INVITE_CREATED', data: { minutes: INVITE_TTL_MS / 60000 } });
    return { token, expiresAt: inviteExpiresAt };
  });
}

export async function joinByInvite(token, deviceId, name) {
  return prisma.$transaction(async (tx) => {
    const found = await tx.session.findFirst({ where: { inviteToken: token } });
    if (!found) throw new HttpError(404, 'This invite is not valid');
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${found.id}))`;
    const s = await tx.session.findUnique({ where: { id: found.id } });
    if (!ACTIVE.includes(s.status) || !s.inviteExpiresAt || s.inviteExpiresAt < new Date()) throw new HttpError(410, 'This invite has expired. Ask your friend for a new one.');
    const existing = await tx.member.findUnique({ where: { sessionId_deviceId: { sessionId: s.id, deviceId } } });
    if (existing) return { session: s, member: existing };
    if (s.inviteUses >= INVITE_MAX_USES) throw new HttpError(410, 'This invite has been used up. Ask your friend for a new one.');
    const count = await tx.member.count({ where: { sessionId: s.id } });
    const member = await tx.member.create({ data: { sessionId: s.id, deviceId, name: name || `Guest ${count}`, isOwner: false, approved: false } });
    await tx.session.update({ where: { id: s.id }, data: { inviteUses: { increment: 1 } } });
    await audit(tx, { sessionId: s.id, actorType: 'CUSTOMER', actorId: member.id, action: 'MEMBER_JOIN_REQUESTED', data: { name: member.name } });
    return { session: s, member };
  });
}

// Any member (even one still waiting for approval) can flag "this is not my table / something is wrong" to the manager.
export async function reportProblem(member, note) {
  return prisma.$transaction(async (tx) => {
    const recent = await tx.auditLog.findFirst({ where: { sessionId: member.sessionId, actorId: member.id, action: 'CUSTOMER_REPORT', createdAt: { gte: new Date(Date.now() - 5 * 60_000) } } });
    if (recent) return; // idempotent: one report per member per 5 minutes
    await audit(tx, { sessionId: member.sessionId, actorType: 'CUSTOMER', actorId: member.id, action: 'CUSTOMER_REPORT', data: { member: member.name, waitingForApproval: !member.approved, note: note || null } });
  });
}
