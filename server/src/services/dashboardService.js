import { lineAmount } from './offerService.js';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';

const DAY = 86400000;
const OFFSET = 330 * 60000;
const PAID = ['CASH', 'UPI', 'CARD'];
export const indiaDate = (date) => new Date(+date + OFFSET).toISOString().slice(0, 10);
const midnight = (date) => new Date(`${date}T00:00:00+05:30`);
function validDate(value) {
  const date = midnight(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '') || !Number.isFinite(+date) || indiaDate(date) !== value) throw new HttpError(400, 'Choose valid dates');
  return date;
}

export function dashboardRange(query, now = new Date()) {
  const today = indiaDate(now);
  let from = today, to = today;
  switch (query.period || 'today') {
    case 'today': break;
    case 'yesterday': from = to = indiaDate(new Date(+now - DAY)); break;
    case 'week': {
      const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
      from = indiaDate(new Date(+midnight(today) - ((weekday + 6) % 7) * DAY));
      break;
    }
    case 'month': from = today.slice(0, 8) + '01'; break;
    case 'custom': from = query.from; to = query.to; break;
    default: throw new HttpError(400, 'Unknown date period');
  }
  const start = validDate(from), end = new Date(+validDate(to) + DAY);
  const days = Math.round((end - start) / DAY);
  if (days < 1 || days > 366) throw new HttpError(400, 'Choose a range of 1–366 days');
  if (from > today || to > today) throw new HttpError(400, 'Choose today or an earlier date');
  const cutoff = new Date(Math.min(+end, +now));
  const previousStart = new Date(+start - days * DAY);
  const previousEnd = new Date(+previousStart + (cutoff - start));
  return { from, to, start, end: cutoff, previousStart, previousEnd, days };
}

const confirmed = (s) => s.items.filter((i) => i.status === 'CONFIRMED').reduce((n, i) => n + lineAmount(i), 0);
const involved = (s, id) => !id || s.booking?.createdByStaffId === id || s.items.some((i) => i.addedByStaffId === id);
const within = (date, start, end) => date && +date >= +start && +date < +end;

export async function buildDashboard(query, now = new Date()) {
  const range = dashboardRange(query, now);
  const { start, end, previousStart, previousEnd, days } = range;
  const [sessions, staff, unavailableCategories, bookings, sent] = await Promise.all([
    prisma.session.findMany({
      where: { OR: [
        { status: { in: ['OPEN', 'BILLING'] } },
        { closedAt: { gte: previousStart, lt: end } },
        { createdAt: { gte: start, lt: end } },
      ] },
      include: { table: true, booking: true, items: true, rounds: true },
    }),
    prisma.staff.findMany({ select: { id: true, name: true, role: true, active: true }, orderBy: { name: 'asc' } }),
    prisma.menuCategory.findMany({ where: { active: false }, select: { name: true } }),
    prisma.booking.findMany({ where: { status: 'ACTIVE' }, include: { table: true } }),
    prisma.round.findMany({ where: { status: 'SENT' }, include: { table: true } }),
  ]);
  const [closedLogs, stockCount, stock] = await Promise.all([
    prisma.auditLog.findMany({ where: { sessionId: { in: sessions.map((s) => s.id) }, action: 'SESSION_CLOSED' }, orderBy: { createdAt: 'asc' }, select: { sessionId: true, actorId: true, actorType: true } }),
    prisma.menuItem.count({ where: { OR: [{ active: false }, { category: { in: unavailableCategories.map((c) => c.name) } }] } }),
    prisma.menuItem.findMany({ where: { OR: [{ active: false }, { category: { in: unavailableCategories.map((c) => c.name) } }] }, orderBy: [{ category: 'asc' }, { name: 'asc' }], take: 20, select: { id: true, name: true, size: true, category: true } }),
  ]);
  // The closing audit records the collector. Never credit the full bill to each item waiter.
  const collectors = new Map(closedLogs.map((l) => [l.sessionId, l.actorId]));
  const matchesCollector = (s) => !query.waiterId || collectors.get(s.id) === query.waiterId;
  const isPaid = (s) => s.status === 'CLOSED' && PAID.includes(s.paymentMethod);
  const paid = sessions.filter((s) => isPaid(s) && within(s.closedAt, start, end) && matchesCollector(s));
  const previous = sessions.filter((s) => isPaid(s) && within(s.closedAt, previousStart, previousEnd) && matchesCollector(s));
  const live = sessions.filter((s) => ['OPEN', 'BILLING'].includes(s.status) && involved(s, query.waiterId));
  const unpaid = sessions.filter((s) => s.paymentMethod === 'ESCAPED' && within(s.closedAt, start, end) && involved(s, query.waiterId));
  const sales = paid.reduce((n, s) => n + (s.paidTotal ?? 0), 0);
  const previousSales = previous.reduce((n, s) => n + (s.paidTotal ?? 0), 0);
  const payments = PAID.map((method) => {
    const list = paid.filter((s) => s.paymentMethod === method);
    return { method, count: list.length, amount: list.reduce((n, s) => n + (s.paidTotal ?? 0), 0) };
  });
  const hourly = ['today', 'yesterday'].includes(query.period || 'today') || (query.period === 'custom' && days === 1);
  const chart = Array.from({ length: hourly ? 24 : days }, (_, i) => ({
    label: hourly ? `${String(i).padStart(2, '0')}:00` : indiaDate(new Date(+start + i * DAY)),
    amount: 0, bills: 0,
  }));
  for (const s of paid) {
    const index = hourly ? new Date(+s.closedAt + OFFSET).getUTCHours() : Math.floor((+s.closedAt - start) / DAY);
    if (chart[index]) { chart[index].amount += s.paidTotal ?? 0; chart[index].bills++; }
  }
  const actions = [];
  for (const s of live) {
    const base = { sessionId: s.id, table: s.table.name, createdAt: s.createdAt };
    const pending = s.items.filter((i) => i.status === 'PENDING').length;
    if (pending) actions.push({ ...base, kind: 'CONFIRM', count: pending });
    const ready = s.rounds.filter((r) => r.status === 'CLAIMED' && !r.ackedAt && !s.items.some((i) => i.roundId === r.id && i.status === 'PENDING')).length;
    if (ready) actions.push({ ...base, kind: 'VERIFY', count: ready });
    if (s.status === 'BILLING') actions.push({ ...base, kind: 'PAYMENT', amount: confirmed(s) });
    if (+now - +s.createdAt >= 2 * 60 * 60000) actions.push({ ...base, kind: 'LONG_OPEN', minutes: Math.floor((now - s.createdAt) / 60000) });
  }
  for (const r of sent) {
    const b = bookings.find((b) => b.id === r.bookingId);
    if (!query.waiterId || r.createdByStaffId === query.waiterId || b?.createdByStaffId === query.waiterId)
      actions.push({ kind: 'FIRST_SCAN', bookingId: r.bookingId, table: r.table.name, createdAt: r.sentAt, count: 1 });
  }
  const waiterRows = staff.filter((w) => w.role === 'WAITER' && (!query.waiterId || w.id === query.waiterId)).map((w) => {
    const handled = sessions.filter((s) => within(s.createdAt, start, end) && involved(s, w.id));
    const collected = paid.filter((s) => collectors.get(s.id) === w.id);
    const amount = collected.reduce((n, s) => n + (s.paidTotal ?? 0), 0);
    return { ...w, sessions: handled.length, bills: collected.length, amount, average: collected.length ? Math.round(amount / collected.length) : 0 };
  });
  const waiterIds = new Set(staff.filter((s) => s.role === 'WAITER').map((s) => s.id));
  const otherCollections = paid.filter((s) => !waiterIds.has(collectors.get(s.id))).reduce((n, s) => n + (s.paidTotal ?? 0), 0);
  const occupied = new Set(bookings.filter((b) => !query.waiterId || b.createdByStaffId === query.waiterId || live.some((s) => s.bookingId === b.id))
    .flatMap((b) => [b.tableId, ...(Array.isArray(b.extraTables) ? b.extraTables.map((t) => t.tableId) : [])]));
  return {
    range: { from: range.from, to: range.to, previousFrom: previousStart, previousTo: previousEnd },
    summary: {
      sales, previousSales, changePercent: previousSales ? Math.round((sales - previousSales) / previousSales * 100) : null,
      bills: paid.length, average: paid.length ? Math.round(sales / paid.length) : 0,
      customers: paid.reduce((n, s) => n + (s.booking?.partySize ?? 0), 0),
      missingHeadcounts: paid.filter((s) => !s.booking?.partySize).length,
      unpaid: unpaid.reduce((n, s) => n + (s.unpaidTotal ?? 0), 0),
      openAmount: live.reduce((n, s) => n + confirmed(s), 0), openTabs: live.length, occupiedTables: occupied.size,
    },
    chart, payments, waiters: waiterRows, otherCollections, actions, stock: { count: stockCount, items: stock },
    generatedAt: now,
  };
}
