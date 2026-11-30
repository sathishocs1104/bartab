import { prisma } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { layoutOf, tableNames } from './layout.js';

// All money is integer paise. The bill counts CONFIRMED items only (rule 10).
export function totals(items) {
  let confirmedTotal = 0;
  let confirmedCount = 0;
  let pendingTotal = 0;
  let pendingCount = 0;
  for (const i of items) {
    if (i.status === 'CONFIRMED') {
      confirmedTotal += i.priceSnapshot * i.qty;
      confirmedCount += i.qty;
    } else if (i.status === 'PENDING') {
      pendingTotal += i.priceSnapshot * i.qty;
      pendingCount += 1;
    }
  }
  return { confirmedTotal, confirmedCount, pendingTotal, pendingCount };
}

export function computeBill(items, approvedMemberCount, { partySize = null, sponsorPays = false } = {}) {
  const t = totals(items);
  const n = Math.max(1, partySize || approvedMemberCount); // real head count when the waiter entered it
  const perMember = sponsorPays ? null : Math.ceil(t.confirmedTotal / n); // a sponsor pays everything: no split
  const blockers = items.filter((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED').length;
  const rupees = (t.confirmedTotal / 100).toFixed(2);
  const upiUri =
    `upi://pay?pa=${encodeURIComponent(config.upiId)}&pn=${encodeURIComponent(config.upiName)}` +
    `&am=${rupees}&cu=INR`;
  return { lines: consolidate(items), total: t.confirmedTotal, itemCount: t.confirmedCount, memberCount: n, perMember, sponsorPays, partySize, blockers, upiUri, ...t };
}

// Receipt lines: the same item at the same price is merged across batches ("Beer x4").
export function consolidate(items) {
  const map = new Map();
  for (const i of items) {
    if (i.status !== 'CONFIRMED') continue;
    const key = `${i.nameSnapshot}|${i.priceSnapshot}`;
    const line = map.get(key) || { name: i.nameSnapshot, price: i.priceSnapshot, qty: 0, amount: 0 };
    line.qty += i.qty;
    line.amount += i.priceSnapshot * i.qty;
    map.set(key, line);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

// Use audit timestamps, never order-entry or waiter-verification times.
// For individually confirmed items, the round time is its latest confirmation.
export async function buildBillRounds(sessionId, items) {
  const [rounds, logs] = await Promise.all([
    prisma.round.findMany({ where: { sessionId, status: 'CLAIMED' }, orderBy: [{ claimedAt: 'asc' }, { id: 'asc' }] }),
    prisma.auditLog.findMany({ where: { sessionId, action: { in: ['ITEM_CONFIRMED', 'ITEM_RESOLVED', 'ITEM_VOID_REJECTED'] } }, orderBy: { createdAt: 'asc' } }),
  ]);
  const confirmedAt = new Map();
  for (const log of logs) {
    if (log.data?.to === 'CONFIRMED') confirmedAt.set(log.data.itemId, log.createdAt);
  }
  const groups = rounds.map((r, i) => ({ id: r.id, n: i + 1, name: `Round ${i + 1}` }));
  if (items.some((i) => i.status === 'CONFIRMED' && !rounds.some((r) => r.id === i.roundId))) {
    groups.push({ id: null, n: null, name: 'Other items' });
  }
  return groups.map((r) => {
    const members = items.filter((i) => i.status === 'CONFIRMED' && (r.id ? i.roundId === r.id : !rounds.some((round) => round.id === i.roundId)));
    const times = members.map((i) => confirmedAt.get(i.id)).filter(Boolean);
    const lines = consolidate(members);
    return { ...r, confirmedAt: times.length ? new Date(Math.max(...times.map(Number))) : null, lines, total: lines.reduce((sum, l) => sum + l.amount, 0) };
  }).filter((r) => r.lines.length);
}

const pad = (n) => String(n).padStart(2, '0');
export const billNumber = (s) => `EB-${String(s.createdAt.getFullYear()).slice(2)}${pad(s.createdAt.getMonth() + 1)}${pad(s.createdAt.getDate())}-${s.id.slice(-6).toUpperCase()}`;

// Everything a printed bill / waiter payment screen needs. CONFIRMED items only (rule 10); amounts are server-side.
export async function buildPrintableBill(sessionId) {
  const s = await prisma.session.findUnique({ where: { id: sessionId }, include: { table: true, booking: true, items: { orderBy: { createdAt: 'asc' } }, members: true } });
  if (!s) throw new HttpError(404, 'Session not found');
  const bill = computeBill(s.items, s.members.filter((m) => m.approved).length, { partySize: s.booking?.partySize, sponsorPays: s.booking?.sponsorPays });
  const names = await tableNames();
  const waiters = await prisma.staff.findMany({ where: { id: { in: [...new Set(s.items.map((i) => i.addedByStaffId))] } }, select: { name: true } });
  return {
    business: config.business,
    billNo: billNumber(s),
    session: {
      id: s.id, table: s.table.name, seats: s.booking?.seats ?? [], layout: s.booking ? layoutOf(s.booking, names) : [], customerName: s.booking?.customerName ?? null,
      status: s.status, createdAt: s.createdAt, closedAt: s.closedAt, paymentMethod: s.paymentMethod, paidTotal: s.paidTotal,
    },
    waiters: waiters.map((w) => w.name),
    rounds: await buildBillRounds(sessionId, s.items),
    lines: bill.lines, total: bill.total, itemCount: bill.itemCount, memberCount: bill.memberCount, perMember: bill.perMember, sponsorPays: bill.sponsorPays, partySize: bill.partySize,
    pendingCount: bill.pendingCount, blockers: bill.blockers,
    upiUri: bill.upiUri, // for the WAITER's payment screen only; never sent to customers
  };
}
