import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { audit } from './audit.js';

// The ONLY allowed status transitions. `by` is the role the verified actor must hold.
const RULES = [
  { from: 'CONFIRMED', to: 'VOIDED', by: ['WAITER'], action: 'ITEM_CANCELLED' },
  { from: 'PENDING', to: 'CONFIRMED', by: ['OWNER', 'MEMBER'], action: 'ITEM_CONFIRMED' },
  { from: 'PENDING', to: 'VOIDED', by: ['OWNER', 'MEMBER', 'WAITER'], action: 'ITEM_REJECTED' },
  { from: 'PENDING', to: 'VOID_REQUESTED', by: ['WAITER'], action: 'ITEM_VOID_REQUESTED' },
  { from: 'CONFIRMED', to: 'VOID_REQUESTED', by: ['WAITER'], action: 'ITEM_VOID_REQUESTED' },
  { from: 'VOID_REQUESTED', to: 'VOIDED', by: ['OWNER'], action: 'ITEM_VOID_APPROVED' },
  { from: 'VOID_REQUESTED', to: 'PREVIOUS', by: ['OWNER'], action: 'ITEM_VOID_REJECTED' },
  { from: 'DISPUTED', to: 'CONFIRMED', by: ['MANAGER'], action: 'ITEM_RESOLVED' },
  { from: 'DISPUTED', to: 'VOIDED', by: ['MANAGER'], action: 'ITEM_RESOLVED' },
];

const ACTOR_TYPE = { OWNER: 'CUSTOMER', MEMBER: 'CUSTOMER', WAITER: 'STAFF', MANAGER: 'MANAGER' };

async function previousStatus(tx, itemId) {
  const logs = await tx.auditLog.findMany({ where: { action: 'ITEM_VOID_REQUESTED' }, orderBy: { createdAt: 'desc' }, take: 200 });
  const hit = logs.find((l) => l.data?.itemId === itemId);
  return hit?.data?.from || 'PENDING';
}

/**
 * Single choke point for every item status change.
 * actor = { role: OWNER|MEMBER|WAITER|MANAGER, id }; toStatus may be 'PREVIOUS' (void rejected).
 * Writes the AuditLog row in the same transaction `tx`. Illegal move -> 409, wrong role -> 403.
 */
export async function transition(tx, item, toStatus, actor, extra = {}) {
  const rule = RULES.find((r) => r.from === item.status && r.to === toStatus);
  if (!rule) throw new HttpError(409, `Cannot move item from ${item.status} to ${toStatus}`);
  if (!rule.by.includes(actor.role)) throw new HttpError(403, `${actor.role} cannot perform this action`);

  if (!item.sessionId) throw new HttpError(409, 'Item has not reached the customer yet');
  const session = await tx.session.findUnique({ where: { id: item.sessionId } });
  if (session.status === 'CLOSED') throw new HttpError(409, 'Session is closed');

  const target = toStatus === 'PREVIOUS' ? await previousStatus(tx, item.id) : toStatus;
  // Compare-and-set on the current status guards against double-taps / races.
  const res = await tx.orderItem.updateMany({ where: { id: item.id, status: item.status }, data: { status: target } });
  if (res.count === 0) throw new HttpError(409, 'Item changed, please refresh');

  await audit(tx, {
    sessionId: item.sessionId,
    actorType: ACTOR_TYPE[actor.role],
    actorId: actor.id,
    action: actor.role === 'WAITER' && target === 'VOIDED' ? 'ITEM_CANCELLED' : rule.action,
    data: { itemId: item.id, name: item.nameSnapshot, from: item.status, to: target, ...extra },
  });
  return target;
}

const loadItem = async (tx, id) => {
  const item = await tx.orderItem.findUnique({ where: { id } });
  if (!item) throw new HttpError(404, 'Item not found');
  return item;
};

// Serialize customer reviews with sends so a completed round never gets reopened by a race.
async function lockReview(tx, sessionId) {
  const session = await tx.session.findUnique({ where: { id: sessionId } });
  if (session?.bookingId) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${session.bookingId}))`;
}

// Customer actions — `member` comes from the verified device cookie, never from the body.
export function confirmItem(member, itemId) {
  return prisma.$transaction(async (tx) => {
    await lockReview(tx, member.sessionId);
    const item = await loadItem(tx, itemId);
    if (item.sessionId !== member.sessionId) throw new HttpError(404, 'Item not found');
    await transition(tx, item, 'CONFIRMED', { role: member.isOwner ? 'OWNER' : 'MEMBER', id: member.id });
    return item.sessionId;
  });
}

export function confirmAll(member) {
  return prisma.$transaction(async (tx) => {
    await lockReview(tx, member.sessionId);
    const items = await tx.orderItem.findMany({ where: { sessionId: member.sessionId, status: 'PENDING' } });
    for (const item of items) await transition(tx, item, 'CONFIRMED', { role: member.isOwner ? 'OWNER' : 'MEMBER', id: member.id }, { bulk: true });
    return items.length;
  });
}

export function disputeItem(member, itemId) {
  return prisma.$transaction(async (tx) => {
    await lockReview(tx, member.sessionId);
    const item = await loadItem(tx, itemId);
    if (item.sessionId !== member.sessionId) throw new HttpError(404, 'Item not found');
    if (item.status !== 'PENDING') throw new HttpError(409, 'Only pending items can be rejected');
    await transition(tx, item, 'VOIDED', { role: member.isOwner ? 'OWNER' : 'MEMBER', id: member.id });
  });
}

export function voidDecision(member, itemId, approve) {
  return prisma.$transaction(async (tx) => {
    const item = await loadItem(tx, itemId);
    if (item.status !== 'VOID_REQUESTED') throw new HttpError(409, 'No cancellation request to decide');
    if (item.sessionId !== member.sessionId) throw new HttpError(404, 'Item not found');
    await transition(tx, item, approve ? 'VOIDED' : 'PREVIOUS', { role: 'OWNER', id: member.id });
  });
}

// Waiter actions
export function requestVoid(staff, itemId, reason) {
  return prisma.$transaction(async (tx) => {
    const item = await loadItem(tx, itemId);
    if (item.sessionId) await lockReview(tx, item.sessionId);
    await transition(tx, item, 'VOIDED', { role: 'WAITER', id: staff.id }, { reason });
    return item.sessionId;
  });
}

export function addNote(staff, itemId, note) {
  return prisma.$transaction(async (tx) => {
    const item = await loadItem(tx, itemId);
    const s = item.sessionId ? await tx.session.findUnique({ where: { id: item.sessionId } }) : null;
    if (s?.status === 'CLOSED') throw new HttpError(409, 'Session is closed');
    await tx.orderItem.update({ where: { id: itemId }, data: { waiterNote: note } });
    await audit(tx, { sessionId: item.sessionId, actorType: 'STAFF', actorId: staff.id, action: 'ITEM_NOTE_ADDED', data: { itemId, note } });
    return item.sessionId;
  });
}

// Manager action
export function resolveDispute(manager, itemId, toStatus, reason) {
  return prisma.$transaction(async (tx) => {
    const item = await loadItem(tx, itemId);
    await transition(tx, item, toStatus, { role: 'MANAGER', id: manager.id }, { reason });
    return item.sessionId;
  });
}
