import { publicPricing } from './offerService.js';
import { prisma } from '../db.js';
import { totals } from './billService.js';
import { getBillingSettings } from './billingSettings.js';
import { layoutOf, tableNames } from './layout.js';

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
  const awaitingScanCount = session.bookingId ? await prisma.round.count({ where: { bookingId: session.bookingId, status: 'SENT' } }) : 0;
  const ACT = ['MEMBER_JOIN_REQUESTED', 'MEMBER_APPROVED', 'MEMBER_JOINED_BY_INVITE', 'ITEM_CONFIRMED', 'ITEM_DISPUTED', 'ITEM_REJECTED', 'ITEM_CANCELLED', 'ITEM_VOID_REQUESTED', 'ROUND_ACKNOWLEDGED', 'BILL_REQUESTED', 'ROUND_SENT'];
  const activityLogs = await prisma.auditLog.findMany({ where: { sessionId, action: { in: ACT } }, orderBy: { createdAt: 'asc' } });
  const actorStaff = await prisma.staff.findMany({ where: { id: { in: [...new Set(activityLogs.map((l) => l.actorId))] } }, select: { id: true, name: true } });
  const voidLogs = await prisma.auditLog.findMany({ where: { sessionId, action: { in: ['ITEM_VOID_REQUESTED', 'ITEM_CANCELLED'] } }, orderBy: { createdAt: 'asc' } });
  const [names, settings] = await Promise.all([tableNames(), getBillingSettings()]);
  return { session, names, showPrices: settings.showPricesInCustomerApp !== false, rounds, awaitingScanCount, activityLogs, actorName: Object.fromEntries([...session.members.map((m) => [m.id, m.name]), ...actorStaff.map((x) => [x.id, x.name])]), staffName: Object.fromEntries(staff.map((s) => [s.id, s.name])), voidReason: Object.fromEntries(voidLogs.map((l) => [l.data.itemId, l.data.reason])) };
}

const publicItem = (i, d) => ({
  id: i.id,
  menuItemId: i.menuItemId,
  name: i.nameSnapshot,
  price: i.priceSnapshot,
  ...publicPricing(i),
  qty: i.qty,
  type: i.typeSnapshot,
  status: i.status,
  waiterNote: i.waiterNote,
  waiter: d.staffName[i.addedByStaffId] || '—',
  roundId: i.roundId,
  voidReason: ['VOID_REQUESTED', 'VOIDED'].includes(i.status) ? d.voidReason[i.id] || null : null,
  createdAt: i.createdAt,
});

const roundsView = (d, withCode) => d.rounds.map((r, n) => ({ id: r.id, n: n + 1, claimedAt: r.claimedAt, ackedAt: r.ackedAt, ackCode: withCode && !r.ackedAt ? r.ackCode : null }));

const maskPhone = (p) => (p ? `${p.slice(0, 2)}${'•'.repeat(Math.max(0, p.length - 4))}${p.slice(-2)}` : null);

// What happened on the tab, newest first: lets customers notice anything they did not do themselves.
function buildActivity(d, meId) {
  const out = [];
  for (const l of d.activityLogs) {
    const by = d.actorName[l.actorId] || '—';
    const base = { id: l.id, at: l.createdAt, mine: l.actorId === meId };
    switch (l.action) {
      case 'MEMBER_JOIN_REQUESTED': out.push({ ...base, type: 'JOIN_REQ', by: l.data?.name || by }); break;
      case 'MEMBER_JOINED_BY_INVITE': case 'MEMBER_APPROVED': out.push({ ...base, type: 'JOINED', by: l.data?.name || by }); break;
      case 'ITEM_CONFIRMED': {
        const last = out[out.length - 1];
        if (last?.type === 'CONFIRMED' && last._actor === l.actorId && l.createdAt - last._t < 10_000) last.n += 1;
        else out.push({ ...base, type: 'CONFIRMED', by, n: 1, _actor: l.actorId, _t: l.createdAt });
        break;
      }
      case 'ITEM_REJECTED': case 'ITEM_DISPUTED': out.push({ ...base, type: 'REJECTED', by, name: l.data?.name }); break;
      case 'ITEM_CANCELLED': out.push({ ...base, type: 'CANCELLED', by, name: l.data?.name }); break;
      case 'ITEM_VOID_REQUESTED': out.push({ ...base, type: 'VOID_ASK', by, name: l.data?.name }); break;
      case 'ROUND_ACKNOWLEDGED': out.push({ ...base, type: 'VERIFIED', by }); break;
      case 'BILL_REQUESTED': out.push({ ...base, type: 'BILL', by }); break;
      case 'ROUND_SENT': out.push({ ...base, type: 'BATCH', by, n: l.data.items }); break;
      default:
    }
  }
  return out.slice(-12).reverse().map(({ _actor, _t, ...x }) => x);
}

/** viewer: { kind: 'customer', deviceId } | { kind: 'staff' } */
export function viewTab(data, viewer) {
  if (!data) return null;
  const { session } = data;
  const base = {
    id: session.id, status: session.status, paymentMethod: session.paymentMethod, awaitingScanCount: data.awaitingScanCount || 0, table: session.table.name, seats: session.booking?.seats ?? [],
    layout: session.booking ? layoutOf(session.booking, data.names) : [{ table: session.table.name, seats: [] }],
    partySize: session.booking?.partySize ?? null, sponsorPays: session.booking?.sponsorPays ?? false,
  };

  if (viewer.kind === 'staff') {
    const items = session.items.map((i) => publicItem(i, data));
    return { session: base, me: null, members: session.members.filter((m) => m.approved).map(({ id, name, isOwner }) => ({ id, name, isOwner })), pendingMembers: [], rounds: roundsView(data, false), items, totals: totals(session.items) };
  }

  const me = session.members.find((m) => m.deviceId === viewer.deviceId);
  if (!me) return null;
  const meView = { id: me.id, name: me.name, isOwner: me.isOwner, approved: me.approved };
  const owner = session.members.find((m) => m.isOwner);
  if (!me.approved) return { session: { ...base, id: undefined }, me: meView, pending: true, host: owner?.name ?? null };

  const showPrices = data.showPrices !== false;
  const rawItems = session.items.map((i) => publicItem(i, data));
  const rawTotals = totals(session.items);
  return {
    session: base,
    showPrices,
    me: meView,
    members: session.members.filter((m) => m.approved).map(({ id, name, isOwner }) => ({ id, name, isOwner })),
    pendingMembers: me.isOwner ? session.members.filter((m) => !m.approved).map(({ id, name }) => ({ id, name })) : [],
    // What the waiter entered when seating the party, shown so the customer can check it (full number for the owner only).
    booking: { name: session.booking?.customerName ?? null, phone: me.isOwner ? session.booking?.customerPhone ?? null : maskPhone(session.booking?.customerPhone) },
    activity: buildActivity(data, me.id),
    rounds: roundsView(data, true), // all approved customers can show the waiter verification code
    items: showPrices ? rawItems : rawItems.map(({ price, discount, amount, ...rest }) => ({ ...rest, price: null, discount: 0, amount: null })),
    totals: showPrices ? rawTotals : { ...rawTotals, confirmedTotal: null, pendingTotal: null },
  };
}

export async function buildTab(sessionId, viewer) {
  return viewTab(await loadSessionData(sessionId), viewer);
}
