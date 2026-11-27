import { prisma } from '../db.js';
import { totals } from './billService.js';

// Pull everything once; render a per-viewer view from it (customers must never see more than their role allows).
export async function loadSessionData(sessionId) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { table: true, booking: true, members: { orderBy: { id: 'asc' } }, items: { orderBy: { createdAt: 'asc' } } },
  });
  if (!session) return null;
  const staffIds = [...new Set(session.items.map((i) => i.addedByStaffId))];
  const staff = await prisma.staff.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } });
  const rounds = await prisma.round.findMany({ where: { sessionId, status: 'CLAIMED' }, orderBy: { claimedAt: 'asc' } });
  const voidLogs = await prisma.auditLog.findMany({ where: { sessionId, action: 'ITEM_VOID_REQUESTED' }, orderBy: { createdAt: 'asc' } });
  return { session, rounds, staffName: Object.fromEntries(staff.map((s) => [s.id, s.name])), voidReason: Object.fromEntries(voidLogs.map((l) => [l.data.itemId, l.data.reason])) };
}

const publicItem = (i, d) => ({
  id: i.id,
  name: i.nameSnapshot,
  price: i.priceSnapshot,
  qty: i.qty,
  status: i.status,
  waiterNote: i.waiterNote,
  waiter: d.staffName[i.addedByStaffId] || '—',
  roundId: i.roundId,
  voidReason: i.status === 'VOID_REQUESTED' ? d.voidReason[i.id] || null : null,
  createdAt: i.createdAt,
});

const roundsView = (d, withCode) => d.rounds.map((r, n) => ({ id: r.id, n: n + 1, claimedAt: r.claimedAt, ackedAt: r.ackedAt, ackCode: withCode && !r.ackedAt ? r.ackCode : null }));

const maskPhone = (p) => (p ? `${p.slice(0, 2)}${'•'.repeat(Math.max(0, p.length - 4))}${p.slice(-2)}` : null);

/** viewer: { kind: 'customer', deviceId } | { kind: 'staff' } */
export function viewTab(data, viewer) {
  if (!data) return null;
  const { session } = data;
  const base = { id: session.id, status: session.status, table: session.table.name, seats: session.booking?.seats ?? [] };

  if (viewer.kind === 'staff') {
    const items = session.items.map((i) => publicItem(i, data));
    return { session: base, me: null, members: session.members.filter((m) => m.approved).map(({ id, name, isOwner }) => ({ id, name, isOwner })), pendingMembers: [], rounds: roundsView(data, false), items, totals: totals(session.items) };
  }

  const me = session.members.find((m) => m.deviceId === viewer.deviceId);
  if (!me) return null;
  const meView = { id: me.id, name: me.name, isOwner: me.isOwner, approved: me.approved };
  const owner = session.members.find((m) => m.isOwner);
  if (!me.approved) return { session: { ...base, id: undefined }, me: meView, pending: true, host: owner?.name ?? null };

  return {
    session: base,
    me: meView,
    members: session.members.filter((m) => m.approved).map(({ id, name, isOwner }) => ({ id, name, isOwner })),
    pendingMembers: me.isOwner ? session.members.filter((m) => !m.approved).map(({ id, name }) => ({ id, name })) : [],
    // What the waiter entered when seating the party, shown so the customer can check it (full number for the owner only).
    booking: { name: session.booking?.customerName ?? null, phone: me.isOwner ? session.booking?.customerPhone ?? null : maskPhone(session.booking?.customerPhone) },
    rounds: roundsView(data, me.isOwner), // only the owner ever sees the code that the waiter verifies
    items: session.items.map((i) => publicItem(i, data)),
    totals: totals(session.items),
  };
}

export async function buildTab(sessionId, viewer) {
  return viewTab(await loadSessionData(sessionId), viewer);
}
