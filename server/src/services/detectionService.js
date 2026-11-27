import { prisma } from '../db.js';

// Collusion signals. They never block anything: they point the manager at tabs/waiters worth a look.
export const FAST_CONFIRM_MS = 12_000; // a human needs longer than this to read a batch, tap Confirm all, review, confirm
export const REPEAT_OWNER_MIN = 3; // one phone owning this many tabs in the window

// sessionId -> number of batches confirmed suspiciously fast after reaching the customer
export async function fastConfirmCounts(sessionIds) {
  if (!sessionIds.length) return {};
  const [logs, items] = await Promise.all([
    prisma.auditLog.findMany({
      where: { sessionId: { in: sessionIds }, action: { in: ['ROUND_CLAIMED', 'ROUND_SENT', 'ITEM_CONFIRMED'] } },
      select: { sessionId: true, action: true, createdAt: true, data: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.orderItem.findMany({ where: { sessionId: { in: sessionIds } }, select: { id: true, roundId: true } }),
  ]);
  const roundOf = Object.fromEntries(items.map((i) => [i.id, i.roundId]));
  const arrival = new Map();
  const roundSession = new Map();
  const firstConfirm = new Map();
  for (const l of logs) {
    const arrived = l.action === 'ROUND_CLAIMED' || (l.action === 'ROUND_SENT' && l.data?.direct);
    if (arrived && l.data?.roundId && !arrival.has(l.data.roundId)) { arrival.set(l.data.roundId, l.createdAt); roundSession.set(l.data.roundId, l.sessionId); }
    else if (l.action === 'ITEM_CONFIRMED') { const r = roundOf[l.data?.itemId]; if (r && !firstConfirm.has(r)) firstConfirm.set(r, l.createdAt); }
  }
  const out = {};
  for (const [r, t0] of arrival) {
    const t1 = firstConfirm.get(r);
    if (t1 && t1 - t0 < FAST_CONFIRM_MS) out[roundSession.get(r)] = (out[roundSession.get(r)] || 0) + 1;
  }
  return out;
}

// ownerDeviceId -> how many tabs that phone started in the last `days`
export async function repeatOwnerCounts(days = 14) {
  const rows = await prisma.session.groupBy({ by: ['ownerDeviceId'], where: { createdAt: { gte: new Date(Date.now() - days * 86_400_000) } }, _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.ownerDeviceId, r._count._all]));
}

// sessionId -> number of customer "report a problem" taps
export async function reportCounts(sessionIds) {
  if (!sessionIds.length) return {};
  const logs = await prisma.auditLog.findMany({ where: { sessionId: { in: sessionIds }, action: 'CUSTOMER_REPORT' }, select: { sessionId: true } });
  const out = {};
  for (const l of logs) out[l.sessionId] = (out[l.sessionId] || 0) + 1;
  return out;
}

export function flagsFor(session, { fast, repeat }) {
  const flags = [];
  if ((repeat[session.ownerDeviceId] || 0) >= REPEAT_OWNER_MIN) flags.push('REPEAT_OWNER_DEVICE');
  if ((fast[session.id] || 0) > 0) flags.push('FAST_CONFIRM');
  return flags;
}
